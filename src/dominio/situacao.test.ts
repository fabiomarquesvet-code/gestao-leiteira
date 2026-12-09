import { describe, expect, it } from 'vitest'
import { situacao } from './situacao'
import type { Animal, Evento } from './tipos'

const base = { fazendaId: 'f', alteradoEm: '2026-01-01T00:00:00Z' }
const vaca: Animal = { ...base, id: 'a', brinco: '091', sexo: 'F', nascimento: '2021-11-14' }
let n = 0
const ev = (e: Record<string, unknown>) => ({ ...base, id: `e${n++}`, animalId: 'a', ...e }) as Evento

describe('situacao', () => {
  it('vaca em lactação gestante, com parto previsto e dias em aberto', () => {
    const eventos = [
      ev({ tipo: 'parto', data: '2026-02-09', crias: [{ sexo: 'M' }] }),
      ev({ tipo: 'cobertura', data: '2026-05-10', cobertura: 'IA' }),
      ev({ tipo: 'toque', data: '2026-06-15', prenhe: true }),
    ]
    const s = situacao(vaca, eventos, '2026-07-01')
    expect(s.vaca).toBe(true)
    expect(s.emLactacao).toBe(true)
    expect(s.reprodutiva).toBe('gestante')
    expect(s.partoPrevisto).toBe('2027-02-17')
    expect(s.diasEmAberto).toBe(90)
    expect(s.del).toBe(142)
    expect(s.categoria).toBe('Vaca em lactação gestante')
  })

  it('cobertura sem toque deixa a vaca inseminada; secagem encerra a lactação', () => {
    const eventos = [
      ev({ tipo: 'parto', data: '2025-01-10', crias: [] }),
      ev({ tipo: 'secagem', data: '2025-11-01' }),
      ev({ tipo: 'cobertura', data: '2025-11-20', cobertura: 'MC' }),
    ]
    const s = situacao(vaca, eventos, '2025-12-01')
    expect(s.emLactacao).toBe(false)
    expect(s.reprodutiva).toBe('inseminada')
    expect(s.categoria).toBe('Vaca seca inseminada')
  })

  it('toque negativo deixa vazia; bezerra pela idade', () => {
    const s = situacao({ ...vaca, nascimento: '2026-03-01' }, [], '2026-07-01')
    expect(s.categoria).toBe('Bezerra')
    const t = situacao(vaca, [ev({ tipo: 'cobertura', data: '2026-01-01', cobertura: 'IA' }), ev({ tipo: 'toque', data: '2026-02-01', prenhe: false })], '2026-03-01')
    expect(t.categoria).toBe('Novilha vazia')
  })
})

describe('ocorrência depois da cobertura', () => {
  it('exame com ovário liso depois da IA deixa a vaca vazia; retoque não', () => {
    const cob = ev({ tipo: 'cobertura', data: '2026-01-01', cobertura: 'IA' })
    expect(situacao(vaca, [cob, ev({ tipo: 'ocorrencia', data: '2026-02-01', ocorrencia: 'Ov. Liso' })], '2026-03-01').reprodutiva).toBe('vazia')
    expect(situacao(vaca, [cob, ev({ tipo: 'ocorrencia', data: '2026-02-01', ocorrencia: 'Retoque' })], '2026-03-01').reprodutiva).toBe('inseminada')
  })
})
