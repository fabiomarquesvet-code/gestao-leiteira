// Importa o backup no banco local (IndexedDB simulado). PRODAP_GB7=/caminho/faz.gb7 npm test
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { banco } from '../db/banco'
import { importarCarga } from './carga'
import { lerProdap } from './prodap'

const arq = process.env.PRODAP_GB7
describe.skipIf(!arq)('importação no banco local', () => {
  it('grava e reimporta sem duplicar', async () => {
    const c = lerProdap(readFileSync(arq!), 'faz.gb7', 'f1')
    await importarCarga(c)
    await importarCarga(lerProdap(readFileSync(arq!), 'faz.gb7', 'f1'))
    expect(await banco.animais.where('fazendaId').equals('f1').count()).toBe(c.animais.length)
    expect(await banco.eventos.where('fazendaId').equals('f1').count()).toBe(c.eventos.length)
  })
})
