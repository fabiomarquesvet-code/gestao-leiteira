import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { banco } from '../db/banco'
import { importarCarga, validarCarga, type Carga } from '../importacao/carga'
import { lerIdeagri } from '../importacao/ideagri'
import { lerProdap } from '../importacao/prodap'
import { dataBr, useFazendaAtual } from './fazendaAtual'

/** Grava a carga com outro id de fazenda (o id só é conhecido depois de ler o nome no backup). */
function trocarFazenda(c: Carga, id: string): Carga {
  const f = <T extends { fazendaId: string }>(xs: T[] = []) => xs.map((x) => ({ ...x, fazendaId: id }))
  return { ...c, fazenda: { ...c.fazenda, id }, retiros: f(c.retiros), animais: f(c.animais), eventos: f(c.eventos), lactacoes: f(c.lactacoes), pesagens: f(c.pesagens), pesos: f(c.pesos), aplicacoes: f(c.aplicacoes), lotes: f(c.lotes), doencas: f(c.doencas), protocolos: f(c.protocolos), programacoes: f(c.programacoes) }
}

export default function Fazendas() {
  const fazendas = useLiveQuery(() => banco.fazendas.toArray(), [])
  const [atual, escolher] = useFazendaAtual()
  const [status, setStatus] = useState('')

  async function carregar(arq: File) {
    try {
      setStatus('Importando…')
      let carga: Carga
      if (/\.json$/i.test(arq.name)) carga = validarCarga(JSON.parse(await arq.text()))
      else if (/\.fbk$/i.test(arq.name)) {
        // o nome do arquivo do Ideagri muda a cada backup: a fazenda é identificada pelo nome gravado no backup
        carga = lerIdeagri(await arq.arrayBuffer(), arq.name, 'ideagri')
        const id = `ideagri-${carga.fazenda.nome.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase()}`
        carga = trocarFazenda(carga, id)
      } else {
        // mesma fazenda importada de novo substitui a carga anterior
        const nome = arq.name.replace(/(-\d+)?\.(gb7|gbk)$/i, '')
        carga = lerProdap(await arq.arrayBuffer(), arq.name, `prodap-${nome}`)
      }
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
        Importar backup do Prodap (.gb7) ou do Ideagri (.fbk)
        <input type="file" accept=".gb7,.gbk,.fbk,.json" hidden onChange={(e) => e.target.files?.[0] && carregar(e.target.files[0])} />
      </label>
      <p className="muted">{status}</p>
      <p className="muted small">
        O backup é lido no próprio aparelho e não é enviado para nenhum servidor. Só a parte de rebanho é importada. Importar de novo a mesma fazenda substitui os dados dela.
      </p>
    </section>
  )
}
