// Manejo do dia a dia: BST, IATF, carência e doenças, crescimento das bezerras, lotes e parâmetros.
import { useState } from 'react'
import { banco, novoRegistro } from '../db/banco'
import {
  PROTOCOLO_PADRAO, agendaIatf, contagemLotes, crescimento, diaIa, doencasAbertas, emCarencia, listaBst, resultadoProgramacao, type StatusBst,
} from '../dominio/manejo'
import { somaDias } from '../dominio/situacao'
import { PARAMETROS_PADRAO, parametros, type Fazenda, type Parametros, type ProtocoloIATF } from '../dominio/tipos'
import { AnimalLink, SemFazenda, num, porBrinco, useDados } from './comum'
import { dataBr } from './fazendaAtual'

const ABAS = { bst: 'BST', iatf: 'IATF', sanidade: 'Carência e doenças', crescimento: 'Crescimento', lotes: 'Lotes', parametros: 'Parâmetros' }
type Aba = keyof typeof ABAS

type Ctx = ReturnType<typeof useDados> & { dados: NonNullable<ReturnType<typeof useDados>['dados']>; fazenda: Fazenda }

export default function Manejo() {
  const c = useDados()
  const { fazenda, dados } = c
  const [aba, setAba] = useState<Aba>(() => (new URLSearchParams(location.search).get('aba') as Aba) || 'bst')
  if (!fazenda) return <SemFazenda />
  if (!dados) return <p>Carregando…</p>
  const ctx: Ctx = { ...c, fazenda, dados }
  return (
    <section>
      <h1>Manejo</h1>
      <div className="chips">{(Object.keys(ABAS) as Aba[]).map((k) => <button key={k} className={aba === k ? 'ativo' : ''} onClick={() => setAba(k)}>{ABAS[k]}</button>)}</div>
      {aba === 'bst' && <Bst ctx={ctx} />}
      {aba === 'iatf' && <Iatf ctx={ctx} />}
      {aba === 'sanidade' && <Sanidade ctx={ctx} />}
      {aba === 'crescimento' && <Crescimento ctx={ctx} />}
      {aba === 'lotes' && <Lotes ctx={ctx} />}
      {aba === 'parametros' && <ParametrosFazenda ctx={ctx} />}
    </section>
  )
}

const STATUS_BST: Record<StatusBst, string> = { atrasada: 'Atrasada', hoje: 'Aplicar hoje', iniciar: 'Começar', parar: 'Parar (perto da secagem)', 'em-dia': 'Em dia' }

function Bst({ ctx }: { ctx: Ctx }) {
  const { dados, rebanho, ref } = ctx
  const p = parametros(ctx.fazenda)
  const [todas, setTodas] = useState(false)
  const lotes = new Map(dados!.lotes.map((l) => [l.id, l.nome]))
  const linhas = listaBst(rebanho, dados!.aplicacoes, ref, p)
  const cont = (s: StatusBst) => linhas.filter((l) => l.status === s).length
  const vis = todas ? linhas : linhas.filter((l) => l.status !== 'em-dia')
  return (
    <>
      <p className="muted small">BST a cada {p.bstIntervalo} dias, a partir de {p.bstDelInicio} dias em lactação, parando {p.bstPararAntesSecagem} dias antes da secagem prevista. Produtos reconhecidos: Lactotropin, Posilac, Boostin. Ajuste em Parâmetros.</p>
      <div className="tiles">
        <div className="tile bad"><span className="lb">Atrasadas</span><span className="v">{cont('atrasada')}</span></div>
        <div className="tile warn"><span className="lb">Aplicar hoje</span><span className="v">{cont('hoje')}</span></div>
        <div className="tile"><span className="lb">Começar BST</span><span className="v">{cont('iniciar')}</span><span className="ft">acima de {p.bstDelInicio} DEL sem BST</span></div>
        <div className="tile"><span className="lb">Parar</span><span className="v">{cont('parar')}</span></div>
        <div className="tile good"><span className="lb">Em dia</span><span className="v">{cont('em-dia')}</span></div>
      </div>
      {!linhas.length && <p className="muted">Nenhuma BST lançada nos últimos 60 dias. A lista aparece assim que a fazenda lançar a primeira aplicação de BST.</p>}
      <label className="small"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />Mostrar também as vacas em dia</label>
      <div className="tw" style={{ marginTop: 8 }}><table>
        <thead><tr><th>Vaca</th><th>Lote</th><th className="r">DEL</th><th>Última BST</th><th>Próxima</th><th className="r">Doses na lactação</th><th>Situação</th></tr></thead>
        <tbody>{vis.map((l) => (
          <tr key={l.item.animal.id}>
            <td><AnimalLink a={l.item.animal} /></td><td>{l.item.loteId ? lotes.get(l.item.loteId) : ''}</td><td className="r">{l.item.s.del}</td>
            <td>{dataBr(l.ultima)}</td><td>{dataBr(l.proxima)}</td><td className="r">{l.aplicacoes}</td><td>{STATUS_BST[l.status]}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <p className="muted small">Para lançar as aplicações do dia: Lançar → Aplicação → produto da BST → Adicionar lote ou digitar os brincos.</p>
    </>
  )
}

function Iatf({ ctx }: { ctx: Ctx }) {
  const { fazenda, dados, rebanho, ref } = ctx
  const [nome, setNome] = useState('')
  const [protocoloId, setProtocoloId] = useState('')
  const [inicio, setInicio] = useState(ref)
  const [brincos, setBrincos] = useState('')
  const [aviso, setAviso] = useState('')
  const [editando, setEditando] = useState<ProtocoloIATF | null>(null)
  const d = dados!
  const protocolos = d.protocolos.filter((p) => p.ativo)
  const prot = new Map(d.protocolos.map((p) => [p.id, p]))
  const agenda = agendaIatf(d.programacoes, d.protocolos, somaDias(ref, -3), somaDias(ref, 30))
  const achar = porBrinco(d.animais)

  async function criarPadrao() {
    await banco.protocolos.add({ ...novoRegistro(fazenda!.id), ...PROTOCOLO_PADRAO, ativo: true })
  }
  async function criarProgramacao() {
    const partes = brincos.split(/[\s,;]+/).filter(Boolean)
    const ids: string[] = [], faltam: string[] = []
    for (const b of partes) { const a = achar(b); if (a) ids.push(a.id); else faltam.push(b) }
    for (const l of d.lotes) if (partes.includes(l.nome)) ids.push(...rebanho.filter((r) => r.loteId === l.id).map((r) => r.animal.id))
    const pid = protocoloId || protocolos[0]?.id
    if (!pid) { setAviso('Cadastre um protocolo primeiro.'); return }
    if (!ids.length) { setAviso('Informe os brincos das vacas.'); return }
    if (faltam.length && !d.lotes.some((l) => faltam.includes(l.nome))) { setAviso(`Brinco não encontrado: ${faltam.join(', ')}`); return }
    await banco.programacoes.add({ ...novoRegistro(fazenda!.id), nome: nome || `IATF ${dataBr(inicio)}`, protocoloId: pid, inicio, animalIds: [...new Set(ids)] })
    setBrincos(''); setNome(''); setAviso('Programação criada.')
  }

  return (
    <>
      <div className="card">
        <h2>Agenda dos próximos 30 dias</h2>
        {agenda.length ? <div className="tw"><table>
          <thead><tr><th>Data</th><th>Programação</th><th>Dia</th><th>Manejo</th><th className="r">Vacas</th></tr></thead>
          <tbody>{agenda.map((m, i) => <tr key={i} className={m.data === ref ? 'ativo' : ''}><td>{dataBr(m.data)}</td><td>{m.programacao.nome}</td><td>D{m.dia}</td><td>{m.manejo}</td><td className="r">{m.vacas}</td></tr>)}</tbody>
        </table></div> : <p className="muted">Nenhum manejo de IATF programado.</p>}
      </div>

      <div className="card">
        <h2>Nova programação</h2>
        <div className="form">
          <input placeholder="Nome (ex.: IATF 15/12)" value={nome} onChange={(e) => setNome(e.target.value)} />
          <select value={protocoloId} onChange={(e) => setProtocoloId(e.target.value)}>{protocolos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          <label className="small">D0 <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        </div>
        <textarea placeholder="Brincos das vacas (separados por espaço ou vírgula) ou nome de um lote" value={brincos} onChange={(e) => setBrincos(e.target.value)} rows={3} style={{ width: '100%', marginTop: 8 }} />
        <div className="form"><button className="btn" onClick={criarProgramacao}>Criar programação</button><span className="muted small">{aviso}</span></div>
      </div>

      <div className="card">
        <h2>Programações</h2>
        <div className="tw"><table>
          <thead><tr><th>Programação</th><th>Protocolo</th><th>D0</th><th>IA</th><th className="r">Vacas</th><th className="r">Inseminadas</th><th className="r">Diagnosticadas</th><th className="r">Prenhes</th><th className="r">Concepção</th></tr></thead>
          <tbody>{[...d.programacoes].sort((a, b) => b.inicio.localeCompare(a.inicio)).map((pg) => {
            const r = resultadoProgramacao(pg, d.eventos, prot.get(pg.protocoloId))
            return <tr key={pg.id}><td>{pg.nome}</td><td>{prot.get(pg.protocoloId)?.nome}</td><td>{dataBr(pg.inicio)}</td><td>{dataBr(r.dataIa)}</td><td className="r">{pg.animalIds.length}</td><td className="r">{r.inseminadas}</td><td className="r">{r.diagnosticadas}</td><td className="r">{r.prenhes}</td><td className="r">{num(r.diagnosticadas ? (r.prenhes / r.diagnosticadas) * 100 : null, 0, '%')}</td></tr>
          })}</tbody>
        </table></div>
      </div>

      <div className="card">
        <h2>Protocolos</h2>
        {d.protocolos.map((p) => (
          <div key={p.id} style={{ marginBottom: 8 }}>
            <b>{p.nome}</b> {!p.ativo && <span className="muted">(inativo)</span>} <span className="muted small">IA no D{diaIa(p)}</span>{' '}
            <button onClick={() => setEditando(p)} style={{ minHeight: 30, padding: '2px 8px' }}>Editar</button>
            <ul className="small">{p.passos.map((x, i) => <li key={i}>D{x.dia}: {x.manejo}</li>)}</ul>
          </div>
        ))}
        <div className="form">
          {!d.protocolos.length && <button className="btn" onClick={criarPadrao}>Criar protocolo padrão (D0, D8, D10)</button>}
          <button onClick={() => setEditando({ ...novoRegistro(fazenda!.id), nome: '', passos: [{ dia: 0, manejo: '' }], ativo: true })}>Novo protocolo</button>
        </div>
        {editando && <EditarProtocolo p={editando} fechar={() => setEditando(null)} />}
      </div>
    </>
  )
}

function EditarProtocolo({ p, fechar }: { p: ProtocoloIATF; fechar: () => void }) {
  const [nome, setNome] = useState(p.nome)
  const [texto, setTexto] = useState(p.passos.map((x) => `${x.dia}: ${x.manejo}`).join('\n'))
  const [ativo, setAtivo] = useState(p.ativo)
  async function salvar() {
    const passos = texto.split('\n').map((l) => l.match(/^\s*D?(\d+)\s*[:-]\s*(.+)$/i)).filter((m): m is RegExpMatchArray => !!m).map((m) => ({ dia: Number(m[1]), manejo: m[2].trim() })).sort((a, b) => a.dia - b.dia)
    await banco.protocolos.put({ ...p, nome: nome || 'Protocolo', passos, ativo, alteradoEm: new Date().toISOString() })
    fechar()
  }
  return (
    <div className="card">
      <div className="form"><input placeholder="Nome do protocolo" value={nome} onChange={(e) => setNome(e.target.value)} /><label className="small"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />Ativo</label></div>
      <p className="muted small">Um manejo por linha, no formato "dia: manejo". O último dia é o da IA.</p>
      <textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} style={{ width: '100%' }} />
      <div className="form"><button className="btn" onClick={salvar}>Salvar protocolo</button><button onClick={fechar}>Cancelar</button></div>
    </div>
  )
}

function Sanidade({ ctx }: { ctx: Ctx }) {
  const { dados, rebanho, ref } = ctx
  const car = emCarencia(rebanho, dados!.aplicacoes, ref)
  const abertas = doencasAbertas(dados!.doencas)
  const animal = new Map(dados!.animais.map((a) => [a.id, a]))
  const umAno = somaDias(ref, -365)
  const casos: Record<string, number> = {}
  for (const x of dados!.doencas) if (!x.excluido && x.inicio > umAno) casos[x.doenca] = (casos[x.doenca] ?? 0) + 1
  return (
    <>
      <div className="card">
        <h2>Leite e carne em carência <span className="muted">({car.length})</span></h2>
        {car.length ? <div className="tw"><table>
          <thead><tr><th>Animal</th><th>Produto</th><th>Aplicado em</th><th>Leite liberado em</th><th>Carne liberada em</th></tr></thead>
          <tbody>{car.map((l) => <tr key={l.animal.id}><td><AnimalLink a={l.animal} />{l.emLactacao ? '' : <span className="muted"> (seca)</span>}</td><td>{l.aplicacao.produto}</td><td>{dataBr(l.aplicacao.data)}</td><td><b>{dataBr(l.liberaLeite)}</b></td><td>{dataBr(l.liberaCarne)}</td></tr>)}</tbody>
        </table></div> : <p className="muted">Nenhum animal em carência hoje.</p>}
      </div>
      <div className="card">
        <h2>Doenças em tratamento <span className="muted">({abertas.length})</span></h2>
        {abertas.length ? <div className="tw"><table>
          <thead><tr><th>Animal</th><th>Doença</th><th>Desde</th><th>Obs.</th></tr></thead>
          <tbody>{abertas.sort((a, b) => b.inicio.localeCompare(a.inicio)).map((x) => { const a = animal.get(x.animalId); return a ? <tr key={x.id}><td><AnimalLink a={a} /></td><td>{x.doenca}{x.quartos ? ` (${x.quartos.join(', ')})` : ''}</td><td>{dataBr(x.inicio)}</td><td>{x.cultura ?? x.obs}</td></tr> : null })}</tbody>
        </table></div> : <p className="muted">Nenhum caso aberto.</p>}
        <p className="muted small">Casos sem desfecho lançado aparecem aqui; encerre na ficha do animal.</p>
      </div>
      <div className="card">
        <h2>Casos nos últimos 12 meses</h2>
        <div className="tw"><table><thead><tr><th>Doença</th><th className="r">Casos</th></tr></thead>
          <tbody>{Object.entries(casos).sort((a, b) => b[1] - a[1]).map(([k, n]) => <tr key={k}><td>{k}</td><td className="r">{n}</td></tr>)}</tbody></table></div>
      </div>
    </>
  )
}

function Crescimento({ ctx }: { ctx: Ctx }) {
  const { dados, rebanho, ref } = ctx
  const p = parametros(ctx.fazenda)
  const [filtro, setFiltro] = useState<'todas' | 'abaixo' | 'sem'>('todas')
  const linhas = crescimento(rebanho, dados!.pesos, ref, p.metaGmd)
  const abaixo = linhas.filter((l) => (l.pctMeta ?? 100) < 90)
  const sem = linhas.filter((l) => !l.ultimo || l.ultimo.data < somaDias(ref, -60))
  const vis = filtro === 'abaixo' ? abaixo : filtro === 'sem' ? sem : linhas
  const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
  // GMD médio por faixa de idade (pesagens dos últimos 12 meses)
  const faixas = [[0, 3], [3, 6], [6, 12], [12, 18], [18, 24], [24, 36]]
  return (
    <>
      <p className="muted small">Meta de ganho: {num(p.metaGmd, 2)} kg/dia desde o nascimento (peso ao nascer lançado ou 35 kg). Abaixo de 90% da meta fica em destaque.</p>
      <div className="tiles">
        <div className="tile"><span className="lb">Bezerras e novilhas</span><span className="v">{linhas.length}</span></div>
        <div className={`tile ${abaixo.length ? 'warn' : 'good'}`}><span className="lb">Abaixo da meta</span><span className="v">{abaixo.length}</span></div>
        <div className="tile"><span className="lb">Sem pesagem há 60 dias</span><span className="v">{sem.length}</span></div>
        <div className="tile"><span className="lb">GMD médio desde o nascimento</span><span className="v">{num(media(linhas.flatMap((l) => (l.gmdVida ? [l.gmdVida] : []))), 2)}</span><span className="ft">kg/dia</span></div>
      </div>
      <div className="card">
        <h2>GMD por idade</h2>
        <div className="tw"><table><thead><tr><th>Idade (meses)</th><th className="r">Animais</th><th className="r">Peso médio (kg)</th><th className="r">GMD médio desde o nascimento</th></tr></thead>
          <tbody>{faixas.map(([a, b]) => { const ls = linhas.filter((l) => l.ultimo && (l.idadeMeses ?? -1) >= a && (l.idadeMeses ?? 99) < b); return <tr key={a}><td>{a} a {b}</td><td className="r">{ls.length}</td><td className="r">{num(media(ls.map((l) => l.ultimo!.kg)), 0)}</td><td className="r">{num(media(ls.flatMap((l) => (l.gmdVida ? [l.gmdVida] : []))), 2)}</td></tr> })}</tbody></table></div>
      </div>
      <div className="chips">
        <button className={filtro === 'todas' ? 'ativo' : ''} onClick={() => setFiltro('todas')}>Todas</button>
        <button className={filtro === 'abaixo' ? 'ativo' : ''} onClick={() => setFiltro('abaixo')}>Abaixo da meta</button>
        <button className={filtro === 'sem' ? 'ativo' : ''} onClick={() => setFiltro('sem')}>Sem pesagem recente</button>
      </div>
      <div className="tw"><table>
        <thead><tr><th>Animal</th><th>Categoria</th><th className="r">Idade (meses)</th><th>Desmama</th><th>Última pesagem</th><th className="r">Peso (kg)</th><th className="r">GMD recente</th><th className="r">GMD desde o nascimento</th><th className="r">% da meta</th></tr></thead>
        <tbody>{vis.map((l) => (
          <tr key={l.item.animal.id}>
            <td><AnimalLink a={l.item.animal} /></td><td>{l.item.s.categoria}</td><td className="r">{num(l.idadeMeses, 1)}</td><td>{l.item.animal.desmama ? dataBr(l.item.animal.desmama) : l.desmamada ? 'sim' : ''}</td>
            <td>{dataBr(l.ultimo?.data)}</td><td className="r">{num(l.ultimo?.kg, 0)}</td><td className="r">{num(l.gmdRecente, 2)}</td><td className="r">{num(l.gmdVida, 2)}</td>
            <td className="r" style={{ color: (l.pctMeta ?? 100) < 90 ? '#b0382d' : undefined }}>{num(l.pctMeta, 0, '%')}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  )
}

function Lotes({ ctx }: { ctx: Ctx }) {
  const { fazenda, dados, rebanho } = ctx
  const [nome, setNome] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const grupos = contagemLotes(rebanho, dados!.lotes)
  async function criar() {
    if (!nome.trim()) return
    await banco.lotes.add({ ...novoRegistro(fazenda!.id), nome: nome.trim(), ativo: true })
    setNome('')
  }
  return (
    <>
      <div className="form"><input placeholder="Nome do novo lote" value={nome} onChange={(e) => setNome(e.target.value)} /><button className="btn" onClick={criar}>Criar lote</button></div>
      <p className="muted small">Para mudar vacas de lote: Lançar → Troca de lote, ou na ficha do animal.</p>
      {grupos.map(({ lote, animais }) => {
        const k = lote?.id ?? ''
        const lact = animais.filter((r) => r.s.emLactacao)
        const del = lact.length ? lact.reduce((s, r) => s + (r.s.del ?? 0), 0) / lact.length : null
        if (!lote && !animais.length) return null
        return (
          <div className="card" key={k}>
            <h2>{lote?.nome ?? 'Sem lote'} <span className="muted">({animais.length})</span>
              {lote && <button onClick={() => banco.lotes.update(lote.id, { ativo: !lote.ativo, alteradoEm: new Date().toISOString() })} style={{ minHeight: 28, padding: '2px 8px', marginLeft: 8 }}>{lote.ativo ? 'Desativar' : 'Reativar'}</button>}
            </h2>
            <p className="small muted">{lact.length} em lactação{del !== null ? `, DEL médio ${num(del)}` : ''} · {animais.filter((r) => r.s.reprodutiva === 'gestante').length} gestantes</p>
            <button onClick={() => setAberto(aberto === k ? null : k)} style={{ minHeight: 30 }}>{aberto === k ? 'Esconder animais' : 'Ver animais'}</button>
            {aberto === k && <div className="tw" style={{ marginTop: 8 }}><table>
              <thead><tr><th>Animal</th><th>Categoria</th><th className="r">DEL</th><th>Parto previsto</th></tr></thead>
              <tbody>{animais.map((r) => <tr key={r.animal.id}><td><AnimalLink a={r.animal} /></td><td>{r.s.categoria}</td><td className="r">{r.s.del ?? ''}</td><td>{dataBr(r.s.partoPrevisto)}</td></tr>)}</tbody>
            </table></div>}
          </div>
        )
      })}
    </>
  )
}

function ParametrosFazenda({ ctx }: { ctx: Ctx }) {
  const { fazenda } = ctx
  const atual = parametros(ctx.fazenda)
  const [v, setV] = useState<Parametros>(atual)
  const [aviso, setAviso] = useState('')
  const campos: [keyof Parametros, string, string][] = [
    ['pev', 'Período de espera voluntário', 'dias'], ['bstIntervalo', 'BST: intervalo entre aplicações', 'dias'],
    ['bstDelInicio', 'BST: começar com', 'dias em lactação'], ['bstPararAntesSecagem', 'BST: parar antes da secagem prevista', 'dias'],
    ['metaGmd', 'Meta de ganho das bezerras e novilhas', 'kg/dia'],
  ]
  async function salvar() {
    await banco.fazendas.update(fazenda!.id, { parametros: v })
    setAviso('Salvo.')
  }
  return (
    <div className="card">
      {campos.map(([k, lb, un]) => (
        <div key={k} className="form" style={{ marginBottom: 6, alignItems: 'center' }}>
          <span style={{ minWidth: 280 }}>{lb}</span>
          <input type="number" step={k === 'metaGmd' ? 0.05 : 1} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} style={{ width: 100 }} />
          <span className="muted small">{un} (padrão {PARAMETROS_PADRAO[k]})</span>
        </div>
      ))}
      <div className="form"><button className="btn" onClick={salvar}>Salvar parâmetros</button><span className="muted small">{aviso}</span></div>
    </div>
  )
}
