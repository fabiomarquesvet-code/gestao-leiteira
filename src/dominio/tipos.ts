// Modelo de dados do app. Datas sempre no formato ISO "AAAA-MM-DD".
// A situação atual do animal (categoria, gestante, em lactação) não é gravada:
// é calculada a partir dos eventos (ver situacao.ts).

export type Sexo = 'F' | 'M'

/** Metadados comuns a todo registro, necessários para a sincronização sem internet. */
export interface Registro {
  id: string // gerado no aparelho (crypto.randomUUID)
  fazendaId: string
  alteradoEm: string // ISO com hora
  alteradoPor?: string
  excluido?: boolean
}

export interface Fazenda {
  id: string
  nome: string
  proprietario?: string
  cidade?: string
  uf?: string
  cargaInicial?: { origem: 'prodap' | 'ideagri'; arquivo: string; dataBackup: string }
}

export interface Retiro extends Registro {
  nome: string
  codigoOrigem?: number
}

export type TipoEntrada = 'nascimento' | 'compra' | 'cadastro' | 'transferencia'
export type TipoBaixa = 'venda' | 'morte' | 'transferencia' | 'outra'

export interface Animal extends Registro {
  brinco: string
  nome?: string
  sexo: Sexo
  nascimento?: string
  grauSangue?: string
  retiroId?: string
  paiId?: string
  maeId?: string
  paiNome?: string
  /** Sêmen ou embrião guardado no botijão, não um animal do rebanho. */
  semen?: boolean
  entrada?: { data: string; tipo: TipoEntrada }
  baixa?: { data: string; tipo: TipoBaixa; motivo?: string; valor?: number }
  /** Partos e lactações anteriores ao uso do sistema (animais comprados). */
  partosAnteriores?: number
  lactacoesAnteriores?: number
  codigoOrigem?: number // CDANIMAL do Prodap
  observacao?: string
}

export type TipoCobertura = 'IA' | 'MC' | 'MN' | 'TE'

export type Evento =
  | (EventoBase & { tipo: 'cobertura'; cobertura: TipoCobertura; touro?: string; inseminador?: string; numero?: number })
  | (EventoBase & { tipo: 'toque'; prenhe: boolean; partoPrevisto?: string })
  | (EventoBase & { tipo: 'parto'; crias: { sexo: Sexo; animalId?: string }[]; retencaoPlacenta?: boolean })
  | (EventoBase & { tipo: 'aborto' })
  | (EventoBase & { tipo: 'secagem' })
  | (EventoBase & { tipo: 'ocorrencia'; ocorrencia: string })

interface EventoBase extends Registro {
  animalId: string
  data: string
  obs?: string
}

export type TipoEvento = Evento['tipo']

export interface Lactacao extends Registro {
  animalId: string
  inicio: string
  fim?: string
  producaoTotal?: number
  producao305?: number
}

export interface PesagemLeite extends Registro {
  animalId: string
  data: string
  ordenhas: number[] // kg por ordenha, até 3
}

export interface Peso extends Registro {
  animalId: string
  data: string
  kg: number
  escore?: number
}

export interface Aplicacao extends Registro {
  animalId: string
  data: string
  produto: string
  loteProduto?: string
  dose?: number
}
