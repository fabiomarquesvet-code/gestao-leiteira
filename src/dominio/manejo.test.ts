import { describe, expect, it } from 'vitest'
import { agendaIatf, crescimento, emCarencia, listaBst, loteAtual, rebanhoAtivo, resultadoProgramacao } from './manejo'
import { situacao } from './situacao'
import { PARAMETROS_PADRAO, type Animal, type Aplicacao, type Evento, type Peso, type ProgramacaoIATF, type ProtocoloIATF } from './tipos'

const base = { fazendaId: 'f', alteradoEm: '2026-01-01T00:00:00Z' }
let n = 0
const ev = (animalId: string, e: Record<string, unknown>) => ({ ...base, id: `e${n++}`, animalId, ...e }) as Evento
const animal = (id: string, extra: Partial<Animal> = {}): Animal => ({ ...base, id, brinco: id, sexo: 'F', nascimento: '2021-01-01', ...extra })
const apl = (animalId: string, data: string, produto: string, extra: Partial<Aplicacao> = {}): Aplicacao => ({ ...base, id: `a${n++}`, animalId, data, produto, ...extra })
const ref = '2026-12-14'

describe('lote atual', () => {
  it('é o da última troca até a data', () => {
    const es = [ev('v', { tipo: 'lote', data: '2026-01-01', loteId: 'L1' }), ev('v', { tipo: 'lote', data: '2026-06-01', loteId: 'L2' }), ev('v', { tipo: 'lote', data: '2027-01-01', loteId: 'L3' })]
    expect(loteAtual(es, ref)).toBe('L2')
  })
})

describe('lactação sem parto', () => {
  it('aborto com lactação e indução colocam a vaca em lactação', () => {
    const a = animal('v')
    const s1 = situacao(a, [ev('v', { tipo: 'parto', data: '2025-01-01', crias: [] }), ev('v', { tipo: 'secagem', data: '2025-10-01' }), ev('v', { tipo: 'aborto', data: '2026-06-22', iniciaLactacao: true })], ref)
    expect(s1.emLactacao).toBe(true)
    expect(s1.del).toBe(175)
    const s2 = situacao(animal('n'), [ev('n', { tipo: 'inducao', data: '2026-08-21' })], ref)
    expect(s2.vaca).toBe(true)
    expect(s2.emLactacao).toBe(true)
  })
})

describe('BST', () => {
  const p = PARAMETROS_PADRAO
  const animais = [animal('a'), animal('b'), animal('c'), animal('d')]
  const eventos = [
    ev('a', { tipo: 'parto', data: '2026-08-01', crias: [] }), // 135 DEL, BST em dia
    ev('b', { tipo: 'parto', data: '2026-08-01', crias: [] }), // 135 DEL, BST atrasada
    ev('c', { tipo: 'parto', data: '2026-09-01', crias: [] }), // 104 DEL, sem BST: começar
    ev('d', { tipo: 'parto', data: '2026-11-01', crias: [] }), // 43 DEL: ainda não
  ]
  const aplicacoes = [apl('a', '2026-12-10', 'Lactotropin'), apl('b', '2026-11-20', 'Posilac'), apl('c', '2026-12-01', 'Vacina aftosa')]
  it('separa atrasadas, em dia e a começar', () => {
    const r = listaBst(rebanhoAtivo({ animais, eventos, ref }), aplicacoes, ref, p)
    const st = Object.fromEntries(r.map((l) => [l.item.animal.id, l.status]))
    expect(st).toEqual({ a: 'em-dia', b: 'atrasada', c: 'iniciar' })
    expect(r.find((l) => l.item.animal.id === 'a')!.proxima).toBe('2026-12-24')
    expect(r[0].item.animal.id).toBe('b')
  })
})

describe('IATF', () => {
  const prot: ProtocoloIATF = { ...base, id: 'p', nome: 'P', ativo: true, passos: [{ dia: 0, manejo: 'Implante' }, { dia: 8, manejo: 'Retirada' }, { dia: 10, manejo: 'IA' }] }
  const pg: ProgramacaoIATF = { ...base, id: 'g', nome: 'IATF', protocoloId: 'p', inicio: '2026-12-10', animalIds: ['a', 'b'] }
  it('monta a agenda pelos dias do protocolo', () => {
    expect(agendaIatf([pg], [prot], ref, '2026-12-31').map((m) => [m.data, m.dia])).toEqual([['2026-12-18', 8], ['2026-12-20', 10]])
  })
  it('conta inseminadas e prenhes da programação', () => {
    const es = [ev('a', { tipo: 'cobertura', data: '2026-12-20', cobertura: 'IA', iatf: true }), ev('a', { tipo: 'toque', data: '2027-01-25', prenhe: true }), ev('b', { tipo: 'cobertura', data: '2026-12-21', cobertura: 'IA' })]
    expect(resultadoProgramacao(pg, es, prot)).toEqual({ dataIa: '2026-12-20', inseminadas: 2, diagnosticadas: 1, prenhes: 1 })
  })
})

describe('carência', () => {
  it('lista quem ainda tem leite em carência', () => {
    const animais = [animal('a'), animal('b')]
    const eventos = [ev('a', { tipo: 'parto', data: '2026-10-01', crias: [] }), ev('b', { tipo: 'parto', data: '2026-10-01', crias: [] })]
    const r = emCarencia(rebanhoAtivo({ animais, eventos, ref }), [apl('a', '2026-12-12', 'Mercepton', { carenciaLeite: 4 }), apl('b', '2026-12-01', 'Mercepton', { carenciaLeite: 4 })], ref)
    expect(r.map((l) => [l.animal.id, l.liberaLeite])).toEqual([['a', '2026-12-16']])
  })
})

describe('crescimento', () => {
  it('calcula GMD e % da meta', () => {
    const b = animal('b', { nascimento: '2026-06-17' })
    const pesos: Peso[] = [
      { ...base, id: 'p1', animalId: 'b', data: '2026-06-17', kg: 40, tipo: 'nascimento' },
      { ...base, id: 'p2', animalId: 'b', data: '2026-10-15', kg: 110, tipo: 'rotina' },
      { ...base, id: 'p3', animalId: 'b', data: '2026-12-14', kg: 150, tipo: 'rotina' },
    ]
    const [l] = crescimento(rebanhoAtivo({ animais: [b], eventos: [], ref }), pesos, ref, 0.7)
    expect(l.gmdRecente).toBeCloseTo(40 / 60, 3)
    expect(l.gmdVida).toBeCloseTo(110 / 180, 3)
    expect(l.esperado).toBeCloseTo(40 + 0.7 * 180, 3)
    expect(l.pctMeta).toBeCloseTo((150 / 166) * 100, 1)
  })
})
