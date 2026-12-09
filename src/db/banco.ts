// Banco local (IndexedDB via Dexie). Tudo é gravado aqui primeiro;
// a sincronização com a nuvem (Supabase) entra numa próxima etapa.
import Dexie, { type EntityTable } from 'dexie'
import type { Animal, Aplicacao, Evento, Fazenda, Lactacao, PesagemLeite, Peso, Retiro } from '../dominio/tipos'

export const banco = new Dexie('gestao-leiteira') as Dexie & {
  fazendas: EntityTable<Fazenda, 'id'>
  retiros: EntityTable<Retiro, 'id'>
  animais: EntityTable<Animal, 'id'>
  eventos: EntityTable<Evento, 'id'>
  lactacoes: EntityTable<Lactacao, 'id'>
  pesagens: EntityTable<PesagemLeite, 'id'>
  pesos: EntityTable<Peso, 'id'>
  aplicacoes: EntityTable<Aplicacao, 'id'>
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
