// Peças usadas por várias telas.
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { dadosFazenda, type DadosFazenda } from '../db/banco'
import { rebanhoAtivo } from '../dominio/manejo'
import { parametros, type Animal, type Fazenda } from '../dominio/tipos'
import { hoje, useFazendaAtual } from './fazendaAtual'

/** Fazenda atual, todos os dados dela e o rebanho ativo já com situação e lote. */
export function useDados(): { fazenda?: Fazenda; dados?: DadosFazenda; rebanho: ReturnType<typeof rebanhoAtivo>; ref: string; carregando: boolean } {
  const [fazenda] = useFazendaAtual()
  const dados = useLiveQuery(() => (fazenda ? dadosFazenda(fazenda.id) : undefined), [fazenda?.id])
  const ref = hoje()
  const rebanho = useMemo(() => (dados ? rebanhoAtivo({ animais: dados.animais, eventos: dados.eventos, ref }) : []), [dados, ref])
  return { fazenda, dados, rebanho, ref, carregando: !!fazenda && !dados }
}

export const useParametros = () => parametros(useFazendaAtual()[0])

export const num = (v: number | null | undefined, casas = 0, suf = '') =>
  v === null || v === undefined || !isFinite(v) ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: casas }) + suf

export function AnimalLink({ a }: { a: Animal }) {
  return <><Link to={`/animal/${a.id}`}>{a.brinco}</Link>{a.nome ? <span className="muted"> {a.nome}</span> : null}</>
}

/** Acha um animal ativo pelo brinco (ignora zeros à esquerda e maiúsculas). */
export function porBrinco(animais: Animal[]) {
  const norm = (b: string) => b.trim().toUpperCase().replace(/^0+(?=.)/, '')
  const m = new Map<string, Animal>()
  for (const a of animais) if (!a.baixa && !a.excluido && !a.semen) m.set(norm(a.brinco), a)
  return (b: string) => m.get(norm(b))
}

export function SemFazenda() {
  return <p>Escolha ou importe uma fazenda primeiro.</p>
}
