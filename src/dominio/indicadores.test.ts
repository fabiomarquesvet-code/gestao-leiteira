import { describe, expect, it } from 'vitest'
import { calcular, resultadoCobertura } from './indicadores'
import type { Animal, Evento } from './tipos'

const base = { fazendaId: 'f', alteradoEm: '2026-01-01T00:00:00Z' }
let n = 0
const ev = (animalId: string, e: Record<string, unknown>) => ({ ...base, id: `e${n++}`, animalId, ...e }) as Evento
const vaca = (id: string): Animal => ({ ...base, id, brinco: id, sexo: 'F', nascimento: '2020-01-01', partosAnteriores: 1 })

describe('resultadoCobertura', () => {
  it('toque positivo, nova cobertura, exame e pendente', () => {
    const c1 = ev('a', { tipo: 'cobertura', data: '2026-01-01', cobertura: 'IA' })
    expect(resultadoCobertura(c1 as never, [c1, ev('a', { tipo: 'toque', data: '2026-02-05', prenhe: true })], false)).toBe('positiva')
    expect(resultadoCobertura(c1 as never, [c1, ev('a', { tipo: 'cobertura', data: '2026-01-22', cobertura: 'IA' })], false)).toBe('negativa')
    expect(resultadoCobertura(c1 as never, [c1, ev('a', { tipo: 'ocorrencia', data: '2026-02-05', ocorrencia: 'Ov. Liso' })], false)).toBe('negativa')
    expect(resultadoCobertura(c1 as never, [c1], false)).toBe('pendente')
  })
})

describe('calcular', () => {
  it('IEP, concepção e lista de secagem', () => {
    const eventos = [
      ev('a', { tipo: 'parto', data: '2025-03-01', crias: [] }),
      ev('a', { tipo: 'cobertura', data: '2025-05-20', cobertura: 'IA' }),
      ev('a', { tipo: 'cobertura', data: '2025-06-10', cobertura: 'IA' }),
      ev('a', { tipo: 'toque', data: '2025-07-15', prenhe: true }),
      ev('a', { tipo: 'parto', data: '2026-03-20', crias: [{ sexo: 'F' }] }),
      ev('b', { tipo: 'parto', data: '2026-01-10', crias: [] }),
      ev('b', { tipo: 'cobertura', data: '2026-04-01', cobertura: 'IA' }),
      ev('b', { tipo: 'toque', data: '2026-05-05', prenhe: true }),
    ]
    const r = calcular({ animais: [vaca('a'), vaca('b')], eventos, pesagens: [], aplicacoes: [] }, { ref: '2026-11-01', meses: 12, pev: 45 })
    expect(r.reproducao.iep).toBe(384)
    expect(r.reproducao.taxaConcepcao).toBe(100) // a 1ª IA da vaca a ficou fora do período
    expect(r.rebanho.vacas).toBe(2)
    // vaca b: parto previsto 01/04 + 283 dias = 08/01/2027, secagem 09/11/2026, dentro de 45 dias
    expect(r.listas.secar.map((l) => l.animal.id)).toEqual(['b'])
  })
})
