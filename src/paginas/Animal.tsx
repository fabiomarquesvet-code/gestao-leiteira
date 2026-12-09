import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { banco } from '../db/banco'
import { situacao } from '../dominio/situacao'
import type { Evento, TipoCobertura } from '../dominio/tipos'
import { dataBr, hoje } from './fazendaAtual'

function descrever(e: Evento): string {
  switch (e.tipo) {
    case 'cobertura': return `Cobertura ${e.cobertura}${e.touro ? ` · ${e.touro}` : ''}`
    case 'toque': return e.prenhe ? `Toque positivo${e.partoPrevisto ? ` · parto previsto ${dataBr(e.partoPrevisto)}` : ''}` : 'Toque negativo'
    case 'parto': return `Parto${e.crias.length ? ` · ${e.crias.map((c) => (c.sexo === 'F' ? 'fêmea' : 'macho')).join(' e ')}` : ''}${e.retencaoPlacenta ? ' · retenção de placenta' : ''}`
    case 'aborto': return 'Aborto'
    case 'secagem': return 'Secagem'
    case 'ocorrencia': return `Ocorrência: ${e.ocorrencia}`
  }
}

export default function Animal() {
  const { id = '' } = useParams()
  const animal = useLiveQuery(() => banco.animais.get(id), [id])
  const eventos = useLiveQuery(() => banco.eventos.where('animalId').equals(id).toArray(), [id]) ?? []
  if (!animal) return <p>Carregando…</p>
  const s = situacao(animal, eventos, hoje())
  const linha = [...eventos].filter((e) => !e.excluido).sort((a, b) => (a.data < b.data ? 1 : -1))

  return (
    <section>
      <h1>{animal.brinco} {animal.nome && <span className="muted">· {animal.nome}</span>}</h1>
      <p>
        {s.categoria} · nascida em {dataBr(animal.nascimento)} · {animal.grauSangue}
        {s.del !== undefined && <> · {s.del} dias em lactação</>}
        {s.partoPrevisto && <> · parto previsto {dataBr(s.partoPrevisto)}</>}
      </p>
      <NovoEvento animalId={animal.id} fazendaId={animal.fazendaId} />
      <h2>Linha do tempo</h2>
      <ul className="tempo">
        {linha.map((e) => (
          <li key={e.id}><span className="muted">{dataBr(e.data)}</span> {descrever(e)}</li>
        ))}
      </ul>
    </section>
  )
}

/** Lançamento rápido de um evento reprodutivo, gravado no banco local. */
function NovoEvento({ animalId, fazendaId }: { animalId: string; fazendaId: string }) {
  const [tipo, setTipo] = useState<Evento['tipo']>('cobertura')
  const [data, setData] = useState(hoje())
  const [extra, setExtra] = useState('')
  const [cob, setCob] = useState<TipoCobertura>('IA')
  const [prenhe, setPrenhe] = useState(true)

  async function salvar() {
    const base = { id: crypto.randomUUID(), fazendaId, animalId, data, alteradoEm: new Date().toISOString() }
    const e: Evento =
      tipo === 'cobertura' ? { ...base, tipo, cobertura: cob, touro: extra || undefined }
      : tipo === 'toque' ? { ...base, tipo, prenhe }
      : tipo === 'parto' ? { ...base, tipo, crias: extra === 'F' || extra === 'M' ? [{ sexo: extra }] : [] }
      : tipo === 'ocorrencia' ? { ...base, tipo, ocorrencia: extra || 'Ocorrência' }
      : { ...base, tipo }
    await banco.eventos.add(e)
    setExtra('')
  }

  return (
    <div className="card">
      <h2>Lançar evento</h2>
      <div className="form">
        <select value={tipo} onChange={(e) => setTipo(e.target.value as Evento['tipo'])}>
          <option value="cobertura">Cobertura</option>
          <option value="toque">Toque</option>
          <option value="parto">Parto</option>
          <option value="aborto">Aborto</option>
          <option value="secagem">Secagem</option>
          <option value="ocorrencia">Ocorrência</option>
        </select>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        {tipo === 'cobertura' && (
          <>
            <select value={cob} onChange={(e) => setCob(e.target.value as TipoCobertura)}>
              <option value="IA">IA</option><option value="MC">Monta controlada</option><option value="MN">Monta natural</option><option value="TE">TE</option>
            </select>
            <input placeholder="Touro" value={extra} onChange={(e) => setExtra(e.target.value)} />
          </>
        )}
        {tipo === 'toque' && (
          <select value={prenhe ? 's' : 'n'} onChange={(e) => setPrenhe(e.target.value === 's')}>
            <option value="s">Prenhe</option><option value="n">Vazia</option>
          </select>
        )}
        {tipo === 'parto' && (
          <select value={extra} onChange={(e) => setExtra(e.target.value)}>
            <option value="">Sexo da cria</option><option value="F">Fêmea</option><option value="M">Macho</option>
          </select>
        )}
        {tipo === 'ocorrencia' && <input placeholder="Ex.: Ov. Liso, Metrite" value={extra} onChange={(e) => setExtra(e.target.value)} />}
        <button className="btn" onClick={salvar}>Salvar</button>
      </div>
    </div>
  )
}
