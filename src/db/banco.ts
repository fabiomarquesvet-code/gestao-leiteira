// Banco local (IndexedDB via Dexie). Tudo é gravado aqui primeiro;
// a sincronização com a nuvem (Supabase) entra numa próxima etapa.
import Dexie, { type EntityTable } from 'dexie'
import type { Animal, Aplicacao, Doenca, Evento, Fazenda, Lactacao, Lote, PesagemLeite, Peso, ProgramacaoIATF, ProtocoloIATF, Retiro } from '../dominio/tipos'

export const banco = new Dexie('gestao-leiteira') as Dexie & {
  fazendas: EntityTable<Fazenda, 'id'>
  retiros: EntityTable<Retiro, 'id'>
  animais: EntityTable<Animal, 'id'>
  eventos: EntityTable<Evento, 'id'>
  lactacoes: EntityTable<Lactacao, 'id'>
  pesagens: EntityTable<PesagemLeite, 'id'>
  pesos: EntityTable<Peso, 'id'>
  aplicacoes: EntityTable<Aplicacao, 'id'>
  lotes: EntityTable<Lote, 'id'>
  doencas: EntityTable<Doenca, 'id'>
  protocolos: EntityTable<ProtocoloIATF, 'id'>
  programacoes: EntityTable<ProgramacaoIATF, 'id'>
}

banco.version(1).stores({
  fazendas: 'id, nome',
  retiros: 'id, fazendaId',
  animais: 'id, fazendaId, brinco, [fazendaId+brinco], maeId',
  eventos: 'id, fazendaId, animalId, [animalId+data], tipo, data',
  lactacoes: 'id, fazendaId, animalId',
  pesagens: 'id, fazendaId, animalId, [fazendaId+data]',
  pesos: 'id, fazendaId, animalId',
  aplicacoes: 'id, fazendaId, animalId, data',
})

banco.version(2).stores({
  lotes: 'id, fazendaId',
  doencas: 'id, fazendaId, animalId',
  protocolos: 'id, fazendaId',
  programacoes: 'id, fazendaId, inicio',
})

/** Todos os dados de uma fazenda, para os cálculos de situação, listas e indicadores. */
export async function dadosFazenda(fazendaId: string) {
  const de = <T,>(t: { where(i: string): { equals(v: string): { toArray(): Promise<T[]> } } }) => t.where('fazendaId').equals(fazendaId).toArray()
  const [animais, eventos, lactacoes, pesagens, pesos, aplicacoes, lotes, doencas, protocolos, programacoes] = await Promise.all([
    de<Animal>(banco.animais), de<Evento>(banco.eventos), de<Lactacao>(banco.lactacoes), de<PesagemLeite>(banco.pesagens), de<Peso>(banco.pesos),
    de<Aplicacao>(banco.aplicacoes), de<Lote>(banco.lotes), de<Doenca>(banco.doencas), de<ProtocoloIATF>(banco.protocolos), de<ProgramacaoIATF>(banco.programacoes),
  ])
  const vivo = <T extends { excluido?: boolean }>(xs: T[]) => xs.filter((x) => !x.excluido)
  return {
    animais: vivo(animais), eventos: vivo(eventos), lactacoes: vivo(lactacoes), pesagens: vivo(pesagens), pesos: vivo(pesos),
    aplicacoes: vivo(aplicacoes), lotes: vivo(lotes), doencas: vivo(doencas), protocolos: vivo(protocolos), programacoes: vivo(programacoes),
  }
}
export type DadosFazenda = Awaited<ReturnType<typeof dadosFazenda>>

/** Registro novo gravado neste aparelho. */
export const novoRegistro = (fazendaId: string) => ({ id: crypto.randomUUID(), fazendaId, alteradoEm: new Date().toISOString() })
