import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { banco } from '../db/banco'
import type { Fazenda } from '../dominio/tipos'

const CHAVE = 'fazendaAtual'
const ouvintes = new Set<() => void>()

export function escolherFazenda(id: string) {
  localStorage.setItem(CHAVE, id)
  ouvintes.forEach((f) => f())
}

function assinar(f: () => void) {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

/** Fazenda escolhida neste aparelho. */
export function useFazendaAtual(): [Fazenda | undefined, (id: string) => void] {
  const id = useSyncExternalStore(assinar, () => localStorage.getItem(CHAVE))
  const fazenda = useLiveQuery(() => (id ? banco.fazendas.get(id) : undefined), [id])
  return [fazenda, escolherFazenda]
}

export const hoje = () => new Date().toISOString().slice(0, 10)

export const dataBr = (d?: string) => (d ? d.split('-').reverse().join('/') : '')
