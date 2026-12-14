// Teste com um backup real: IDEAGRI_FBK=/caminho/dados.fbk npm test
// Sem a variável o teste é pulado (backups de fazendas não vão para o repositório).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { calcular } from '../dominio/indicadores'
import { situacao } from '../dominio/situacao'
import type { Evento } from '../dominio/tipos'
import { lerIdeagri } from './ideagri'

const arq = process.env.IDEAGRI_FBK

describe.skipIf(!arq)('leitura do backup do Ideagri', () => {
  it('lê rebanho, reprodução, leite, lotes, sanidade e IATF', () => {
    const c = lerIdeagri(readFileSync(arq!), 'dados.fbk', 'f1')
    const porAnimal = new Map<string, Evento[]>()
    for (const e of c.eventos) porAnimal.set(e.animalId, [...(porAnimal.get(e.animalId) ?? []), e])
    const cont: Record<string, number> = {}
    for (const a of c.animais) if (!a.baixa) { const k = situacao(a, porAnimal.get(a.id) ?? [], c.fazenda.cargaInicial!.dataBackup).categoria; cont[k] = (cont[k] ?? 0) + 1 }
    const tipos: Record<string, number> = {}
    for (const e of c.eventos) tipos[e.tipo] = (tipos[e.tipo] ?? 0) + 1
    console.log(c.fazenda, { animais: c.animais.length, lactacoes: c.lactacoes.length, pesagens: c.pesagens.length, pesos: c.pesos.length, aplicacoes: c.aplicacoes.length, lotes: c.lotes?.length, doencas: c.doencas?.length, protocolos: c.protocolos?.map((p) => [p.nome, p.passos.length]), programacoes: c.programacoes?.map((p) => [p.nome, p.animalIds.length]) }, tipos, cont)
    expect(c.animais.length).toBeGreaterThan(0)
    expect(c.eventos.some((e) => e.tipo === 'cobertura' && e.iatf)).toBe(true)
    const r = calcular(c, { ref: c.fazenda.cargaInicial!.dataBackup, meses: 12, pev: 45 })
    console.log(JSON.stringify({ rebanho: { ...r.rebanho, categorias: undefined }, rep: { ...r.reproducao, ciclos: r.reproducao.ciclos.length }, leite: { ...r.leite, controles: r.leite.controles.length } }))
  })
})
