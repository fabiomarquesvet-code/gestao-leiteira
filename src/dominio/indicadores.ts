// Indicadores zootécnicos do rebanho. Regras do artefato "Indicadores de Rebanho Prodap"
// (seção "Como cada indicador é calculado"), adaptadas ao modelo de eventos do app.
import { dias, idadeMeses, situacao, somaDias, OC_NEUTRA, type Situacao } from './situacao'
import type { Animal, Aplicacao, Evento, PesagemLeite } from './tipos'

export interface Entrada {
  animais: Animal[]
  eventos: Evento[]
  pesagens: PesagemLeite[]
  aplicacoes: Aplicacao[]
}

export interface Opcoes {
  /** Data de referência (hoje). */
  ref: string
  /** Meses do período dos indicadores de evento. */
  meses: number
  /** Período de espera voluntário após o parto, em dias. */
  pev: number
}

type Cob = Extract<Evento, { tipo: 'cobertura' }>
export type Resultado = 'positiva' | 'negativa' | 'pendente'

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
const pct = (a: number, b: number) => (b ? (a / b) * 100 : null)
const addMeses = (data: string, n: number) => { const d = new Date(data + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10) }

/** Resultado de cada cobertura: prenhez confirmada, falha ou ainda sem diagnóstico. */
export function resultadoCobertura(cob: Cob, ev: Evento[], baixada: boolean): Resultado {
  const depois = ev.filter((e) => e.data >= cob.data && e.id !== cob.id)
  const prox = depois.find((e) => e.tipo === 'cobertura' && e.data > cob.data)
  const fim = depois.find((e) => (e.tipo === 'parto' || e.tipo === 'aborto') && e.data > cob.data)
  const limite = [prox?.data, fim?.data].filter(Boolean).sort()[0]
  const antes = (e: Evento) => !limite || e.data < limite
  const toque = depois.filter((e) => e.tipo === 'toque' && antes(e)).at(-1)
  if (toque?.tipo === 'toque') return toque.prenhe ? 'positiva' : 'negativa'
  if (fim && dias(cob.data, fim.data) >= 240 && fim.tipo === 'parto' && (!prox || prox.data > fim.data)) return 'positiva'
  if (prox) return 'negativa'
  if (depois.some((e) => e.tipo === 'ocorrencia' && antes(e) && !OC_NEUTRA.test(e.ocorrencia))) return 'negativa'
  if (fim) return 'negativa'
  return baixada ? 'negativa' : 'pendente'
}

export interface Indicadores {
  ref: string
  inicio: string
  rebanho: { vacas: number; lactacao: number; secas: number; pctLactacao: number | null; novilhas: number; bezerras: number; machos: number; semens: number; categorias: [string, number][] }
  reproducao: {
    iep: number | null; nIep: number
    periodoServico: number | null
    diasEmAbertoAtual: number | null
    taxaConcepcao: number | null; coberturasComResultado: number
    taxaPrenhez: number | null; taxaServico: number | null; ciclos: { inicio: string; aptas: number; servidas: number; prenhes: number }[]
    partos: number; abortos: number; pctAbortos: number | null; retencao: number | null
    idadePrimeiroParto: number | null
    vacasGestantes: number; vacasVazias: number; vacasInseminadas: number; vazias150: number
    partosPrevistos: [string, number][]
  }
  leite: { ultimoControle: string | null; vacasPesadas: number; mediaVaca: number | null; total: number | null; del: number | null; controles: { data: string; vacas: number; media: number; total: number }[] }
  movimentacao: { nascimentos: number; mortesBezerros: number; mortalidadeBezerros: number | null; vacasVendidas: number; vacasMortas: number; descarteVacas: number | null; mortalidadeVacas: number | null }
  listas: { secar: Linha[]; preParto: Linha[]; brucelose: Linha[]; vazias150: Linha[] }
}

export interface Linha { animal: Animal; s: Situacao; data?: string; obs?: string }

export function calcular(ent: Entrada, op: Opcoes): Indicadores {
  const { ref, pev } = op
  const ini = addMeses(ref, -op.meses)
  const noPer = (x?: string) => !!x && x > ini && x <= ref
  const evPor = new Map<string, Evento[]>()
  for (const e of [...ent.eventos].filter((e) => !e.excluido).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))) {
    const l = evPor.get(e.animalId) ?? []
    l.push(e)
    evPor.set(e.animalId, l)
  }
  const evDe = (a: Animal) => evPor.get(a.id) ?? []
  const todos = ent.animais.filter((a) => !a.excluido && !a.semen)
  const ativos = todos.filter((a) => !a.baixa)
  const sit = new Map(ativos.map((a) => [a.id, situacao(a, evDe(a), ref)]))
  const S = (a: Animal) => sit.get(a.id)!

  // ---- rebanho
  const vacas = ativos.filter((a) => a.sexo === 'F' && S(a).vaca)
  const lact = vacas.filter((a) => S(a).emLactacao)
  const femJ = ativos.filter((a) => a.sexo === 'F' && !S(a).vaca)
  const bezerras = femJ.filter((a) => (idadeMeses(a, ref) ?? 99) < 12)
  const cats: Record<string, number> = {}
  for (const a of ativos) cats[S(a).categoria] = (cats[S(a).categoria] ?? 0) + 1

  // ---- reprodução
  const iep: number[] = [], ps: number[] = [], ipp: number[] = []
  let pos = 0, neg = 0, partos = 0, abortos = 0, ret = 0
  const iniRegistros = ent.eventos.map((e) => e.data).sort()[0]
  for (const a of todos.filter((x) => x.sexo === 'F')) {
    const ev = evDe(a)
    const pv = ev.filter((e) => e.tipo === 'parto')
    pv.forEach((p, i) => {
      if (!noPer(p.data)) return
      partos++
      if (p.tipo === 'parto' && p.retencaoPlacenta) ret++
      if (i > 0) iep.push(dias(pv[i - 1].data, p.data))
    })
    abortos += ev.filter((e) => e.tipo === 'aborto' && noPer(e.data)).length
    // idade ao primeiro parto: nascidas na fazenda (ou entradas jovens), sem partos anteriores, nascidas depois do início dos registros
    if (pv.length && !a.partosAnteriores && a.nascimento && noPer(pv[0].data) && a.entrada?.tipo !== 'compra' && (!iniRegistros || dias(a.nascimento, iniRegistros) < 600))
      ipp.push(dias(a.nascimento, pv[0].data) / 30.44)
    for (const c of ev.filter((e): e is Cob => e.tipo === 'cobertura')) {
      const r = resultadoCobertura(c, ev, !!a.baixa)
      if (r === 'positiva') { const ant = pv.filter((p) => p.data < c.data).at(-1); if (ant && noPer(c.data)) ps.push(dias(ant.data, c.data)) }
      if (!noPer(c.data) || c.cobertura === 'MN') continue // monta natural só é lançada depois da prenhez
      if (r === 'positiva') pos++
      else if (r === 'negativa') neg++
    }
  }

  // taxa de prenhez por ciclos de 21 dias (vacas; os 2 ciclos mais recentes ficam fora, sem diagnóstico)
  const ciclos: Indicadores['reproducao']['ciclos'] = []
  for (let c1 = somaDias(ref, -42); ; c1 = somaDias(c1, -21)) {
    const c0 = somaDias(c1, -21)
    if (c0 < ini) break
    ciclos.unshift({ inicio: c0, aptas: 0, servidas: 0, prenhes: 0 })
  }
  for (const a of todos.filter((x) => x.sexo === 'F')) {
    const ev = evDe(a)
    const pv = ev.filter((e) => e.tipo === 'parto').map((e) => e.data)
    if (!pv.length && !a.partosAnteriores) continue
    const covs = ev.filter((e): e is Cob => e.tipo === 'cobertura').map((c) => ({ c, r: resultadoCobertura(c, ev, !!a.baixa) }))
    const gest = covs.filter((x) => x.r === 'positiva').map(({ c }) => {
      const fim = ev.find((e) => (e.tipo === 'parto' || e.tipo === 'aborto' || e.tipo === 'cobertura') && e.data > c.data)?.data ?? a.baixa?.data ?? '9999-12-31'
      return [c.data, fim] as const
    })
    for (const ci of ciclos) {
      const c1 = somaDias(ci.inicio, 21)
      if (a.entrada && a.entrada.data > ci.inicio) continue
      if (a.baixa && a.baixa.data < c1) continue
      const up = pv.filter((p) => p <= ci.inicio).at(-1)
      if (!up && !a.partosAnteriores) continue
      if (up && dias(up, ci.inicio) < pev) continue
      if (gest.some(([g0, g1]) => g0 < ci.inicio && g1 > ci.inicio)) continue
      ci.aptas++
      const noCiclo = covs.filter(({ c }) => c.data >= ci.inicio && c.data < c1)
      if (noCiclo.length) ci.servidas++
      if (noCiclo.some((x) => x.r === 'positiva')) ci.prenhes++
    }
  }
  const sum = (k: 'aptas' | 'servidas' | 'prenhes') => ciclos.reduce((s, c) => s + c[k], 0)

  const sVacas = vacas.map(S)
  const vazias150 = vacas.filter((a) => S(a).reprodutiva !== 'gestante' && (S(a).diasEmAberto ?? 0) > 150)
  const prev: Record<string, number> = {}
  for (const a of ativos) { const p = S(a).partoPrevisto; if (p && p >= ref.slice(0, 7)) prev[p.slice(0, 7)] = (prev[p.slice(0, 7)] ?? 0) + 1 }

  // ---- leite
  const porData = new Map<string, number[]>()
  for (const p of ent.pesagens) if (!p.excluido) { const t = p.ordenhas.reduce((s, x) => s + x, 0); if (t > 0) porData.set(p.data, [...(porData.get(p.data) ?? []), t]) }
  const controles = [...porData.entries()].sort().map(([data, xs]) => ({ data, vacas: xs.length, media: media(xs)!, total: xs.reduce((s, x) => s + x, 0) }))
  const uc = controles.at(-1)

  // ---- movimentação
  const saidas = todos.filter((a) => a.baixa && noPer(a.baixa.data))
  const idadeBaixa = (a: Animal) => (a.nascimento ? dias(a.nascimento, a.baixa!.data) / 30.44 : null)
  const nasc = todos.filter((a) => a.entrada?.tipo === 'nascimento' && noPer(a.nascimento))
  const mortesBez = saidas.filter((a) => a.baixa!.tipo === 'morte' && (idadeBaixa(a) ?? 99) < 12)
  const ehVaca = (a: Animal) => a.sexo === 'F' && ((a.partosAnteriores ?? 0) > 0 || evDe(a).some((e) => e.tipo === 'parto'))
  const vacasSai = saidas.filter(ehVaca)
  const vend = vacasSai.filter((a) => a.baixa!.tipo === 'venda').length, mort = vacasSai.filter((a) => a.baixa!.tipo === 'morte').length
  const baseVacas = vacas.length + vacasSai.length

  // ---- listas de manejo (a partir de hoje)
  const ate = (n: number) => somaDias(ref, n)
  const secar = vacas.filter((a) => S(a).emLactacao && S(a).partoPrevisto && somaDias(S(a).partoPrevisto!, -60) <= ate(45))
    .map((a) => ({ animal: a, s: S(a), data: somaDias(S(a).partoPrevisto!, -60), obs: somaDias(S(a).partoPrevisto!, -60) < ref ? 'atrasada' : undefined }))
    .sort((x, y) => (x.data < y.data ? -1 : 1))
  const preParto = ativos.filter((a) => { const p = S(a).partoPrevisto; return p && p >= ref && somaDias(p, -30) <= ate(30) })
    .map((a) => ({ animal: a, s: S(a), data: somaDias(S(a).partoPrevisto!, -30) })).sort((x, y) => (x.data < y.data ? -1 : 1))
  const vacB = new Set(ent.aplicacoes.filter((x) => /bruc/i.test(x.produto)).map((x) => x.animalId))
  const brucelose = femJ.filter((a) => a.nascimento && !vacB.has(a.id)).flatMap((a) => {
    const m = idadeMeses(a, ref)!, tres = addMeses(a.nascimento!, 3), oito = addMeses(a.nascimento!, 8)
    const obs = ref >= tres && ref <= oito ? 'Em idade (3 a 8 meses), B19' : ref > oito ? 'Atrasada (mais de 8 meses), RB51' : tres <= ate(30) ? 'Completa 3 meses em breve' : null
    return obs ? [{ animal: a, s: S(a), data: tres, obs: `${obs} · ${m.toFixed(1)} meses` }] : []
  })

  return {
    ref, inicio: ini,
    rebanho: {
      vacas: vacas.length, lactacao: lact.length, secas: vacas.length - lact.length, pctLactacao: pct(lact.length, vacas.length),
      novilhas: femJ.length - bezerras.length, bezerras: bezerras.length, machos: ativos.filter((a) => a.sexo === 'M').length,
      semens: ent.animais.filter((a) => a.semen && !a.baixa && !a.excluido).length,
      categorias: Object.entries(cats).sort((a, b) => b[1] - a[1]),
    },
    reproducao: {
      iep: media(iep), nIep: iep.length, periodoServico: media(ps),
      diasEmAbertoAtual: media(sVacas.filter((s) => s.reprodutiva !== 'gestante' && s.diasEmAberto !== undefined).map((s) => s.diasEmAberto!)),
      taxaConcepcao: pct(pos, pos + neg), coberturasComResultado: pos + neg,
      taxaPrenhez: pct(sum('prenhes'), sum('aptas')), taxaServico: pct(sum('servidas'), sum('aptas')), ciclos,
      partos, abortos, pctAbortos: pct(abortos, partos + abortos), retencao: pct(ret, partos),
      idadePrimeiroParto: media(ipp),
      vacasGestantes: sVacas.filter((s) => s.reprodutiva === 'gestante').length,
      vacasInseminadas: sVacas.filter((s) => s.reprodutiva === 'inseminada').length,
      vacasVazias: sVacas.filter((s) => s.reprodutiva === 'vazia').length,
      vazias150: vazias150.length,
      partosPrevistos: Object.entries(prev).sort().slice(0, 9),
    },
    leite: {
      ultimoControle: uc?.data ?? null, vacasPesadas: uc?.vacas ?? 0, mediaVaca: uc?.media ?? null, total: uc?.total ?? null,
      del: media(lact.map((a) => S(a).del!).filter((x) => x !== undefined)),
      controles: controles.filter((c) => noPer(c.data)),
    },
    movimentacao: {
      nascimentos: nasc.length, mortesBezerros: mortesBez.length, mortalidadeBezerros: pct(mortesBez.length, nasc.length),
      vacasVendidas: vend, vacasMortas: mort, descarteVacas: pct(vend, baseVacas), mortalidadeVacas: pct(mort, baseVacas),
    },
    listas: { secar, preParto, brucelose, vazias150: vazias150.map((a) => ({ animal: a, s: S(a) })).sort((x, y) => (y.s.diasEmAberto ?? 0) - (x.s.diasEmAberto ?? 0)) },
  }
}
