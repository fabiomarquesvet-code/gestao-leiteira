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
  parametros?: Partial<Parametros>
}

/** Parâmetros de manejo da fazenda (valores padrão em PARAMETROS_PADRAO). */
export interface Parametros {
  /** Período de espera voluntário, em dias. */
  pev: number
  /** BST: intervalo entre aplicações, DEL para começar e dias antes da secagem prevista para parar. */
  bstIntervalo: number
  bstDelInicio: number
  bstPararAntesSecagem: number
  /** Ganho de peso diário esperado das bezerras e novilhas, em kg/dia. */
  metaGmd: number
}

export const PARAMETROS_PADRAO: Parametros = { pev: 45, bstIntervalo: 14, bstDelInicio: 60, bstPararAntesSecagem: 30, metaGmd: 0.7 }

export const parametros = (f?: Fazenda): Parametros => ({ ...PARAMETROS_PADRAO, ...f?.parametros })

/** Lote de manejo (Lote 1, Lote 2, pré-parto...). O lote de cada animal vem dos eventos de troca de lote. */
export interface Lote extends Registro {
  nome: string
  ativo: boolean
  codigoOrigem?: number
}

export interface Retiro extends Registro {
  nome: string
  codigoOrigem?: number
}

export type TipoEntrada = 'nascimento' | 'compra' | 'cadastro' | 'transferencia'
export type TipoBaixa = 'venda' | 'morte' | 'transferencia' | 'outra'
/** Classificação da baixa para taxa de descarte: voluntária, descarte involuntário ou morte. */
export type ClasseBaixa = 'voluntaria' | 'involuntaria' | 'morte'

/** Motivos de baixa padronizados (lista do Ideagri reduzida ao que se usa em leite). */
export const MOTIVOS_BAIXA: Record<ClasseBaixa, string[]> = {
  voluntaria: ['Venda para produção', 'Baixa produção', 'Idade avançada', 'Abate', 'Venda de bezerro', 'Excesso de animais'],
  involuntaria: ['Problemas reprodutivos', 'Mastite', 'Problemas de casco', 'Problemas de úbere', 'Doença', 'Acidente', 'Temperamento', 'Outras'],
  morte: ['Tristeza parasitária', 'Pneumonia', 'Diarreia', 'Problemas no parto', 'Retenção de placenta', 'Metabólica', 'Acidente', 'Desconhecida', 'Outras'],
}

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
  baixa?: { data: string; tipo: TipoBaixa; classe?: ClasseBaixa; motivo?: string; valor?: number }
  /** Data de desmama/desaleitamento. */
  desmama?: string
  /** Partos e lactações anteriores ao uso do sistema (animais comprados). */
  partosAnteriores?: number
  lactacoesAnteriores?: number
  codigoOrigem?: number // CDANIMAL do Prodap
  observacao?: string
}

export type TipoCobertura = 'IA' | 'MC' | 'MN' | 'TE'

export type Evento =
  | (EventoBase & {
      tipo: 'cobertura'; cobertura: TipoCobertura; touro?: string; inseminador?: string; numero?: number
      /** IA em tempo fixo (protocolo) ou IA no cio observado. */
      iatf?: boolean; programacaoId?: string
    })
  | (EventoBase & { tipo: 'toque'; prenhe: boolean; partoPrevisto?: string })
  | (EventoBase & {
      tipo: 'parto'; crias: Cria[]; retencaoPlacenta?: boolean
      facilidade?: FacilidadeParto
      colostro?: { brix?: number; litros?: number }
    })
  /** Aborto tardio pode iniciar uma lactação (iniciaLactacao). */
  | (EventoBase & { tipo: 'aborto'; iniciaLactacao?: boolean })
  /** Lactação iniciada sem parto (indução hormonal). */
  | (EventoBase & { tipo: 'inducao' })
  | (EventoBase & { tipo: 'secagem'; motivo?: string })
  | (EventoBase & { tipo: 'ocorrencia'; ocorrencia: string })
  | (EventoBase & { tipo: 'lote'; loteId: string })

export interface Cria { sexo: Sexo; animalId?: string; natimorto?: boolean; peso?: number }

export type FacilidadeParto = 'normal' | 'auxiliado' | 'dificil' | 'cesarea'
export const FACILIDADE_PARTO: Record<FacilidadeParto, string> = { normal: 'Normal', auxiliado: 'Auxiliado (bezerro puxado)', dificil: 'Difícil (complicado)', cesarea: 'Cesariana' }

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

export type TipoPeso = 'nascimento' | 'desmama' | 'rotina' | 'aptidao' | 'entrada' | 'parto' | 'outro'
export const TIPOS_PESO: Record<TipoPeso, string> = { nascimento: 'Nascimento', desmama: 'Desmama', rotina: 'Rotina', aptidao: 'Aptidão (cobertura)', entrada: 'Entrada na fazenda', parto: 'Parto', outro: 'Outro' }

export interface Peso extends Registro {
  animalId: string
  data: string
  kg: number
  tipo?: TipoPeso
  escore?: number
}

export interface Aplicacao extends Registro {
  animalId: string
  data: string
  produto: string
  loteProduto?: string
  dose?: number
  /** Dias de carência do leite e da carne a partir da aplicação. */
  carenciaLeite?: number
  carenciaCarne?: number
  doencaId?: string
}

/** BST (somatotropina): Lactotropin, Posilac, Boostin... */
export const ehBst = (produto: string) => /lactotropin|posilac|boostin|bst|somatotrop|somavet/i.test(produto)

/** Caso de doença: do diagnóstico ao desfecho. Os tratamentos são as aplicações ligadas a ele. */
export interface Doenca extends Registro {
  animalId: string
  doenca: string
  inicio: string
  fim?: string
  desfecho?: 'cura' | 'cronico' | 'descarte' | 'morte'
  /** Mastite: quartos afetados (AD, AE, PD, PE) e resultado da cultura. */
  quartos?: string[]
  cultura?: string
  obs?: string
}

export const DOENCAS_COMUNS = ['Mastite clínica', 'Tristeza parasitária', 'Retenção de placenta', 'Metrite', 'Pneumonia', 'Diarreia', 'Pododermatite', 'Cetose', 'Hipocalcemia', 'Deslocamento de abomaso', 'Outra']

/** Protocolo de IATF: os manejos de cada dia, contados do D0 (implante). */
export interface ProtocoloIATF extends Registro {
  nome: string
  passos: { dia: number; manejo: string }[]
  ativo: boolean
}

/** Uma rodada de IATF: o protocolo, o D0 e as vacas que entraram. */
export interface ProgramacaoIATF extends Registro {
  nome: string
  protocoloId: string
  inicio: string
  animalIds: string[]
}
