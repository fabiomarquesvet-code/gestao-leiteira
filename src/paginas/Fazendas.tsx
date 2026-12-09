import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { banco } from '../db/banco'
import { importarCarga, validarCarga } from '../importacao/carga'
import { dataBr, useFazendaAtual } from './fazendaAtual'

export default function Fazendas() {
  const fazendas = useLiveQuery(() => banco.fazendas.toArray(), [])
  const [atual, escolher] = useFazendaAtual()
  const [status, setStatus] = useState('')

  async function carregar(arq: File) {
    try {
      setStatus('Importando…')
      const carga = validarCarga(JSON.parse(await arq.text()))
      await importarCarga(carga)
      escolher(carga.fazenda.id)
      setStatus(`${carga.fazenda.nome}: ${carga.animais.length} animais e ${carga.eventos.length} eventos importados.`)
    } catch (e) {
      setStatus(`Erro: ${(e as Error).message}`)
    }
  }

  return (
    <section>
      <h1>Fazendas</h1>
      <ul className="lista">
        {fazendas?.map((f) => (
          <li key={f.id}>
            <button className={f.id === atual?.id ? 'ativo' : ''} onClick={() => escolher(f.id)}>
              <b>{f.nome}</b> <span className="muted">{[f.cidade, f.uf].filter(Boolean).join('-')}</span>
              {f.cargaInicial && <span className="muted"> · backup de {dataBr(f.cargaInicial.dataBackup)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {fazendas?.length === 0 && <p className="muted">Nenhuma fazenda neste aparelho ainda.</p>}
      <label className="btn">
        Importar carga do Prodap (.json)
        <input type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && carregar(e.target.files[0])} />
      </label>
      <p className="muted">{status}</p>
      <p className="muted small">
        Por enquanto o backup .gb7 é convertido com scripts/prodap/exportar.py. A leitura direta do .gb7 no aparelho vem do artefato de indicadores na próxima etapa.
      </p>
    </section>
  )
}
