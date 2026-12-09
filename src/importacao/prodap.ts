// Converte um backup do Prodap GP (.gb7) na carga inicial do app, no próprio aparelho.
// Só a parte de rebanho: o financeiro do Prodap (caixa, contas, notas) não é importado.
// Mesmas regras de scripts/prodap/exportar.py, conferidas com a Fazenda Tres Filhas.
import type { Animal, Aplicacao, Evento, Lactacao, PesagemLeite, Peso, Retiro, Sexo, TipoBaixa, TipoCobertura, TipoEntrada } from '../dominio/tipos'
import type { Carga } from './carga'
import { Gbak, type Linha, type Valor } from './gbak'

const s = (v: Valor | undefined): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const d = (v: Valor | undefined): string | undefined => (typeof v === 'string' && v.slice(0, 4) >= '1901' ? v.slice(0, 10) : undefined)
const num = (v: Valor | undefined): number | undefined => (typeof v === 'number' && isFinite(v) ? v : undefined)
const aid = (cd: Valor | undefined) => (cd === null || cd === undefined ? undefined : `prodap-animal-${cd}`)

function limpo<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]
  return o
}

export function lerProdap(buf: ArrayBuffer | Uint8Array, arquivo: string, fazendaId: string): Carga {
  const g = new Gbak(buf)
  const agora = new Date().toISOString()
  let n = 0
  const reg = (pre: string) => ({ id: `prodap-${pre}-${++n}`, fazendaId, alteradoEm: agora, alteradoPor: 'importacao-prodap' })

  const ANIMAL = g.tabela('ANIMAL')
  if (!ANIMAL.length) throw new Error('O backup não tem animais. Confira se é um backup do Prodap GP.')
  const faz = g.tabela('FAZLOCAL')[0] ?? {}
  const retiros: Retiro[] = g.tabela('RETIRO').map((r) => ({ ...reg('retiro'), id: `prodap-retiro-${r.CDRETIRO}`, nome: s(r.NOME) ?? `Retiro ${r.CDRETIRO}`, codigoOrigem: num(r.CDRETIRO) }))
  const descarte = new Map(g.tabela('DESCARTE').map((r) => [s(r.CDDESCARTE), s(r.NOMEDESCARTELEITE)]))
  const ocorr = new Map(g.tabela('OCORRENCIA').map((r) => [r.CDOCORRENCIA, s(r.NOME)]))

  // entradas e saídas
  const tiposEnt: Record<string, TipoEntrada> = { NA: 'nascimento', IN: 'cadastro', EF: 'transferencia' }
  const tiposSai: Record<string, TipoBaixa> = { VE: 'venda', MO: 'morte', AB: 'outra', EF: 'transferencia' }
  const entrada = new Map<Valor, { data: string; tipo: TipoEntrada }>()
  const saida = new Map<Valor, TipoBaixa>()
  const trans = g.ambas('TRANSFERENCIA').filter((t) => d(t.DTTRANSFERENCIA)).sort((a, b) => (d(a.DTTRANSFERENCIA)! < d(b.DTTRANSFERENCIA)! ? -1 : 1))
  for (const t of trans) {
    const tp = s(t.TIPOTRANSFERENCIA) ?? '', cd = t.CDANIMAL, data = d(t.DTTRANSFERENCIA)!
    if (tp === 'NA' || tp === 'IN' || (tp === 'EF' && !entrada.has(cd))) { if (!entrada.has(cd)) entrada.set(cd, { data, tipo: tiposEnt[tp] }) }
    else if (tp in tiposSai) saida.set(cd, tiposSai[tp])
  }
  const compras = new Set(g.tabela('PERTCOMPRA').map((r) => r.CDANIMAL))

  const animais: Animal[] = []
  for (const a of ANIMAL) {
    if (s(a.SITUACAO) === 'X') continue // excluído no Prodap
    const cd = a.CDANIMAL
    let ent = entrada.get(cd)
    if (ent && compras.has(cd)) ent = { ...ent, tipo: 'compra' }
    const an: Animal = limpo({
      ...reg('animal'), id: aid(cd)!, codigoOrigem: num(cd),
      brinco: s(a.SIGLAANIMAL) ?? String(cd), nome: s(a.NOME), sexo: (s(a.SEXO) ?? 'F') as Sexo,
      nascimento: d(a.DTNASC), grauSangue: s(a.GRAUSANGUE),
      retiroId: a.CDRETIRO !== null && a.CDRETIRO !== undefined ? `prodap-retiro-${a.CDRETIRO}` : undefined,
      paiId: aid(a.CDPAI), maeId: aid(a.CDMAE),
      semen: s(a.CDCATEGORIA) === 'M12' || undefined,
      entrada: ent, partosAnteriores: num(a.NUMPARTOINICIAL) || undefined, lactacoesAnteriores: num(a.NUMLACTINICIAL) || undefined,
      observacao: s(a.OBSERVACAO),
    })
    const baixa = d(a.DTBAIXA)
    if (baixa) an.baixa = limpo({ data: baixa, tipo: saida.get(cd) ?? 'outra', motivo: descarte.get(s(a.CDDESCARTE)) ?? undefined })
    animais.push(an)
  }
  const ids = new Set(animais.map((a) => a.id))
  const nomes = new Map(ANIMAL.map((a) => [a.CDANIMAL, s(a.NOME) ?? s(a.SIGLAANIMAL)]))
  const touro = new Map<string, string | undefined>()
  for (const r of g.ambas('ANIREPRODUCAO')) touro.set(`${r.CDANIMAL}|${r.CDREPRODUCAO}`, s(r.NOMEPAI) ?? nomes.get(r.CDPAI))

  const eventos: Evento[] = []
  const ev = (cd: Valor, data: string | undefined, e: Record<string, unknown>) => {
    const animalId = aid(cd)
    if (data && animalId && ids.has(animalId)) eventos.push(limpo({ ...reg('evento'), animalId, data, ...e }) as Evento)
  }
  for (const r of g.ambas('REPRODUCAO')) {
    const cd = r.CDANIMAL, ti = s(r.TIPOINSEMINACAO)
    if (ti === 'IA' || ti === 'MC' || ti === 'MN') {
      ev(cd, d(r.DTREPRODUCAO), { tipo: 'cobertura', cobertura: (s(r.TE) === 'S' ? 'TE' : ti) as TipoCobertura, touro: touro.get(`${cd}|${r.CDREPRODUCAO}`), numero: num(r.NUMINSEMINACAO) })
      if (d(r.DTTOQUE)) ev(cd, d(r.DTTOQUE), { tipo: 'toque', prenhe: !!d(r.DTPARTOPROVAVEL), partoPrevisto: d(r.DTPARTOPROVAVEL) })
    } else if (r.CDOCORRENCIA !== null && r.CDOCORRENCIA !== undefined) {
      ev(cd, d(r.DTREPRODUCAO), { tipo: 'ocorrencia', ocorrencia: ocorr.get(r.CDOCORRENCIA) ?? String(r.CDOCORRENCIA), obs: s(r.OBSOCORRENCIA) })
    }
    const parto = d(r.DTPARTOOCORRIDO)
    if (parto) {
      const sx = s(r.SEXO) ?? ''
      if (sx === 'A') ev(cd, parto, { tipo: 'aborto' })
      else {
        const crias = [...sx].map((c, i) => ({ c, i })).filter(({ c }) => c === 'F' || c === 'M').map(({ c, i }) => limpo({ sexo: c as Sexo, animalId: aid(r[`CDCRIA${i + 1}`]) }))
        ev(cd, parto, { tipo: 'parto', crias, retencaoPlacenta: s(r.RETPLACENTA) === 'S', obs: sx === 'N' ? 'natimorto' : s(r.OBSPARTO) })
      }
    }
  }

  const lactacoes: Lactacao[] = []
  for (const l of g.ambas('LACTACAO')) {
    const animalId = aid(l.CDANIMAL)
    if (!animalId || !ids.has(animalId) || !d(l.DTINILACTACAO)) continue
    const fim = d(l.DTFINLACTACAO)
    lactacoes.push(limpo({ ...reg('lactacao'), animalId, inicio: d(l.DTINILACTACAO)!, fim, producaoTotal: num(l.PRODLACTACAO), producao305: num(l.PROD305) }))
    if (fim) ev(l.CDANIMAL, fim, { tipo: 'secagem' })
  }

  const dono = (r: Linha) => { const a = aid(r.CDANIMAL); return a && ids.has(a) ? a : undefined }
  const pesagens: PesagemLeite[] = g.ambas('PESALEITE').flatMap((p) => {
    const animalId = dono(p), data = d(p.DTPESALEITE)
    if (!animalId || !data) return []
    const ords = [p.PESOLEITE1, p.PESOLEITE2, p.PESOLEITE3].map(num).filter((x): x is number => x !== undefined)
    return [{ ...reg('pesagem'), animalId, data, ordenhas: ords.length ? ords : [num(p.PESOLEITE) ?? 0] }]
  })
  const pesos: Peso[] = g.ambas('PESO').flatMap((p) => {
    const animalId = dono(p), data = d(p.DTPESO), kg = num(p.PESO)
    return animalId && data && kg ? [limpo({ ...reg('peso'), animalId, data, kg, escore: num(p.ESCORE) || undefined })] : []
  })
  const lote = new Map(g.tabela('LOTE').map((l) => [l.CDLOTE, l]))
  const produto = new Map(g.tabela('PRODUTO').map((p) => [p.CDPRODUTO, s(p.DESCRICAO)]))
  const aplicacoes: Aplicacao[] = g.ambas('ANIMEDLOTE').flatMap((a) => {
    const animalId = dono(a), data = d(a.DTAPLICACAO), l = lote.get(a.CDLOTE), prod = l ? produto.get(l.CDPRODUTO) : undefined
    return animalId && data && prod ? [limpo({ ...reg('aplicacao'), animalId, data, produto: prod, loteProduto: l ? s(l.NUMERO) : undefined })] : []
  })

  return {
    formato: 'gestao-leiteira-carga-v1',
    fazenda: limpo({ id: fazendaId, nome: s(faz.NOME) ?? 'Fazenda', cidade: s(faz.CIDADE), uf: s(faz.ESTADO),
      cargaInicial: { origem: 'prodap' as const, arquivo, dataBackup: g.dataBackup() ?? new Date().toISOString().slice(0, 10) } }),
    retiros, animais, eventos, lactacoes, pesagens, pesos, aplicacoes,
  }
}
