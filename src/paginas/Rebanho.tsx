import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { banco } from '../db/banco'
import { situacao } from '../dominio/situacao'
import type { Evento } from '../dominio/tipos'
import { dataBr, hoje, useFazendaAtual } from './fazendaAtual'

export default function Rebanho() {
  const [fazenda] = useFazendaAtual()
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState('')
  const dados = useLiveQuery(async () => {
    if (!fazenda) return null
    const [animais, eventos] = await Promise.all([
      banco.animais.where('fazendaId').equals(fazenda.id).toArray(),
      banco.eventos.where('fazendaId').equals(fazenda.id).toArray(),
    ])
    return { animais, eventos }
  }, [fazenda?.id])

  const linhas = useMemo(() => {
    if (!dados) return []
    const porAnimal = new Map<string, Evento[]>()
    for (const e of dados.eventos) porAnimal.set(e.animalId, [...(porAnimal.get(e.animalId) ?? []), e])
    const ref = hoje()
    return dados.animais
      .filter((a) => !a.baixa && !a.excluido)
      .map((a) => ({ a, s: situacao(a, porAnimal.get(a.id) ?? [], ref) }))
      .sort((x, y) => x.a.brinco.localeCompare(y.a.brinco, 'pt-BR', { numeric: true }))
  }, [dados])

  const contagem = useMemo(() => {
    const c: Record<string, number> = {}
    for (const l of linhas) c[l.s.categoria] = (c[l.s.categoria] ?? 0) + 1
    return Object.entries(c).sort((a, b) => b[1] - a[1])
  }, [linhas])

  if (!fazenda) return <p>Escolha ou importe uma fazenda primeiro.</p>
  const t = busca.trim().toLowerCase()
  const vis = linhas.filter((l) => (!cat || l.s.categoria === cat) && (!t || `${l.a.brinco} ${l.a.nome ?? ''}`.toLowerCase().includes(t)))

  return (
    <section>
      <h1>Rebanho</h1>
      <div className="chips">
        <button className={!cat ? 'ativo' : ''} onClick={() => setCat('')}>Todos ({linhas.length})</button>
        {contagem.map(([c, n]) => (
          <button key={c} className={cat === c ? 'ativo' : ''} onClick={() => setCat(c)}>{c} ({n})</button>
        ))}
      </div>
      <input type="search" placeholder="Buscar brinco ou nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="tw">
        <table>
          <thead><tr><th>Brinco</th><th>Nome</th><th>Categoria</th><th>Último parto</th><th className="r">DEL</th><th>Parto previsto</th></tr></thead>
          <tbody>
            {vis.slice(0, 300).map(({ a, s }) => (
              <tr key={a.id}>
                <td><Link to={`/animal/${a.id}`}>{a.brinco}</Link></td>
                <td>{a.nome}</td>
                <td>{s.categoria}</td>
                <td>{dataBr(s.ultimoParto)}</td>
                <td className="r">{s.del ?? ''}</td>
                <td>{dataBr(s.partoPrevisto)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
