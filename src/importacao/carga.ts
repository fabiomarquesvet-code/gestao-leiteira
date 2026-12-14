// Carga inicial de uma fazenda: lida de um backup do Prodap ou do Ideagri, ou de um JSON já convertido.
import { banco } from '../db/banco'
import type { Animal, Aplicacao, Doenca, Evento, Fazenda, Lactacao, Lote, PesagemLeite, Peso, ProgramacaoIATF, ProtocoloIATF, Retiro } from '../dominio/tipos'

export interface Carga {
  formato: 'gestao-leiteira-carga-v1'
  fazenda: Fazenda
  retiros: Retiro[]
  animais: Animal[]
  eventos: Evento[]
  lactacoes: Lactacao[]
  pesagens: PesagemLeite[]
  pesos: Peso[]
  aplicacoes: Aplicacao[]
  lotes?: Lote[]
  doencas?: Doenca[]
  protocolos?: ProtocoloIATF[]
  programacoes?: ProgramacaoIATF[]
}

export function validarCarga(x: unknown): Carga {
  const c = x as Carga
  if (!c || c.formato !== 'gestao-leiteira-carga-v1' || !c.fazenda?.id || !Array.isArray(c.animais)) {
    throw new Error('Arquivo não é uma carga do Gestão Leiteira.')
  }
  return c
}

/** Grava a carga no banco local, substituindo os dados anteriores da mesma fazenda. */
export async function importarCarga(c: Carga): Promise<void> {
  const f = c.fazenda.id
  const tabelas = [banco.retiros, banco.animais, banco.eventos, banco.lactacoes, banco.pesagens, banco.pesos, banco.aplicacoes, banco.lotes, banco.doencas, banco.protocolos, banco.programacoes]
  await banco.transaction('rw', [banco.fazendas, ...tabelas], async () => {
    for (const t of tabelas) await t.where('fazendaId').equals(f).delete()
    await banco.fazendas.put(c.fazenda)
    await banco.retiros.bulkPut(c.retiros)
    await banco.animais.bulkPut(c.animais)
    await banco.eventos.bulkPut(c.eventos)
    await banco.lactacoes.bulkPut(c.lactacoes)
    await banco.pesagens.bulkPut(c.pesagens)
    await banco.pesos.bulkPut(c.pesos)
    await banco.aplicacoes.bulkPut(c.aplicacoes)
    await banco.lotes.bulkPut(c.lotes ?? [])
    await banco.doencas.bulkPut(c.doencas ?? [])
    await banco.protocolos.bulkPut(c.protocolos ?? [])
    await banco.programacoes.bulkPut(c.programacoes ?? [])
  })
}
