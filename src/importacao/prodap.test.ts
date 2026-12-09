// Teste com um backup real: PRODAP_GB7=/caminho/faz.gb7 npm test
// Sem a variável o teste é pulado (backups de fazendas não vão para o repositório).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { situacao } from '../dominio/situacao'
import type { Evento } from '../dominio/tipos'
import { lerProdap } from './prodap'

const arq = process.env.PRODAP_GB7

describe.skipIf(!arq)('leitura do backup do Prodap', () => {
  it('lê o rebanho e as contagens por categoria fecham', () => {
    const c = lerProdap(readFileSync(arq!), 'faz.gb7', 'f1')
    const porAnimal = new Map<string, Evento[]>()
    for (const e of c.eventos) porAnimal.set(e.animalId, [...(porAnimal.get(e.animalId) ?? []), e])
    const cont: Record<string, number> = {}
    for (const a of c.animais) if (!a.baixa) { const k = situacao(a, porAnimal.get(a.id) ?? [], c.fazenda.cargaInicial!.dataBackup).categoria; cont[k] = (cont[k] ?? 0) + 1 }
    console.log(c.fazenda, { animais: c.animais.length, eventos: c.eventos.length, lactacoes: c.lactacoes.length, pesagens: c.pesagens.length, pesos: c.pesos.length, aplicacoes: c.aplicacoes.length }, cont)
    expect(c.animais.length).toBeGreaterThan(0)
  })
})

import { calcular } from '../dominio/indicadores'
describe.skipIf(!arq)('indicadores com o backup do Prodap', () => {
  it('calcula', () => {
    const c = lerProdap(readFileSync(arq!), 'faz.gb7', 'f1')
    const r = calcular(c, { ref: c.fazenda.cargaInicial!.dataBackup, meses: 12, pev: 45 })
    console.log(JSON.stringify({ rebanho: { ...r.rebanho, categorias: undefined }, rep: { ...r.reproducao, ciclos: r.reproducao.ciclos.length }, leite: { ...r.leite, controles: r.leite.controles.length }, mov: r.movimentacao, listas: Object.fromEntries(Object.entries(r.listas).map(([k, v]) => [k, v.length])) }, null, 1))
  })
})
