import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { banco, novoRegistro } from '../db/banco'
import { curvaPeso, loteAtual } from '../dominio/manejo'
import { DIAS_GESTACAO, situacao, somaDias } from '../dominio/situacao'
import {
  DOENCAS_COMUNS, FACILIDADE_PARTO, MOTIVOS_BAIXA, TIPOS_PESO, ehBst,
  type Animal as TAnimal, type ClasseBaixa, type Cria, type Doenca, type Evento, type FacilidadeParto, type Lote, type Sexo, type TipoCobertura, type TipoPeso,
} from '../dominio/tipos'
import { num } from './comum'
import { dataBr, hoje } from './fazendaAtual'

function descrever(e: Evento, lotes?: Map<string, string>): string {
  switch (e.tipo) {
    case 'cobertura': return `${e.cobertura === 'IA' ? (e.iatf ? 'IATF' : e.iatf === false ? 'IA no cio' : 'IA') : `Cobertura ${e.cobertura}`}${e.touro ? ` · ${e.touro}` : ''}${e.inseminador ? ` · ${e.inseminador}` : ''}`
    case 'toque': return e.prenhe ? `Toque positivo${e.partoPrevisto ? ` · parto previsto ${dataBr(e.partoPrevisto)}` : ''}` : 'Toque negativo'
    case 'parto': return [
      'Parto',
      e.crias.map((c) => `${c.sexo === 'F' ? 'fêmea' : 'macho'}${c.natimorto ? ' natimorto' : ''}`).join(' e '),
      e.facilidade && e.facilidade !== 'normal' ? FACILIDADE_PARTO[e.facilidade].toLowerCase() : '',
      e.retencaoPlacenta ? 'retenção de placenta' : '',
      e.colostro?.brix ? `colostro ${e.colostro.brix}% Brix` : '',
    ].filter(Boolean).join(' · ')
    case 'aborto': return `Aborto${e.iniciaLactacao ? ' · iniciou lactação' : ''}`
    case 'inducao': return 'Início de lactação sem parto (indução)'
    case 'secagem': return `Secagem${e.motivo ? ` · ${e.motivo}` : ''}`
    case 'ocorrencia': return `Ocorrência: ${e.ocorrencia}`
    case 'lote': return `Entrou no ${lotes?.get(e.loteId) ?? 'lote'}`
  }
}

export default function Animal() {
  const { id = '' } = useParams()
  const d = useLiveQuery(async () => {
    const animal = await banco.animais.get(id)
    if (!animal) return null
    const [eventos, pesos, aplicacoes, doencas, lotes, crias] = await Promise.all([
      banco.eventos.where('animalId').equals(id).toArray(), banco.pesos.where('animalId').equals(id).toArray(),
      banco.aplicacoes.where('animalId').equals(id).toArray(), banco.doencas.where('animalId').equals(id).toArray(),
      banco.lotes.where('fazendaId').equals(animal.fazendaId).toArray(), banco.animais.where('maeId').equals(id).toArray(),
    ])
    const vivo = <T extends { excluido?: boolean }>(xs: T[]) => xs.filter((x) => !x.excluido)
    return { animal, eventos: vivo(eventos), pesos: vivo(pesos), aplicacoes: vivo(aplicacoes), doencas: vivo(doencas), lotes: vivo(lotes), crias }
  }, [id])
  if (d === null) return <p>Animal não encontrado.</p>
  if (!d) return <p>Carregando…</p>
  const { animal, eventos, lotes } = d
  const ref = hoje()
  const s = situacao(animal, eventos, ref)
  const nomeLote = new Map(lotes.map((l) => [l.id, l.nome]))
  const lote = loteAtual(eventos, ref)
  const curva = curvaPeso(d.pesos)

  type ItemLinha = { data: string; texto: string; chave: string }
  const linha: ItemLinha[] = [
    ...eventos.map((e) => ({ data: e.data, texto: descrever(e, nomeLote) + (e.obs ? ` · ${e.obs}` : ''), chave: e.id })),
    ...d.aplicacoes.map((a) => ({ data: a.data, texto: `Aplicação: ${a.produto}${a.dose ? ` · ${a.dose}` : ''}${a.carenciaLeite ? ` · carência do leite até ${dataBr(somaDias(a.data, a.carenciaLeite))}` : ''}`, chave: a.id })),
    ...d.doencas.map((x) => ({ data: x.inicio, texto: `Doença: ${x.doenca}${x.quartos?.length ? ` (${x.quartos.join(', ')})` : ''}${x.desfecho ? ` · ${x.desfecho}` : ''}`, chave: x.id })),
  ].sort((a, b) => (a.data < b.data ? 1 : -1))

  return (
    <section>
      <h1>{animal.brinco} {animal.nome && <span className="muted">· {animal.nome}</span>}</h1>
      <p>
        {s.categoria} · nascida em {dataBr(animal.nascimento)}{animal.grauSangue ? ` · ${animal.grauSangue}` : ''}
        {lote && <> · {nomeLote.get(lote)}</>}
        {s.del !== undefined && <> · {s.del} dias em lactação</>}
        {s.partoPrevisto && <> · parto previsto {dataBr(s.partoPrevisto)}</>}
        {animal.baixa && <> · baixa em {dataBr(animal.baixa.data)} ({animal.baixa.motivo ?? animal.baixa.tipo})</>}
      </p>
      {!animal.baixa && <>
        <NovoEvento animal={animal} lotes={lotes} />
        <NovoPeso animal={animal} />
        <Sanidade animal={animal} doencas={d.doencas} />
      </>}

      {curva.length > 0 && (
        <div className="card">
          <h2>Pesos</h2>
          <div className="tw"><table>
            <thead><tr><th>Data</th><th>Tipo</th><th className="r">Idade (meses)</th><th className="r">Peso (kg)</th><th className="r">GMD (kg/dia)</th></tr></thead>
            <tbody>{[...curva].reverse().map((p) => (
              <tr key={p.id}><td>{dataBr(p.data)}</td><td>{p.tipo ? TIPOS_PESO[p.tipo] : ''}</td><td className="r">{animal.nascimento ? num((Date.parse(p.data) - Date.parse(animal.nascimento)) / 864e5 / 30.44, 1) : ''}</td><td className="r">{num(p.kg, 1)}</td><td className="r">{num(p.gmd, 3)}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}

      <h2>Linha do tempo</h2>
      <ul className="tempo">
        {linha.map((e) => <li key={e.chave}><span className="muted">{dataBr(e.data)}</span> {e.texto}</li>)}
      </ul>
      {!animal.baixa && <Baixa animal={animal} />}
    </section>
  )
}

const base = (a: TAnimal, data: string) => ({ ...novoRegistro(a.fazendaId), animalId: a.id, data })

/** Lançamento de um evento: reprodução, parto completo, secagem, troca de lote. */
function NovoEvento({ animal, lotes }: { animal: TAnimal; lotes: Lote[] }) {
  const [tipo, setTipo] = useState<Evento['tipo']>('cobertura')
  const [data, setData] = useState(hoje())
  const [texto, setTexto] = useState('')
  const [inseminador, setInseminador] = useState('')
  const [cob, setCob] = useState<TipoCobertura>('IA')
  const [iatf, setIatf] = useState<'' | 's' | 'n'>('')
  const [prenhe, setPrenhe] = useState(true)
  const [loteId, setLoteId] = useState('')
  const [facilidade, setFacilidade] = useState<FacilidadeParto>('normal')
  const [crias, setCrias] = useState<(Cria & { brinco?: string })[]>([{ sexo: 'F' }])
  const [retencao, setRetencao] = useState(false)
  const [brix, setBrix] = useState('')
  const [iniciaLact, setIniciaLact] = useState(false)
  const [aviso, setAviso] = useState('')

  async function salvar() {
    const b = base(animal, data)
    let e: Evento
    if (tipo === 'cobertura') e = { ...b, tipo, cobertura: cob, touro: texto || undefined, inseminador: inseminador || undefined, iatf: cob === 'IA' && iatf ? iatf === 's' : undefined }
    else if (tipo === 'toque') e = { ...b, tipo, prenhe, partoPrevisto: prenhe && texto ? texto : undefined }
    else if (tipo === 'parto') {
      const cs: Cria[] = []
      for (const c of crias) {
        let animalId: string | undefined
        if (c.brinco?.trim() && !c.natimorto) {
          // cadastra a cria já ligada à mãe
          const cria: TAnimal = { ...novoRegistro(animal.fazendaId), brinco: c.brinco.trim(), sexo: c.sexo, nascimento: data, maeId: animal.id, retiroId: animal.retiroId, entrada: { data, tipo: 'nascimento' } }
          await banco.animais.add(cria)
          animalId = cria.id
          if (c.peso) await banco.pesos.add({ ...novoRegistro(animal.fazendaId), animalId, data, kg: c.peso, tipo: 'nascimento' })
        }
        cs.push({ sexo: c.sexo, natimorto: c.natimorto || undefined, animalId, peso: c.peso })
      }
      e = { ...b, tipo, crias: cs, facilidade, retencaoPlacenta: retencao || undefined, colostro: brix ? { brix: Number(brix) } : undefined }
    } else if (tipo === 'aborto') e = { ...b, tipo, iniciaLactacao: iniciaLact || undefined }
    else if (tipo === 'secagem') e = { ...b, tipo, motivo: texto || undefined }
    else if (tipo === 'ocorrencia') e = { ...b, tipo, ocorrencia: texto || 'Ocorrência' }
    else if (tipo === 'lote') { if (!loteId) { setAviso('Escolha o lote.'); return } e = { ...b, tipo, loteId } }
    else e = { ...b, tipo: 'inducao' }
    await banco.eventos.add(e)
    setTexto(''); setCrias([{ sexo: 'F' }]); setBrix(''); setRetencao(false); setAviso('Salvo.')
  }

  const cria = (i: number, p: Partial<Cria & { brinco?: string }>) => setCrias(crias.map((c, j) => (j === i ? { ...c, ...p } : c)))
  return (
    <div className="card">
      <h2>Lançar evento</h2>
      <div className="form">
        <select value={tipo} onChange={(e) => { setTipo(e.target.value as Evento['tipo']); setTexto(''); setAviso('') }}>
          <option value="cobertura">Cobertura / IA</option><option value="toque">Toque</option><option value="parto">Parto</option>
          <option value="aborto">Aborto</option><option value="secagem">Secagem</option><option value="lote">Troca de lote</option>
          <option value="inducao">Indução de lactação</option><option value="ocorrencia">Ocorrência</option>
        </select>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        {tipo === 'cobertura' && <>
          <select value={cob} onChange={(e) => setCob(e.target.value as TipoCobertura)}>
            <option value="IA">IA</option><option value="MC">Monta controlada</option><option value="MN">Monta natural</option><option value="TE">TE</option>
          </select>
          {cob === 'IA' && <select value={iatf} onChange={(e) => setIatf(e.target.value as '' | 's' | 'n')} aria-label="IATF ou cio">
            <option value="">IATF ou cio?</option><option value="s">IATF (protocolo)</option><option value="n">Cio observado</option>
          </select>}
          <input placeholder="Touro" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <input placeholder="Inseminador" value={inseminador} onChange={(e) => setInseminador(e.target.value)} />
        </>}
        {tipo === 'toque' && <>
          <select value={prenhe ? 's' : 'n'} onChange={(e) => setPrenhe(e.target.value === 's')}><option value="s">Prenhe</option><option value="n">Vazia</option></select>
          {prenhe && <label className="muted small">Parto previsto <input type="date" value={texto} onChange={(e) => setTexto(e.target.value)} /></label>}
          {prenhe && <span className="muted small">vazio = última cobertura + {DIAS_GESTACAO} dias</span>}
        </>}
        {tipo === 'parto' && <>
          <select value={facilidade} onChange={(e) => setFacilidade(e.target.value as FacilidadeParto)} aria-label="Facilidade de parto">
            {Object.entries(FACILIDADE_PARTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <label className="small"><input type="checkbox" checked={retencao} onChange={(e) => setRetencao(e.target.checked)} />Retenção de placenta</label>
          <input placeholder="Colostro (% Brix)" inputMode="decimal" value={brix} onChange={(e) => setBrix(e.target.value)} style={{ width: 150 }} />
        </>}
        {tipo === 'aborto' && <label className="small"><input type="checkbox" checked={iniciaLact} onChange={(e) => setIniciaLact(e.target.checked)} />Iniciou lactação</label>}
        {tipo === 'secagem' && <select value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Motivo da secagem">
          <option value="">Motivo da secagem</option>{['Rotina', 'Baixa produção', 'Mastite', 'Problemas de casco', 'Animal doente', 'Outros'].map((m) => <option key={m}>{m}</option>)}
        </select>}
        {tipo === 'lote' && <select value={loteId} onChange={(e) => setLoteId(e.target.value)}>
          <option value="">Escolha o lote</option>{lotes.filter((l) => l.ativo).map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </select>}
        {tipo === 'ocorrencia' && <input placeholder="Ex.: Ov. Liso, Metrite" value={texto} onChange={(e) => setTexto(e.target.value)} />}
        <button className="btn" onClick={salvar}>Salvar</button>
        <span className="muted small">{aviso}</span>
      </div>
      {tipo === 'parto' && crias.map((c, i) => (
        <div className="form" key={i} style={{ marginTop: 8 }}>
          <span className="small">Cria {i + 1}</span>
          <select value={c.sexo} onChange={(e) => cria(i, { sexo: e.target.value as Sexo })}><option value="F">Fêmea</option><option value="M">Macho</option></select>
          <label className="small"><input type="checkbox" checked={!!c.natimorto} onChange={(e) => cria(i, { natimorto: e.target.checked })} />Natimorto</label>
          {!c.natimorto && <input placeholder="Brinco da cria (cadastra)" value={c.brinco ?? ''} onChange={(e) => cria(i, { brinco: e.target.value })} />}
          {!c.natimorto && <input placeholder="Peso ao nascer (kg)" inputMode="decimal" value={c.peso ?? ''} onChange={(e) => cria(i, { peso: Number(e.target.value) || undefined })} style={{ width: 160 }} />}
          {i === 0 && crias.length === 1 && <button onClick={() => setCrias([...crias, { sexo: 'F' }])}>Gêmeos</button>}
        </div>
      ))}
    </div>
  )
}

function NovoPeso({ animal }: { animal: TAnimal }) {
  const [data, setData] = useState(hoje())
  const [kg, setKg] = useState('')
  const [tipo, setTipo] = useState<TipoPeso>('rotina')
  const [aviso, setAviso] = useState('')
  async function salvar() {
    const v = Number(kg.replace(',', '.'))
    if (!v) { setAviso('Informe o peso.'); return }
    await banco.pesos.add({ ...base(animal, data), kg: v, tipo })
    if (tipo === 'desmama' && !animal.desmama) await banco.animais.update(animal.id, { desmama: data, alteradoEm: new Date().toISOString() })
    setKg(''); setAviso('Salvo.')
  }
  return (
    <div className="card">
      <h2>Pesagem</h2>
      <div className="form">
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoPeso)}>{Object.entries(TIPOS_PESO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input placeholder="Peso (kg)" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} style={{ width: 120 }} />
        <button className="btn" onClick={salvar}>Salvar</button>
        <span className="muted small">{aviso}</span>
      </div>
    </div>
  )
}

/** Doença (com desfecho) e aplicação de medicamento, vacina ou BST com carência. */
function Sanidade({ animal, doencas }: { animal: TAnimal; doencas: Doenca[] }) {
  const [modo, setModo] = useState<'aplicacao' | 'doenca'>('aplicacao')
  const [data, setData] = useState(hoje())
  const [produto, setProduto] = useState('')
  const [dose, setDose] = useState('')
  const [carLeite, setCarLeite] = useState('')
  const [carCarne, setCarCarne] = useState('')
  const [doencaId, setDoencaId] = useState('')
  const [doenca, setDoenca] = useState(DOENCAS_COMUNS[0])
  const [quartos, setQuartos] = useState<string[]>([])
  const [aviso, setAviso] = useState('')
  const abertas = doencas.filter((x) => !x.fim && !x.desfecho)

  async function salvar() {
    if (modo === 'aplicacao') {
      if (!produto.trim()) { setAviso('Informe o produto.'); return }
      await banco.aplicacoes.add({ ...base(animal, data), produto: produto.trim(), dose: Number(dose.replace(',', '.')) || undefined, carenciaLeite: Number(carLeite) || undefined, carenciaCarne: Number(carCarne) || undefined, doencaId: doencaId || undefined })
      setProduto(''); setDose(''); setCarLeite(''); setCarCarne('')
    } else {
      await banco.doencas.add({ ...novoRegistro(animal.fazendaId), animalId: animal.id, inicio: data, doenca, quartos: doenca === 'Mastite clínica' && quartos.length ? quartos : undefined })
      setQuartos([])
    }
    setAviso('Salvo.')
  }
  async function encerrar(x: Doenca, desfecho: NonNullable<Doenca['desfecho']>) {
    await banco.doencas.update(x.id, { desfecho, fim: hoje(), alteradoEm: new Date().toISOString() })
  }

  return (
    <div className="card">
      <h2>Sanidade</h2>
      <div className="chips">
        <button className={modo === 'aplicacao' ? 'ativo' : ''} onClick={() => setModo('aplicacao')}>Aplicação / BST / vacina</button>
        <button className={modo === 'doenca' ? 'ativo' : ''} onClick={() => setModo('doenca')}>Doença</button>
      </div>
      <div className="form">
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        {modo === 'aplicacao' ? <>
          <input placeholder="Produto" list="produtos" value={produto} onChange={(e) => setProduto(e.target.value)} />
          <datalist id="produtos">{['Lactotropin', 'Posilac', 'Vacina brucelose B19', 'Vacina brucelose RB51', 'Vacina aftosa', 'Vacina reprodutiva'].map((p) => <option key={p} value={p} />)}</datalist>
          <input placeholder="Dose" inputMode="decimal" value={dose} onChange={(e) => setDose(e.target.value)} style={{ width: 90 }} />
          {!ehBst(produto) && <>
            <input placeholder="Carência leite (dias)" inputMode="numeric" value={carLeite} onChange={(e) => setCarLeite(e.target.value)} style={{ width: 170 }} />
            <input placeholder="Carência carne (dias)" inputMode="numeric" value={carCarne} onChange={(e) => setCarCarne(e.target.value)} style={{ width: 170 }} />
          </>}
          {abertas.length > 0 && <select value={doencaId} onChange={(e) => setDoencaId(e.target.value)} aria-label="Tratamento de"><option value="">Sem doença ligada</option>{abertas.map((x) => <option key={x.id} value={x.id}>Tratamento: {x.doenca} ({dataBr(x.inicio)})</option>)}</select>}
        </> : <>
          <select value={doenca} onChange={(e) => setDoenca(e.target.value)}>{DOENCAS_COMUNS.map((x) => <option key={x}>{x}</option>)}</select>
          {doenca === 'Mastite clínica' && ['AD', 'AE', 'PD', 'PE'].map((q) => (
            <label key={q} className="small"><input type="checkbox" checked={quartos.includes(q)} onChange={(e) => setQuartos(e.target.checked ? [...quartos, q] : quartos.filter((x) => x !== q))} />{q}</label>
          ))}
        </>}
        <button className="btn" onClick={salvar}>Salvar</button>
        <span className="muted small">{aviso}</span>
      </div>
      {abertas.length > 0 && <ul className="tempo">{abertas.map((x) => (
        <li key={x.id}>{x.doenca} desde {dataBr(x.inicio)} · encerrar:{' '}
          {(['cura', 'cronico', 'descarte', 'morte'] as const).map((k) => <button key={k} onClick={() => encerrar(x, k)} style={{ minHeight: 30, padding: '2px 8px', marginRight: 4 }}>{k === 'cronico' ? 'crônico' : k}</button>)}
        </li>
      ))}</ul>}
    </div>
  )
}

/** Baixa com tipo e motivo padronizados. */
function Baixa({ animal }: { animal: TAnimal }) {
  const [aberto, setAberto] = useState(false)
  const [data, setData] = useState(hoje())
  const [classe, setClasse] = useState<ClasseBaixa>('voluntaria')
  const [motivo, setMotivo] = useState(MOTIVOS_BAIXA.voluntaria[0])
  if (!aberto) return <p><button onClick={() => setAberto(true)}>Dar baixa (venda, descarte ou morte)</button></p>
  async function salvar() {
    await banco.animais.update(animal.id, { baixa: { data, classe, motivo, tipo: classe === 'morte' ? 'morte' : 'venda' }, alteradoEm: new Date().toISOString() })
  }
  return (
    <div className="card">
      <h2>Baixa</h2>
      <div className="form">
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        <select value={classe} onChange={(e) => { const c = e.target.value as ClasseBaixa; setClasse(c); setMotivo(MOTIVOS_BAIXA[c][0]) }}>
          <option value="voluntaria">Venda voluntária</option><option value="involuntaria">Descarte involuntário</option><option value="morte">Morte</option>
        </select>
        <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>{MOTIVOS_BAIXA[classe].map((m) => <option key={m}>{m}</option>)}</select>
        <button className="btn" onClick={salvar}>Confirmar baixa</button>
        <button onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </div>
  )
}
