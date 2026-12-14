// Lançamento em lote no curral: o mesmo evento para várias vacas, digitando só o brinco.
import { useMemo, useRef, useState } from 'react'
import { banco, novoRegistro } from '../db/banco'
import { TIPOS_PESO, type Animal, type Aplicacao, type Evento, type PesagemLeite, type Peso, type TipoPeso } from '../dominio/tipos'
import { AnimalLink, SemFazenda, porBrinco, useDados } from './comum'
import { hoje } from './fazendaAtual'

type Tipo = 'ia' | 'toque' | 'secagem' | 'aplicacao' | 'lote' | 'peso' | 'leite'
const TIPOS: Record<Tipo, string> = {
  ia: 'IA / IATF', toque: 'Toque (diagnóstico)', secagem: 'Secagem', aplicacao: 'Aplicação (BST, vacina, remédio)',
  lote: 'Troca de lote', peso: 'Pesagem corporal', leite: 'Controle leiteiro',
}
/** Valor por animal: kg (peso), ordenhas "12+10+8" (leite), P/V (toque). */
const comValor: Partial<Record<Tipo, string>> = { peso: 'Peso (kg)', leite: 'Litros (ex.: 12+10)', toque: 'P = prenhe, V = vazia' }

interface Linha { animal: Animal; valor: string }

export default function Lancar() {
  const { fazenda, dados, rebanho, carregando } = useDados()
  const [tipo, setTipo] = useState<Tipo>('ia')
  const [data, setData] = useState(hoje())
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [brinco, setBrinco] = useState('')
  const [aviso, setAviso] = useState('')
  // campos comuns
  const [touro, setTouro] = useState('')
  const [inseminador, setInseminador] = useState('')
  const [iatf, setIatf] = useState<'s' | 'n'>('s')
  const [programacaoId, setProgramacaoId] = useState('')
  const [produto, setProduto] = useState('')
  const [dose, setDose] = useState('')
  const [carencia, setCarencia] = useState('')
  const [loteId, setLoteId] = useState('')
  const [tipoPeso, setTipoPeso] = useState<TipoPeso>('rotina')
  const [motivo, setMotivo] = useState('Rotina')
  const campo = useRef<HTMLInputElement>(null)

  const achar = useMemo(() => porBrinco(dados?.animais ?? []), [dados])
  if (!fazenda) return <SemFazenda />
  if (carregando || !dados) return <p>Carregando…</p>
  const lotes = dados.lotes.filter((l) => l.ativo)

  function adicionar(as: Animal[]) {
    const ja = new Set(linhas.map((l) => l.animal.id))
    setLinhas([...linhas, ...as.filter((a) => !ja.has(a.id)).map((animal) => ({ animal, valor: '' }))])
  }
  function porBrincoDigitado() {
    const partes = brinco.split(/[\s,;]+/).filter(Boolean)
    const achados: Animal[] = [], faltam: string[] = []
    for (const p of partes) { const a = achar(p); if (a) achados.push(a); else faltam.push(p) }
    adicionar(achados)
    setBrinco(faltam.join(' '))
    setAviso(faltam.length ? `Brinco não encontrado: ${faltam.join(', ')}` : '')
    campo.current?.focus()
  }
  const doLote = (id: string) => adicionar(rebanho.filter((r) => r.loteId === id).map((r) => r.animal))
  const daProgramacao = (id: string) => {
    const pg = dados.programacoes.find((p) => p.id === id)
    if (pg) adicionar(dados.animais.filter((a) => pg.animalIds.includes(a.id) && !a.baixa))
  }

  async function salvar() {
    if (!linhas.length) { setAviso('Nenhum animal na lista.'); return }
    const f = fazenda!.id
    const b = (a: Animal) => ({ ...novoRegistro(f), animalId: a.id, data })
    const erros: string[] = []
    const eventos: Evento[] = [], pesos: Peso[] = [], pesagens: PesagemLeite[] = [], aplicacoes: Aplicacao[] = []
    for (const { animal: a, valor } of linhas) {
      const v = valor.trim().replace(',', '.')
      if (tipo === 'ia') eventos.push({ ...b(a), tipo: 'cobertura', cobertura: 'IA', touro: touro || undefined, inseminador: inseminador || undefined, iatf: iatf === 's', programacaoId: iatf === 's' && programacaoId ? programacaoId : undefined })
      else if (tipo === 'toque') {
        if (!/^[pv]/i.test(v)) { erros.push(a.brinco); continue }
        eventos.push({ ...b(a), tipo: 'toque', prenhe: /^p/i.test(v) })
      } else if (tipo === 'secagem') eventos.push({ ...b(a), tipo: 'secagem', motivo })
      else if (tipo === 'lote') eventos.push({ ...b(a), tipo: 'lote', loteId })
      else if (tipo === 'peso') { const kg = Number(v); if (!kg) { erros.push(a.brinco); continue } pesos.push({ ...b(a), kg, tipo: tipoPeso }) }
      else if (tipo === 'leite') {
        const ords = v.split('+').map((x) => Number(x)).filter((x) => x > 0)
        if (!ords.length) { erros.push(a.brinco); continue }
        pesagens.push({ ...b(a), ordenhas: ords })
      } else aplicacoes.push({ ...b(a), produto: produto.trim(), dose: Number(dose.replace(',', '.')) || undefined, carenciaLeite: Number(carencia) || undefined })
    }
    if (tipo === 'aplicacao' && !produto.trim()) { setAviso('Informe o produto.'); return }
    if (tipo === 'lote' && !loteId) { setAviso('Escolha o lote.'); return }
    if (erros.length) { setAviso(`Falta o valor de: ${erros.join(', ')}. Nada foi salvo.`); return }
    await banco.transaction('rw', [banco.eventos, banco.pesos, banco.pesagens, banco.aplicacoes], async () => {
      await banco.eventos.bulkAdd(eventos); await banco.pesos.bulkAdd(pesos); await banco.pesagens.bulkAdd(pesagens); await banco.aplicacoes.bulkAdd(aplicacoes)
    })
    setAviso(`${linhas.length} lançamentos de ${TIPOS[tipo].toLowerCase()} salvos.`)
    setLinhas([])
  }

  return (
    <section>
      <h1>Lançar em lote</h1>
      <div className="card">
        <div className="form">
          <select value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); setAviso('') }}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          {tipo === 'ia' && <>
            <select value={iatf} onChange={(e) => setIatf(e.target.value as 's' | 'n')}><option value="s">IATF</option><option value="n">Cio observado</option></select>
            {iatf === 's' && dados.programacoes.length > 0 && <select value={programacaoId} onChange={(e) => setProgramacaoId(e.target.value)}>
              <option value="">Programação de IATF</option>{[...dados.programacoes].sort((a, b) => b.inicio.localeCompare(a.inicio)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>}
            <input placeholder="Touro" value={touro} onChange={(e) => setTouro(e.target.value)} />
            <input placeholder="Inseminador" value={inseminador} onChange={(e) => setInseminador(e.target.value)} />
          </>}
          {tipo === 'secagem' && <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>{['Rotina', 'Baixa produção', 'Mastite', 'Problemas de casco', 'Animal doente', 'Outros'].map((m) => <option key={m}>{m}</option>)}</select>}
          {tipo === 'aplicacao' && <>
            <input placeholder="Produto" list="produtos-lote" value={produto} onChange={(e) => setProduto(e.target.value)} />
            <datalist id="produtos-lote">{['Lactotropin', 'Posilac', 'Vacina brucelose B19', 'Vacina aftosa', 'Vacina reprodutiva'].map((p) => <option key={p} value={p} />)}</datalist>
            <input placeholder="Dose" inputMode="decimal" value={dose} onChange={(e) => setDose(e.target.value)} style={{ width: 90 }} />
            <input placeholder="Carência leite (dias)" inputMode="numeric" value={carencia} onChange={(e) => setCarencia(e.target.value)} style={{ width: 170 }} />
          </>}
          {tipo === 'lote' && <select value={loteId} onChange={(e) => setLoteId(e.target.value)}><option value="">Para o lote…</option>{lotes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>}
          {tipo === 'peso' && <select value={tipoPeso} onChange={(e) => setTipoPeso(e.target.value as TipoPeso)}>{Object.entries(TIPOS_PESO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        </div>
      </div>

      <div className="card">
        <h2>Animais <span className="muted">({linhas.length})</span></h2>
        <div className="form">
          <input ref={campo} placeholder="Brinco (Enter adiciona; pode colar vários)" value={brinco} onChange={(e) => setBrinco(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && porBrincoDigitado()} inputMode="text" autoFocus />
          <button onClick={porBrincoDigitado}>Adicionar</button>
          {lotes.length > 0 && <select value="" onChange={(e) => e.target.value && doLote(e.target.value)}><option value="">Adicionar lote inteiro…</option>{lotes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>}
          {(tipo === 'ia' || tipo === 'toque') && dados.programacoes.length > 0 && <select value="" onChange={(e) => e.target.value && daProgramacao(e.target.value)}><option value="">Adicionar vacas da IATF…</option>{[...dados.programacoes].sort((a, b) => b.inicio.localeCompare(a.inicio)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>}
        </div>
        {linhas.length > 0 && <div className="tw" style={{ marginTop: 8 }}><table>
          <thead><tr><th>Animal</th>{comValor[tipo] && <th>{comValor[tipo]}</th>}<th /></tr></thead>
          <tbody>{linhas.map((l, i) => (
            <tr key={l.animal.id}>
              <td><AnimalLink a={l.animal} /></td>
              {comValor[tipo] && <td><input value={l.valor} inputMode={tipo === 'toque' ? 'text' : 'decimal'} onChange={(e) => setLinhas(linhas.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} style={{ width: 130, minHeight: 34 }} /></td>}
              <td className="r"><button onClick={() => setLinhas(linhas.filter((_, j) => j !== i))} style={{ minHeight: 30, padding: '2px 8px' }}>Tirar</button></td>
            </tr>
          ))}</tbody>
        </table></div>}
        <div className="form" style={{ marginTop: 8 }}>
          <button className="btn" onClick={salvar}>Salvar {linhas.length || ''} lançamentos</button>
          {linhas.length > 0 && <button onClick={() => setLinhas([])}>Limpar lista</button>}
          <span className="muted small">{aviso}</span>
        </div>
      </div>
    </section>
  )
}
