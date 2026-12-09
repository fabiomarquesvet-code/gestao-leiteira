// Leitor mínimo de backups gbak do Firebird (Prodap GP .gb7, Ideagri .fbk), no próprio aparelho.
// Portado do artefato "Indicadores de Rebanho Prodap". Lê a definição de uma tabela e as suas linhas;
// não restaura o banco inteiro.

export type Valor = string | number | null
export type Linha = Record<string, Valor>

interface Campo { nome: string; tipo: number; len?: number; escala?: number; calculado?: boolean }

export class ErroBackup extends Error {}

// atributos gravados como blob nas versões novas do gbak (descrição, default): [atributo][4][tamanho int32][bytes]
const BLOBA = new Set([15, 35, 39])
const MES: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' }

export class Gbak {
  private b: Uint8Array
  private dv: DataView
  private latin1 = new TextDecoder('latin1')

  constructor(buf: ArrayBuffer | Uint8Array) {
    this.b = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
    this.dv = new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength)
    if (this.b.length < 200 || this.b[0] !== 0) throw new ErroBackup('O arquivo não é um backup do Prodap ou do Ideagri.')
  }

  /** Data em que o backup foi gerado, lida do cabeçalho (AAAA-MM-DD). */
  dataBackup(): string | null {
    const m = this.latin1.decode(this.b.subarray(0, 400)).match(/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\w{3}) +(\d+) [\d:]+ (\d{4})/)
    return m ? `${m[3]}-${MES[m[1]]}-${m[2].padStart(2, '0')}` : null
  }

  private i32(p: number) { return this.dv.getInt32(p, true) }

  private achar(pat: number[], de = 0): number {
    const b = this.b, n = pat.length, f = pat[0]
    for (let i = de; i <= b.length - n; i++) {
      if (b[i] !== f) continue
      let k = 1
      while (k < n && b[i + k] === pat[k]) k++
      if (k === n) return i
    }
    return -1
  }

  private bytes(pre: number[], nome: string, pos: number[] = []) {
    return [...pre, nome.length, ...[...nome].map((c) => c.charCodeAt(0)), ...pos]
  }

  private definicao(nome: string): Campo[] | null {
    const b = this.b, pat = this.bytes([3, 1], nome)
    let o = -1
    while ((o = this.achar(pat, o + 1)) >= 0) {
      try {
        let p = o + 1
        while (b[p] !== 0) { if (BLOBA.has(b[p]) && b[p + 1] === 4) { p += 6 + this.i32(p + 2); continue } p += 2 + b[p + 1] }
        p++
        const fs: Campo[] = []
        while (b[p] === 4) {
          p++
          const f: Partial<Campo> = {}
          while (b[p] !== 0) {
            const a = b[p], l = b[p + 1]
            if (BLOBA.has(a) && l === 4) { p += 6 + this.i32(p + 2); continue }
            if (a === 1) f.nome = this.latin1.decode(b.subarray(p + 2, p + 2 + l))
            else if (l === 4) {
              const v = this.i32(p + 2)
              if (a === 8) f.tipo = v; else if (a === 10) f.len = v; else if (a === 11) f.escala = v; else if (a === 23 && v === 1) f.calculado = true
            }
            p += 2 + l
            if (p > b.length) throw 0
          }
          p++
          if (!f.nome || f.tipo === undefined) throw 0
          fs.push(f as Campo)
        }
        if (fs.length && b[p] === 9) return fs
      } catch { /* tenta a próxima ocorrência */ }
    }
    return null
  }

  /** Linhas de uma tabela; [] quando ela não existe no backup. */
  tabela(nome: string): Linha[] {
    const b = this.b
    const def = this.definicao(nome)
    if (!def) return []
    const fs = def.filter((f) => !f.calculado) // COMPUTED BY não é gravado
    let p = this.achar(this.bytes([8, 1], nome, [0]))
    if (p < 0) return []
    p += nome.length + 4
    const linhas: Linha[] = []
    for (;;) {
      const r = b[p]
      if (r === 5) { p++; while (b[p] !== 0) p += 2 + b[p + 1]; p++ }
      else if (r === 6) {
        p++
        let n = 0
        while (b[p] !== 2) { if (b[p] === 17 || (b[p] === 1 && !n)) n = this.i32(p + 2); p += 2 + b[p + 1] }
        p++
        const x = new Uint8Array(n)
        let q = 0
        while (q < n) {
          const c = b[p++]
          if (c > 127) { x.fill(b[p++], q, q + 256 - c); q += 256 - c } else { x.set(b.subarray(p, p + c), q); q += c; p += c }
        }
        linhas.push(this.linha(x, fs))
      } else if (r === 7) {
        p++
        let seg = 0
        while (b[p] !== 5) { if (b[p] === 3) seg = this.i32(p + 2); p += 2 + b[p + 1] }
        p++
        for (let s = 0; s < seg; s++) p += 2 + (b[p] | (b[p + 1] << 8))
      } else if (r === 9) break
      else throw new ErroBackup(`Registro inesperado ${r} na tabela ${nome}.`)
      if (p >= b.length) throw new ErroBackup('O backup terminou antes do esperado.')
    }
    return linhas
  }

  /** Tabela atual mais a de histórico (nome + "2"), como o Prodap guarda os animais que já saíram. */
  ambas(nome: string): Linha[] {
    return this.tabela(nome).concat(this.tabela(nome + '2'))
  }

  private linha(x: Uint8Array, fs: Campo[]): Linha {
    const xv = new DataView(x.buffer)
    let k = 0
    const I = () => { const v = xv.getInt32(k); k += 4; return v }
    const data = (d: number, t: number) => new Date((d - 40587) * 864e5 + t / 10).toISOString()
    const row: Linha = {}
    for (const f of fs) {
      let v: Valor
      const t = f.tipo
      if (t === 7 || t === 8 || t === 13) v = I()
      else if (t === 16) { v = Number(xv.getBigInt64(k)); k += 8 }
      else if (t === 27) { v = xv.getFloat64(k); k += 8 }
      else if (t === 10) { v = xv.getFloat32(k); k += 4 }
      else if (t === 35) { const d = I(), tt = I(); v = data(d, tt) }
      else if (t === 12) v = data(I(), 0)
      else if (t === 14) { const len = f.len ?? 0; v = this.latin1.decode(x.subarray(k, k + len)); k += (len + 3) & ~3 }
      else if (t === 37) { const m = I(); v = this.latin1.decode(x.subarray(k, k + m)); k += (m + 3) & ~3 }
      else if (t === 261 || t === 9) { k += 8; v = null } // blobs e arrays: não lidos
      else if (t === 23) { v = x[k]; k += 4 }
      else throw new ErroBackup(`Tipo de campo ${t} não suportado.`)
      if (f.escala && typeof v === 'number') v = v * Math.pow(10, f.escala)
      row[f.nome] = v
    }
    for (const f of fs) if (I() !== 0) row[f.nome] = null
    return row
  }
}
