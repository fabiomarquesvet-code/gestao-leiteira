// Situação atual de um animal, calculada só a partir do cadastro e dos eventos.
// Regras alinhadas ao artefato "Indicadores de Rebanho Prodap".
import type { Animal, Evento } from './tipos'

export const DIAS_GESTACAO = 283
/** Ocorrências que não indicam falha da cobertura. */
export const OC_NEUTRA = /retoque|aguard|gest|prenh|confirm|positiv|descarte|seca|secag/i
const DIA = 86_400_000

export type SituacaoReprodutiva = 'vazia' | 'inseminada' | 'gestante'

export interface Situacao {
  vaca: boolean
  emLactacao: boolean
  reprodutiva: SituacaoReprodutiva
  ultimoParto?: string
  ultimaCobertura?: string
  partoPrevisto?: string
  /** Dias em lactação na data de referência. */
  del?: number
  /** Início da lactação atual ou da última (parto, aborto com lactação ou indução). */
  inicioLactacao?: string
  /** Dias do último parto até a concepção (gestante) ou até a data de referência. */
  diasEmAberto?: number
  categoria: string
}

export function dias(de: string, ate: string): number {
  return Math.round((Date.parse(ate) - Date.parse(de)) / DIA)
}

export function somaDias(data: string, n: number): string {
  return new Date(Date.parse(data) + n * DIA).toISOString().slice(0, 10)
}

export function idadeMeses(a: Animal, ref: string): number | undefined {
  return a.nascimento ? dias(a.nascimento, ref) / 30.44 : undefined
}

/** Eventos que começam uma lactação: parto, aborto tardio com lactação e indução. */
export const iniciaLactacao = (e: Evento) => e.tipo === 'parto' || e.tipo === 'inducao' || (e.tipo === 'aborto' && !!e.iniciaLactacao)

export function situacao(animal: Animal, eventos: Evento[], ref: string): Situacao {
  const ev = eventos.filter((e) => e.animalId === animal.id && !e.excluido && e.data <= ref).sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))
  const partos = ev.filter((e) => e.tipo === 'parto')
  const ultimoParto = partos.at(-1)?.data
  const vaca = partos.length > 0 || (animal.partosAnteriores ?? 0) > 0 || ev.some(iniciaLactacao)

  // fim de gestação: parto ou aborto
  const fimGest = ev.filter((e) => e.tipo === 'parto' || e.tipo === 'aborto').at(-1)?.data
  const coberturas = ev.filter((e) => e.tipo === 'cobertura' && (!fimGest || e.data > fimGest))
  const ultimaCob = coberturas.at(-1)

  let reprodutiva: SituacaoReprodutiva = 'vazia'
  let partoPrevisto: string | undefined
  let concepcao: string | undefined
  if (ultimaCob) {
    const toque = ev.filter((e) => e.tipo === 'toque' && e.data >= ultimaCob.data).at(-1)
    // exame ginecológico ou protocolo lançado depois da cobertura (ovário liso, folículo, IATF...)
    // sem toque positivo indica que ela não emprenhou
    const exameDepois = ev.some((e) => e.tipo === 'ocorrencia' && e.data > ultimaCob.data && !OC_NEUTRA.test(e.ocorrencia))
    if (!toque) reprodutiva = exameDepois ? 'vazia' : 'inseminada'
    else if (toque.tipo === 'toque' && toque.prenhe) {
      reprodutiva = 'gestante'
      concepcao = ultimaCob.data
      partoPrevisto = toque.partoPrevisto ?? somaDias(ultimaCob.data, DIAS_GESTACAO)
    }
  }

  const ultimaSecagem = ev.filter((e) => e.tipo === 'secagem').at(-1)?.data
  const inicioLact = ev.filter(iniciaLactacao).at(-1)?.data
  const emLactacao = !!inicioLact && (!ultimaSecagem || ultimaSecagem < inicioLact) && !animal.baixa
  const del = emLactacao && inicioLact ? dias(inicioLact, ref) : undefined
  const diasEmAberto = ultimoParto ? dias(ultimoParto, concepcao ?? ref) : undefined

  return {
    vaca,
    emLactacao,
    reprodutiva,
    ultimoParto,
    ultimaCobertura: ultimaCob?.data,
    partoPrevisto,
    del,
    inicioLactacao: inicioLact,
    diasEmAberto,
    categoria: categoria(animal, vaca, emLactacao, reprodutiva, ref),
  }
}

const ROTULO: Record<SituacaoReprodutiva, string> = { vazia: 'vazia', inseminada: 'inseminada', gestante: 'gestante' }

function categoria(a: Animal, vaca: boolean, lact: boolean, rep: SituacaoReprodutiva, ref: string): string {
  if (a.semen) return 'Sêmen'
  if (a.baixa) return 'Baixado'
  if (a.sexo === 'M') {
    const m = idadeMeses(a, ref)
    return m !== undefined && m < 12 ? 'Bezerro' : 'Macho acima de 12 meses'
  }
  if (vaca) return `Vaca ${lact ? 'em lactação' : 'seca'} ${ROTULO[rep]}`
  const m = idadeMeses(a, ref)
  if (m !== undefined && m < 12) return 'Bezerra'
  return `Novilha ${ROTULO[rep]}`
}
