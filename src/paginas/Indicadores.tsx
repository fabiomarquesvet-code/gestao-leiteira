import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { calcular, type Linha } from '../dominio/indicadores'
import { useDados, useParametros } from './comum'
import { dataBr } from './fazendaAtual'

const f = (v: number | null | undefined, casas = 0, suf = '') => (v === null || v === undefined || !isFinite(v) ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: casas }) + suf)
const mes = (ym: string) => { const [a, m] = ym.split('-'); return `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m) - 1]}/${a.slice(2)}` }

/** Faixa de referência: verde, amarelo ou vermelho (valores gerais para rebanhos mestiços, como no artefato). */
type Faixa = [number, number, 'menor' | 'maior']
function cor(v: number | null, fx?: Faixa) {
  if (v === null || !fx) return ''
  const [bom, ruim, dir] = fx
  if (dir === 'menor') return v <= bom ? 'good' : v <= ruim ? 'warn' : 'bad'
  return v >= bom ? 'good' : v >= ruim ? 'warn' : 'bad'
}

function Tile({ lb, v, fx, txt, ref: refTxt }: { lb: string; v: number | null; txt: string; fx?: Faixa; ref?: string }) {
  return (
    <div className={`tile ${cor(v, fx)}`}>
      <span className="lb">{lb}</span>
      <span className="v">{txt}</span>
      {refTxt && <span className="ft">{refTxt}</span>}
    </div>
  )
}

function Lista({ titulo, linhas, col }: { titulo: string; linhas: Linha[]; col: string }) {
  return (
    <div className="card">
      <h2>{titulo} <span className="muted">({linhas.length})</span></h2>
      {linhas.length ? (
        <div className="tw">
          <table>
            <thead><tr><th>Animal</th><th>Categoria</th><th>{col}</th><th>Parto previsto</th><th>Obs.</th></tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.animal.id}>
                  <td><Link to={`/animal/${l.animal.id}`}>{l.animal.brinco}</Link> {l.animal.nome}</td>
                  <td>{l.s.categoria}</td>
                  <td>{l.data ? dataBr(l.data) : f(l.s.diasEmAberto, 0, ' dias')}</td>
                  <td>{dataBr(l.s.partoPrevisto)}</td>
                  <td>{l.obs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted">Nenhum animal.</p>}
    </div>
  )
}

export default function Indicadores() {
  const { fazenda, dados, ref } = useDados()
  const [meses, setMeses] = useState(12)
  const [pev, setPev] = useState(useParametros().pev)
  const r = useMemo(() => (dados ? calcular(dados, { ref, meses, pev }) : null), [dados, ref, meses, pev])

  if (!fazenda) return <p>Escolha ou importe uma fazenda primeiro.</p>
  if (!r) return <p>Calculando…</p>
  const rp = r.reproducao, lt = r.leite, mv = r.movimentacao, rb = r.rebanho
  const maxPrev = Math.max(1, ...rp.partosPrevistos.map((x) => x[1]))
  const maxCtrl = Math.max(1, ...lt.controles.map((c) => c.media))

  return (
    <section>
      <h1>Indicadores</h1>
      <div className="form">
        <select value={meses} onChange={(e) => setMeses(Number(e.target.value))} aria-label="Período">
          <option value={12}>Últimos 12 meses</option><option value={24}>Últimos 24 meses</option><option value={36}>Últimos 36 meses</option>
        </select>
        <label className="muted small">Espera voluntária <input type="number" value={pev} min={0} max={150} step={5} onChange={(e) => setPev(Number(e.target.value))} style={{ width: 80 }} /> dias</label>
        <span className="muted small">Situação de hoje; eventos de {dataBr(r.inicio)} a {dataBr(r.ref)}.</span>
      </div>

      <h2>Rebanho</h2>
      <div className="tiles">
        <Tile lb="Vacas" v={rb.vacas} txt={f(rb.vacas)} ref={`${rb.lactacao} em lactação, ${rb.secas} secas`} />
        <Tile lb="Vacas em lactação" v={rb.pctLactacao} txt={f(rb.pctLactacao, 0, '%')} fx={[83, 75, 'maior']} ref="referência 83% ou mais" />
        <Tile lb="Novilhas (12 meses ou mais)" v={rb.novilhas} txt={f(rb.novilhas)} />
        <Tile lb="Bezerras" v={rb.bezerras} txt={f(rb.bezerras)} />
        <Tile lb="Machos" v={rb.machos} txt={f(rb.machos)} />
        <Tile lb="Sêmens no botijão" v={rb.semens} txt={f(rb.semens)} />
      </div>

      <h2>Reprodução</h2>
      <div className="tiles">
        <Tile lb="Intervalo entre partos" v={rp.iep} txt={f(rp.iep, 0, ' dias')} fx={[400, 430, 'menor']} ref={`${rp.nIep} partos · ref. até 400`} />
        <Tile lb="Período de serviço" v={rp.periodoServico} txt={f(rp.periodoServico, 0, ' dias')} fx={[110, 140, 'menor']} ref="ref. até 110" />
        <Tile lb="Dias em aberto (vacas não gestantes)" v={rp.diasEmAbertoAtual} txt={f(rp.diasEmAbertoAtual, 0, ' dias')} fx={[110, 150, 'menor']} />
        <Tile lb="Taxa de prenhez (ciclos de 21 dias)" v={rp.taxaPrenhez} txt={f(rp.taxaPrenhez, 1, '%')} fx={[20, 15, 'maior']} ref="ref. 20% ou mais" />
        <Tile lb="Taxa de serviço" v={rp.taxaServico} txt={f(rp.taxaServico, 1, '%')} fx={[55, 45, 'maior']} />
        <Tile lb="Taxa de concepção (IA e MC)" v={rp.taxaConcepcao} txt={f(rp.taxaConcepcao, 1, '%')} fx={[40, 30, 'maior']} ref={`${rp.coberturasComResultado} coberturas com resultado`} />
        <Tile lb="Abortos" v={rp.pctAbortos} txt={f(rp.pctAbortos, 1, '%')} fx={[5, 10, 'menor']} ref={`${rp.abortos} abortos, ${rp.partos} partos`} />
        <Tile lb="Retenção de placenta" v={rp.retencao} txt={f(rp.retencao, 1, '%')} fx={[8, 12, 'menor']} />
        <Tile lb="Idade ao primeiro parto" v={rp.idadePrimeiroParto} txt={f(rp.idadePrimeiroParto, 1, ' meses')} fx={[28, 32, 'menor']} />
        <Tile lb="Vacas gestantes" v={rp.vacasGestantes} txt={`${rp.vacasGestantes} de ${rb.vacas}`} ref={`${rp.vacasInseminadas} inseminadas, ${rp.vacasVazias} vazias`} />
        <Tile lb="IEP previsto (vacas gestantes)" v={rp.iepPrevisto} txt={f(rp.iepPrevisto, 0, ' dias')} fx={[400, 430, 'menor']} />
        <Tile lb="Vacas aptas (vazias após o PEV)" v={rp.aptas} txt={f(rp.aptas)} ref={`${rp.atrasadas} atrasadas, sem serviço há mais de 21 dias`} />
        <Tile lb="Partos nos próximos 30 dias" v={rp.partos30} txt={f(rp.partos30)} />
        <Tile lb="Secagens nos próximos 30 dias" v={rp.secagens30} txt={f(rp.secagens30)} />
        <Tile lb="Perda de prenhez" v={rp.perdas.pct} txt={f(rp.perdas.pct, 1, '%')} fx={[10, 15, 'menor']} ref={`${rp.perdas.precoce} até 90 dias de gestação, ${rp.perdas.tardia} depois, de ${rp.perdas.confirmadas} confirmadas`} />
      </div>
      <div className="card">
        <h2>Taxa de concepção por grupo</h2>
        <div className="tw"><table>
          <thead><tr><th>Grupo</th><th>Faixa</th><th className="r">Serviços com resultado</th><th className="r">Prenhes</th><th className="r">Concepção</th></tr></thead>
          <tbody>{rp.concepcaoPor.map((c) => <tr key={c.grupo + c.faixa}><td>{c.grupo}</td><td>{c.faixa}</td><td className="r">{c.total}</td><td className="r">{c.pos}</td><td className="r">{f(c.taxa, 0, '%')}</td></tr>)}</tbody>
        </table></div>
        <p className="muted small">Inseminadores e touros com pelo menos 10 serviços no período.</p>
      </div>
      <div className="card">
        <h2>Partos previstos por mês</h2>
        <div className="barras">
          {rp.partosPrevistos.map(([m, n]) => (
            <div key={m} className="barra"><span>{mes(m)}</span><i style={{ width: `${(n / maxPrev) * 100}%` }} /><b>{n}</b></div>
          ))}
        </div>
      </div>
      <div className="card">
        <h2>Taxa de prenhez por ciclo de 21 dias</h2>
        <div className="tw"><table>
          <thead><tr><th>Início do ciclo</th><th className="r">Aptas</th><th className="r">Servidas</th><th className="r">Prenhes</th><th className="r">Taxa de prenhez</th></tr></thead>
          <tbody>{rp.ciclos.map((c) => <tr key={c.inicio}><td>{dataBr(c.inicio)}</td><td className="r">{c.aptas}</td><td className="r">{c.servidas}</td><td className="r">{c.prenhes}</td><td className="r">{f(c.aptas ? (c.prenhes / c.aptas) * 100 : null, 0, '%')}</td></tr>)}</tbody>
        </table></div>
      </div>

      <h2>Leite</h2>
      <div className="tiles">
        <Tile lb="Média por vaca no último controle" v={lt.mediaVaca} txt={f(lt.mediaVaca, 1, ' L')} ref={lt.ultimoControle ? `${dataBr(lt.ultimoControle)} · ${lt.vacasPesadas} vacas` : 'sem controle'} />
        <Tile lb="Produção do dia no último controle" v={lt.total} txt={f(lt.total, 0, ' L')} />
        <Tile lb="DEL médio das vacas em lactação" v={lt.del} txt={f(lt.del, 0, ' dias')} fx={[180, 220, 'menor']} />
        <Tile lb="Persistência da lactação" v={lt.persistencia} txt={f(lt.persistencia, 0, '%')} fx={[85, 75, 'maior']} ref={`100 a 200 DEL sobre 30 a 90 DEL · ${lt.nPersistencia} lactações`} />
      </div>
      <div className="card">
        <h2>Média por vaca em cada controle (L/dia)</h2>
        <div className="barras">
          {lt.controles.map((c) => (
            <div key={c.data} className="barra"><span>{dataBr(c.data)}</span><i style={{ width: `${(c.media / maxCtrl) * 100}%` }} /><b>{f(c.media, 1)}</b></div>
          ))}
        </div>
      </div>

      <h2>Entradas e saídas</h2>
      <div className="tiles">
        <Tile lb="Nascimentos" v={mv.nascimentos} txt={f(mv.nascimentos)} />
        <Tile lb="Mortalidade de bezerros" v={mv.mortalidadeBezerros} txt={f(mv.mortalidadeBezerros, 1, '%')} fx={[5, 10, 'menor']} ref={`${mv.mortesBezerros} mortes até 12 meses`} />
        <Tile lb="Descarte de vacas" v={mv.descarteVacas} txt={f(mv.descarteVacas, 1, '%')} fx={[25, 30, 'menor']} ref={`${mv.vacasVendidas} vacas vendidas`} />
        <Tile lb="Mortalidade de vacas" v={mv.mortalidadeVacas} txt={f(mv.mortalidadeVacas, 1, '%')} fx={[3, 5, 'menor']} ref={`${mv.vacasMortas} vacas mortas`} />
      </div>

      {mv.saidasVacas.length > 0 && <div className="card">
        <h2>Saídas de vacas por motivo</h2>
        <div className="tw"><table><thead><tr><th>Tipo</th><th>Motivo</th><th className="r">Vacas</th></tr></thead>
          <tbody>{mv.saidasVacas.map((x) => <tr key={x.classe + x.motivo}><td>{x.classe}</td><td>{x.motivo}</td><td className="r">{x.n}</td></tr>)}</tbody></table></div>
      </div>}

      <h2>Listas de manejo</h2>
      <Lista titulo="Vacas atrasadas para serviço" linhas={r.listas.atrasadas} col="Dias em aberto" />
      <Lista titulo="Vacas a secar nos próximos 45 dias" linhas={r.listas.secar} col="Secar em" />
      <Lista titulo="Entrada no pré-parto nos próximos 30 dias" linhas={r.listas.preParto} col="Entrar em" />
      <Lista titulo="Vacinação de brucelose" linhas={r.listas.brucelose} col="Completa 3 meses" />
      <Lista titulo="Vacas vazias há mais de 150 dias" linhas={r.listas.vazias150} col="Dias em aberto" />
    </section>
  )
}
