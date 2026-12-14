// Listas de manejo do dia a dia: lote de cada animal, BST, agenda de IATF, carência e crescimento.
import { dias, idadeMeses, situacao, somaDias, type Situacao } from './situacao'
import { ehBst, type Animal, type Aplicacao, type Doenca, type Evento, type Lote, type Parametros, type Peso, type ProgramacaoIATF, type ProtocoloIATF } from './tipos'

const porData = <T extends { data: string }>(a: T, b: T) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)

export function agruparPorAnimal<T extends { animalId: string }>(xs: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const x of xs) { const l = m.get(x.animalId); if (l) l.push(x); else m.set(x.animalId, [x]) }
  return m
}

/** Lote atual: o da última troca de lote até a data de referência. */
export function loteAtual(eventos: Evento[], ref: string): string | undefined {
  let ult: Extract<Evento, { tipo: 'lote' }> | undefined
  for (const e of eventos) if (e.tipo === 'lote' && !e.excluido && e.data <= ref && (!ult || e.data >= ult.data)) ult = e
  return ult?.loteId
}

export interface Contexto {
  animais: Animal[]
  eventos: Evento[]
  ref: string
}

/** Situação e lote de cada animal ativo (sem sêmen), calculados uma vez. */
export function rebanhoAtivo({ animais, eventos, ref }: Contexto) {
  const ev = agruparPorAnimal(eventos.filter((e) => !e.excluido))
  return animais.filter((a) => !a.baixa && !a.excluido && !a.semen).map((a) => {
    const e = (ev.get(a.id) ?? []).sort(porData)
    return { animal: a, eventos: e, s: situacao(a, e, ref), loteId: loteAtual(e, ref) }
  })
}
export type ItemRebanho = ReturnType<typeof rebanhoAtivo>[number]

// ---------------------------------------------------------------- BST
export type StatusBst = 'atrasada' | 'hoje' | 'em-dia' | 'iniciar' | 'parar'
export interface LinhaBst { item: ItemRebanho; ultima?: string; proxima?: string; status: StatusBst; aplicacoes: number }

/**
 * Vacas em lactação que tomam ou devem começar BST. Começa a partir de bstDelInicio dias em lactação,
 * repete a cada bstIntervalo dias e para bstPararAntesSecagem dias antes da secagem prevista (60 dias antes do parto).
 */
export function listaBst(rebanho: ItemRebanho[], aplicacoes: Aplicacao[], ref: string, p: Parametros): LinhaBst[] {
  const todasBst = aplicacoes.filter((x) => !x.excluido && ehBst(x.produto))
  const bst = agruparPorAnimal(todasBst)
  // só sugere começar BST se a fazenda aplicou BST nos últimos 60 dias
  const usaBst = todasBst.some((x) => x.data <= ref && dias(x.data, ref) <= 60)
  const linhas: LinhaBst[] = []
  for (const item of rebanho) {
    const { s } = item
    if (!s.emLactacao || s.del === undefined) continue
    const daLact = (bst.get(item.animal.id) ?? []).filter((x) => !s.inicioLactacao || x.data >= s.inicioLactacao).sort(porData)
    const ultima = daLact.at(-1)?.data
    const secagem = s.partoPrevisto ? somaDias(s.partoPrevisto, -60) : undefined
    const parar = !!secagem && dias(ref, secagem) <= p.bstPararAntesSecagem
    let status: StatusBst
    let proxima: string | undefined
    if (parar) { if (!ultima || dias(ultima, ref) > p.bstIntervalo * 2) continue; status = 'parar' }
    else if (!ultima) { if (!usaBst || s.del < p.bstDelInicio) continue; status = 'iniciar'; proxima = ref }
    else {
      proxima = somaDias(ultima, p.bstIntervalo)
      status = proxima < ref ? 'atrasada' : proxima === ref ? 'hoje' : 'em-dia'
    }
    linhas.push({ item, ultima, proxima, status, aplicacoes: daLact.length })
  }
  const ordem: Record<StatusBst, number> = { atrasada: 0, hoje: 1, iniciar: 2, parar: 3, 'em-dia': 4 }
  return linhas.sort((a, b) => ordem[a.status] - ordem[b.status] || (a.proxima ?? '').localeCompare(b.proxima ?? ''))
}

// ---------------------------------------------------------------- IATF
export interface ManejoIatf { data: string; dia: number; manejo: string; programacao: ProgramacaoIATF; vacas: number }

/** Agenda de manejos das programações de IATF entre duas datas. */
export function agendaIatf(programacoes: ProgramacaoIATF[], protocolos: ProtocoloIATF[], de: string, ate: string): ManejoIatf[] {
  const prot = new Map(protocolos.map((p) => [p.id, p]))
  const out: ManejoIatf[] = []
  for (const pg of programacoes) {
    if (pg.excluido) continue
    for (const ps of prot.get(pg.protocoloId)?.passos ?? []) {
      const data = somaDias(pg.inicio, ps.dia)
      if (data >= de && data <= ate) out.push({ data, dia: ps.dia, manejo: ps.manejo, programacao: pg, vacas: pg.animalIds.length })
    }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.dia - b.dia)
}

/** Dia da IA de um protocolo: o último passo. */
export const diaIa = (p?: ProtocoloIATF) => (p?.passos.length ? Math.max(...p.passos.map((x) => x.dia)) : 0)

/** Protocolo inicial sugerido para quem ainda não cadastrou nenhum (pode ser editado). */
export const PROTOCOLO_PADRAO: Pick<ProtocoloIATF, 'nome' | 'passos'> = {
  nome: 'IATF padrão (D0, D8, D10)',
  passos: [
    { dia: 0, manejo: 'Implante de progesterona + benzoato de estradiol' },
    { dia: 8, manejo: 'Retirada do implante + prostaglandina + cipionato de estradiol + eCG' },
    { dia: 10, manejo: 'Inseminação' },
  ],
}

/** Resultado de uma programação: quantas foram inseminadas, diagnosticadas e ficaram prenhes. */
export function resultadoProgramacao(pg: ProgramacaoIATF, eventos: Evento[], protocolo?: ProtocoloIATF) {
  const dIa = somaDias(pg.inicio, diaIa(protocolo))
  const ev = agruparPorAnimal(eventos.filter((e) => !e.excluido))
  let inseminadas = 0, diagnosticadas = 0, prenhes = 0
  for (const id of pg.animalIds) {
    const es = (ev.get(id) ?? []).sort(porData)
    const ia = es.find((e) => e.tipo === 'cobertura' && (e.programacaoId === pg.id || Math.abs(dias(dIa, e.data)) <= 2))
    if (!ia) continue
    inseminadas++
    const toque = es.find((e) => e.tipo === 'toque' && e.data > ia.data && dias(ia.data, e.data) <= 120)
    if (toque?.tipo === 'toque') { diagnosticadas++; if (toque.prenhe) prenhes++ }
  }
  return { dataIa: dIa, inseminadas, diagnosticadas, prenhes }
}

// ---------------------------------------------------------------- carência
export interface LinhaCarencia { animal: Animal; aplicacao: Aplicacao; liberaLeite?: string; liberaCarne?: string; emLactacao: boolean }

/** Animais com leite ou carne em carência na data de referência. */
export function emCarencia(rebanho: ItemRebanho[], aplicacoes: Aplicacao[], ref: string): LinhaCarencia[] {
  const it = new Map(rebanho.map((r) => [r.animal.id, r]))
  const porAnimal = new Map<string, LinhaCarencia>()
  for (const a of aplicacoes) {
    if (a.excluido || !it.has(a.animalId)) continue
    const leite = a.carenciaLeite ? somaDias(a.data, a.carenciaLeite) : undefined
    const carne = a.carenciaCarne ? somaDias(a.data, a.carenciaCarne) : undefined
    if (!(leite && leite > ref) && !(carne && carne > ref)) continue
    const atual = porAnimal.get(a.animalId)
    const l: LinhaCarencia = { animal: it.get(a.animalId)!.animal, aplicacao: a, liberaLeite: leite && leite > ref ? leite : undefined, liberaCarne: carne && carne > ref ? carne : undefined, emLactacao: it.get(a.animalId)!.s.emLactacao }
    if (!atual || (l.liberaLeite ?? '') > (atual.liberaLeite ?? '')) porAnimal.set(a.animalId, l)
  }
  return [...porAnimal.values()].sort((a, b) => Number(b.emLactacao) - Number(a.emLactacao) || (a.liberaLeite ?? '').localeCompare(b.liberaLeite ?? ''))
}

/** Casos de doença ainda sem desfecho. */
export const doencasAbertas = (doencas: Doenca[]) => doencas.filter((d) => !d.excluido && !d.fim && !d.desfecho)

// ---------------------------------------------------------------- crescimento
export const PESO_NASCER_PADRAO = 35

export interface LinhaCrescimento {
  item: ItemRebanho
  idadeMeses?: number
  ultimo?: Peso
  /** GMD entre as duas últimas pesagens e desde o nascimento, em kg/dia. */
  gmdRecente?: number
  gmdVida?: number
  esperado?: number
  /** Peso atual em % do esperado pela meta de GMD. */
  pctMeta?: number
  desmamada: boolean
}

/** Pesos de um animal com o GMD de cada intervalo. */
export function curvaPeso(pesos: Peso[]): (Peso & { gmd?: number })[] {
  const ps = pesos.filter((p) => !p.excluido).sort(porData)
  return ps.map((p, i) => (i && dias(ps[i - 1].data, p.data) > 0 ? { ...p, gmd: (p.kg - ps[i - 1].kg) / dias(ps[i - 1].data, p.data) } : p))
}

/** Bezerras e novilhas (fêmeas que ainda não pariram) com peso, GMD e comparação com a meta. */
export function crescimento(rebanho: ItemRebanho[], pesos: Peso[], ref: string, metaGmd: number): LinhaCrescimento[] {
  const pp = agruparPorAnimal(pesos)
  return rebanho.filter((r) => r.animal.sexo === 'F' && !r.s.vaca).map((item) => {
    const a = item.animal
    const curva = curvaPeso(pp.get(a.id) ?? [])
    const ultimo = curva.at(-1)
    const nasc = curva.find((p) => p.tipo === 'nascimento')?.kg ?? PESO_NASCER_PADRAO
    const idade = a.nascimento && ultimo ? dias(a.nascimento, ultimo.data) : undefined
    const esperado = idade !== undefined ? nasc + metaGmd * idade : undefined
    return {
      item, idadeMeses: idadeMeses(a, ref), ultimo, gmdRecente: curva.at(-1)?.gmd,
      gmdVida: ultimo && idade ? (ultimo.kg - nasc) / idade : undefined,
      esperado, pctMeta: esperado && ultimo ? (ultimo.kg / esperado) * 100 : undefined,
      desmamada: !!a.desmama || curva.some((p) => p.tipo === 'desmama'),
    }
  }).sort((x, y) => (y.idadeMeses ?? 0) - (x.idadeMeses ?? 0))
}

// ---------------------------------------------------------------- lotes
export function contagemLotes(rebanho: ItemRebanho[], lotes: Lote[]) {
  const c = new Map<string, ItemRebanho[]>()
  for (const r of rebanho) { const k = r.loteId ?? ''; c.set(k, [...(c.get(k) ?? []), r]) }
  return [...lotes.filter((l) => !l.excluido).map((l) => ({ lote: l as Lote | undefined, animais: c.get(l.id) ?? [] })), { lote: undefined, animais: c.get('') ?? [] }]
}

export type { Situacao }
