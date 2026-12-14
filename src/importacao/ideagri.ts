// Converte um backup do Ideagri (.fbk) na carga inicial do app, no próprio aparelho.
// Só a parte de rebanho: financeiro, notas fiscais, custos e patrimônio do Ideagri não são importados.
// Conferido com o backup da Fazenda Biboca (14/12/2026). Mapa das tabelas: docs/ideagri-tabelas.md.
import type {
  Animal, Aplicacao, ClasseBaixa, Cria, Doenca, Evento, FacilidadeParto, Lactacao, Lote, PesagemLeite, Peso,
  ProgramacaoIATF, ProtocoloIATF, Retiro, Sexo, TipoBaixa, TipoCobertura, TipoPeso,
} from '../dominio/tipos'
import type { Carga } from './carga'
import { Gbak, type Linha, type Valor } from './gbak'

const s = (v: Valor | undefined): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const d = (v: Valor | undefined): string | undefined => (typeof v === 'string' && v.slice(0, 4) >= '1901' ? v.slice(0, 10) : undefined)
const num = (v: Valor | undefined): number | undefined => (typeof v === 'number' && isFinite(v) ? v : undefined)
const tem = (v: Valor | undefined) => v !== null && v !== undefined
const sim = (v: Valor | undefined) => v === 1 || v === 'S' || v === 'T'

function limpo<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]
  return o
}

// tabelas de apoio do Ideagri
const TIPO_REPRO = { IA: 1, COBERTURA: 2, TE: 3, DIAGNOSTICO: 4, PARTO: 7 }
const TIPO_PARTO = { AUXILIADO: 2, ABORTO: 3, NATIMORTO: 4, VIVO_NATIMORTO: 7 }
const AUXILIO: Record<number, FacilidadeParto> = { 1: 'auxiliado', 2: 'cesarea', 3: 'dificil', 4: 'auxiliado' }
const TIPO_PESO: Record<number, TipoPeso> = { 0: 'rotina', 1: 'nascimento', 2: 'nascimento', 3: 'desmama', 4: 'aptidao', 5: 'parto', 6: 'entrada' }
const CLASSE_BAIXA: Record<number, ClasseBaixa> = { 1: 'voluntaria', 2: 'involuntaria', 3: 'morte' }
/** Tipos de grupo usados como lote de manejo: alocação para dietas, lote, curral, pasto. */
const GRUPO_LOTE = new Set([1, 3, 5, 6])

export function lerIdeagri(buf: ArrayBuffer | Uint8Array, arquivo: string, fazendaId: string): Carga {
  const g = new Gbak(buf)
  const agora = new Date().toISOString()
  let n = 0
  const reg = (pre: string) => ({ id: `ideagri-${pre}-${++n}`, fazendaId, alteradoEm: agora, alteradoPor: 'importacao-ideagri' })
  const aid = (cd: Valor | undefined) => (tem(cd) ? `ideagri-animal-${cd}` : undefined)

  const ANIMAL = g.tabela('ANIMAL')
  if (!ANIMAL.length) throw new Error('O backup não tem animais. Confira se é um backup do Ideagri.')
  const faz = g.tabela('FAZENDA')[0] ?? {}
  const municipio = tem(faz.CDMUNICIPIO) ? g.tabela('MUNICIPIO').find((m) => m.CDMUNICIPIO === faz.CDMUNICIPIO) : undefined
  const nomeDe = (t: string, cd: string, campo = 'DESCRICAO') => new Map(g.tabela(t).map((r) => [r[cd], s(r[campo])]))

  const retiros: Retiro[] = g.tabela('SETOR').map((r) => ({ ...reg('retiro'), id: `ideagri-retiro-${r.CDSETOR}`, nome: s(r.NOME) ?? s(r.NUMERO) ?? `Setor ${r.CDSETOR}`, codigoOrigem: num(r.CDSETOR) }))
  const idsRetiro = new Set(retiros.map((r) => r.id))
  const motivoBaixa = nomeDe('MOTIVOBAIXA', 'CDMOTIVOBAIXA')

  // ---- animais (TIPOANIMAL A = animal, S = sêmen, I = embrião)
  const animais: Animal[] = []
  for (const a of ANIMAL) {
    const cd = a.CDANIMAL, tipo = s(a.TIPOANIMAL) ?? 'A'
    const semen = tipo === 'S' || tipo === 'I'
    const nasc = d(a.DTNASCIMENTO), ent = d(a.DTENTFAZENDA)
    const retiro = tem(a.CDSETOR) ? `ideagri-retiro-${a.CDSETOR}` : undefined
    const an: Animal = limpo({
      ...reg('animal'), id: aid(cd)!, codigoOrigem: num(cd),
      brinco: s(a.NUMERO) ?? s(a.NOME) ?? String(cd), nome: s(a.NOME) !== s(a.NUMERO) ? s(a.NOME) : undefined,
      sexo: (s(a.SEXO) ?? (semen ? 'M' : 'F')) as Sexo,
      nascimento: nasc, retiroId: retiro && idsRetiro.has(retiro) ? retiro : undefined,
      paiId: aid(a.CDPAI), maeId: aid(a.CDMAE), semen: semen || undefined,
      entrada: semen ? undefined : ent ? { data: ent, tipo: !nasc || ent === nasc || tem(a.CDMAE) ? 'nascimento' : 'compra' } : undefined,
      partosAnteriores: num(a.NUMPARTOENTRADA) || undefined,
      desmama: d(a.DTDESMAMA),
      observacao: s(a.OBSERVACAO),
    })
    const baixa = d(a.DTBAIXA)
    if (baixa) {
      const classe = CLASSE_BAIXA[num(a.CDTIPOBAIXA) ?? 0]
      const motivo = motivoBaixa.get(a.CDMOTIVOBAIXA) ?? s(a.OBSBAIXA)
      const tipo: TipoBaixa = classe === 'morte' ? 'morte' : /transf/i.test(motivo ?? '') ? 'transferencia' : classe ? 'venda' : 'outra'
      an.baixa = limpo({ data: baixa, tipo, classe, motivo })
    }
    animais.push(an)
  }
  const ids = new Set(animais.map((a) => a.id))
  const nomeAnimal = new Map(ANIMAL.map((a) => [a.CDANIMAL, s(a.NOME) ?? s(a.NUMERO)]))
  const pessoa = nomeDe('PESSOA', 'CDPESSOA', 'NOME')
  const dono = (r: Linha) => { const a = aid(r.CDANIMAL); return a && ids.has(a) ? a : undefined }

  // crias: o Ideagri liga a cria à mãe pelo cadastro (mãe + data de nascimento)
  const criasDe = new Map<string, Animal[]>()
  for (const a of animais) if (a.maeId && a.nascimento) { const k = `${a.maeId}|${a.nascimento}`; criasDe.set(k, [...(criasDe.get(k) ?? []), a]) }

  // ---- reprodução
  const eventos: Evento[] = []
  const ev = (animalId: string | undefined, data: string | undefined, e: Record<string, unknown>) => {
    if (data && animalId) eventos.push(limpo({ ...reg('evento'), animalId, data, ...e }) as Evento)
  }
  const progIds = new Map(g.tabela('PROGRAMACAOIATF').map((p) => [p.CDPROGRAMACAOIATF, `ideagri-programacao-${p.CDPROGRAMACAOIATF}`]))
  for (const r of g.tabela('REPRODUCAO')) {
    const animalId = dono(r), data = d(r.DATA), tipo = num(r.CDTIPOREPRODUCAO), obs = s(r.OBSERVACAO)
    if (tipo === TIPO_REPRO.IA || tipo === TIPO_REPRO.COBERTURA || tipo === TIPO_REPRO.TE) {
      const cobertura: TipoCobertura = tipo === TIPO_REPRO.IA ? 'IA' : tipo === TIPO_REPRO.TE ? 'TE' : 'MC'
      const iatf = tipo === TIPO_REPRO.IA ? (s(r.CONDICAOIA) === 'I' || tem(r.CDPROTOCOLOIATF) || tem(r.CDPROGRAMACAOIATF) ? true : s(r.CONDICAOIA) === 'N' ? false : undefined) : undefined
      ev(animalId, data, { tipo: 'cobertura', cobertura, touro: nomeAnimal.get(r.CDREPRODUTOR), inseminador: pessoa.get(r.CDPESSOA) ?? pessoa.get(r.CDRESPONSAVEL), iatf, programacaoId: progIds.get(r.CDPROGRAMACAOIATF), obs })
    } else if (tipo === TIPO_REPRO.DIAGNOSTICO) {
      const dg = s(r.DIAGNOSTICO)
      if (dg === 'P' || dg === 'N') ev(animalId, data, { tipo: 'toque', prenhe: dg === 'P', partoPrevisto: dg === 'P' ? d(r.DTPARTOPROVAVEL) : undefined, obs })
    } else if (tipo === TIPO_REPRO.PARTO) {
      const tp = num(r.CDTIPOPARTO)
      if (tp === TIPO_PARTO.ABORTO) { ev(animalId, data, { tipo: 'aborto', obs }); continue }
      const cad = animalId && data ? criasDe.get(`${animalId}|${data}`) ?? [] : []
      const sexos = [s(r.SEXOCRIA1), s(r.SEXOCRIA2)].filter((x): x is Sexo => x === 'F' || x === 'M')
      const crias: Cria[] = (sexos.length ? sexos : cad.map((c) => c.sexo)).map((sexo, i) => {
        const c = cad.filter((x) => x.sexo === sexo)[sexos.slice(0, i).filter((x) => x === sexo).length]
        const natimorto = tp === TIPO_PARTO.NATIMORTO || (tp === TIPO_PARTO.VIVO_NATIMORTO && i === 1) || undefined
        return limpo({ sexo, animalId: c?.id, natimorto })
      })
      const facilidade = AUXILIO[num(r.CDAUXILIOPARTO) ?? 0] ?? (tp === TIPO_PARTO.AUXILIADO ? 'auxiliado' : undefined)
      const brix = num(r.VALORREFRATOMETRO), litros = num(r.QUANTIDADECOLOSTRO)
      ev(animalId, data, {
        tipo: 'parto', crias, retencaoPlacenta: sim(r.RETENCAOPLACENTA) || undefined, facilidade,
        colostro: brix || litros ? limpo({ brix: brix || undefined, litros: litros || undefined }) : undefined,
        obs: tp === TIPO_PARTO.NATIMORTO && !crias.length ? 'natimorto' : obs,
      })
    }
  }

  // ---- lactações e secagem
  const motivoSecagem = nomeDe('MOTIVOSECAGEM', 'CDMOTIVOSECAGEM')
  const lactacoes: Lactacao[] = []
  for (const l of g.tabela('LACTACAO')) {
    const animalId = dono(l), inicio = d(l.DTINICIO)
    if (!animalId || !inicio) continue
    const fim = d(l.DTFIM)
    lactacoes.push(limpo({ ...reg('lactacao'), animalId, inicio, fim }))
    // lactação que não começou num parto: aborto tardio ou indução
    const doDia = eventos.filter((e) => e.animalId === animalId && e.data === inicio)
    if (!doDia.some((e) => e.tipo === 'parto')) {
      const ab = doDia.find((e) => e.tipo === 'aborto')
      if (ab?.tipo === 'aborto') ab.iniciaLactacao = true
      else ev(animalId, inicio, { tipo: 'inducao', obs: l.INDUZIDA === 1 ? undefined : 'lactação sem parto lançado' })
    }
    if (fim) ev(animalId, fim, { tipo: 'secagem', motivo: motivoSecagem.get(l.CDMOTIVOSECAGEM) })
  }

  // ---- controle leiteiro e pesos
  const pesagens: PesagemLeite[] = g.tabela('LEITE').flatMap((p) => {
    const animalId = dono(p), data = d(p.DTLEITE)
    if (!animalId || !data) return []
    const ords = [p.PESO1, p.PESO2, p.PESO3].map(num).filter((x): x is number => x !== undefined)
    return [{ ...reg('pesagem'), animalId, data, ordenhas: ords.length ? ords : [num(p.PESOTOTAL) ?? 0] }]
  })
  const pesos: Peso[] = g.tabela('PESO').flatMap((p) => {
    const animalId = dono(p), data = d(p.DTPESO), kg = num(p.PESO)
    return animalId && data && kg ? [limpo({ ...reg('peso'), animalId, data, kg, tipo: TIPO_PESO[num(p.CDTIPOPESO) ?? -1] ?? 'outro' })] : []
  })

  // ---- lotes e trocas de lote
  const grupos = g.tabela('GRUPOANIMAL').filter((x) => GRUPO_LOTE.has(num(x.CDTIPOGRUPOANIMAL) ?? 0))
  const lotes: Lote[] = grupos.map((x) => ({ ...reg('lote'), id: `ideagri-lote-${x.CDGRUPOANIMAL}`, nome: s(x.DESCRICAO) ?? `Lote ${x.CDGRUPOANIMAL}`, ativo: x.ATIVO !== 0, codigoOrigem: num(x.CDGRUPOANIMAL) }))
  const idsLote = new Set(lotes.map((l) => l.id))
  for (const m of g.tabela('MOVGRUPOANIMAL')) {
    const loteId = `ideagri-lote-${m.CDGRUPOANIMAL}`
    if (idsLote.has(loteId)) ev(dono(m), d(m.DATAHORA), { tipo: 'lote', loteId })
  }

  // ---- sanidade: doenças, mastite clínica e aplicações
  const nomeDoenca = new Map(g.tabela('DOENCA').map((x) => [x.CDDOENCA, s(x.NOMECOMPLETO) ?? s(x.NOMERESUMIDO)]))
  const desfechos: Record<string, Doenca['desfecho']> = { C: 'cura', CR: 'cronico', D: 'descarte', M: 'morte', O: 'morte' }
  const doencas: Doenca[] = []
  const doencaId = new Map<Valor, string>()
  for (const x of g.tabela('DOENCAANIMAL')) {
    const animalId = dono(x), inicio = d(x.DTINICIO)
    if (!animalId || !inicio) continue
    const id = `ideagri-doenca-${x.CDDOENCAANIMAL}`
    doencaId.set(x.CDDOENCAANIMAL, id)
    doencas.push(limpo({ ...reg('doenca'), id, animalId, inicio, doenca: nomeDoenca.get(x.CDDOENCA) ?? 'Não informada', fim: d(x.DTFIM) ?? d(x.DTDESFECHO), desfecho: desfechos[s(x.DESFECHO) ?? ''], obs: s(x.OBSERVACAO) }))
  }
  const cultivo = nomeDe('CULTIVOMASTITE', 'CDCULTIVOMASTITE', 'NOME')
  const micro = nomeDe('MICROORGANISMO', 'CDMICROORGANISMO', 'NOME')
  for (const x of g.tabela('MAMITE')) {
    const animalId = dono(x), inicio = d(x.DATA)
    if (!animalId || !inicio) continue
    const quartos = (['AD', 'AE', 'PD', 'PE'] as const).filter((q) => num(x[q]))
    const cultura = [cultivo.get(x.CDCULTIVOMASTITE), micro.get(x.CDMICROORGANISMO1), micro.get(x.CDMICROORGANISMO2)].filter(Boolean).join(', ')
    doencas.push(limpo({ ...reg('doenca'), animalId, inicio, doenca: 'Mastite clínica', quartos: quartos.length ? [...quartos] : undefined, cultura: cultura || undefined, obs: s(x.OBSERVACAO) }))
  }
  const produto = new Map(g.tabela('PRODUTO').map((p) => [p.CDPRODUTO, p]))
  const aplicacoes: Aplicacao[] = g.tabela('APLICACAOPRODUTO').flatMap((a) => {
    const animalId = dono(a), data = d(a.DTAPLICACAOPRODUTO), p = produto.get(a.CDPRODUTO), nome = p ? s(p.NOME) : undefined
    if (!animalId || !data || !nome) return []
    return [limpo({ ...reg('aplicacao'), animalId, data, produto: nome, dose: num(a.DOSEAPLICADA) || undefined, carenciaLeite: num(a.CARENCIA) || num(p?.CARENCIA) || undefined, doencaId: doencaId.get(a.CDDOENCAANIMAL) })]
  })

  // ---- IATF: protocolos (manejos por dia) e programações (D0 + vacas)
  const manejo = nomeDe('TIPOMANEJOPROTOCOLOREP', 'CDTIPOMANEJOPROTOCOLOREP', 'NOME')
  const passos = new Map<Valor, { dia: number; manejo: string }[]>()
  for (const x of g.tabela('PROTOCOLOIATFPRINCIPIOATIVO')) {
    const p = produto.get(x.CDPRODUTO), dia = num(x.DIA) ?? 0
    const texto = [manejo.get(x.CDTIPOMANEJOPROTOCOLOREP), p ? s(p.NOME) : undefined].filter(Boolean).join(': ')
    passos.set(x.CDPROTOCOLOIATF, [...(passos.get(x.CDPROTOCOLOIATF) ?? []), { dia, manejo: texto || 'Manejo' }])
  }
  const protocolos: ProtocoloIATF[] = g.tabela('PROTOCOLOIATF').map((p) => {
    const ps = (passos.get(p.CDPROTOCOLOIATF) ?? []).sort((a, b) => a.dia - b.dia)
    return { ...reg('protocolo'), id: `ideagri-protocolo-${p.CDPROTOCOLOIATF}`, nome: s(p.DESCRICAO) ?? `Protocolo ${p.CDPROTOCOLOIATF}`, ativo: p.ATIVO !== 0, passos: ps }
  })
  const assoc = new Map<Valor, Linha[]>()
  for (const x of g.tabela('PROGRAMACAOIATFASSOCIACAO')) assoc.set(x.CDPROGRAMACAOIATF, [...(assoc.get(x.CDPROGRAMACAOIATF) ?? []), x])
  const programacoes: ProgramacaoIATF[] = g.tabela('PROGRAMACAOIATF').flatMap((p) => {
    const inicio = d(p.DTIMPLANTE), as = assoc.get(p.CDPROGRAMACAOIATF) ?? []
    const prot = as.find((x) => tem(x.CDPROTOCOLOIATF))?.CDPROTOCOLOIATF
    if (!inicio) return []
    return [{ ...reg('programacao'), id: progIds.get(p.CDPROGRAMACAOIATF)!, nome: s(p.NOME) ?? s(p.SIGLA) ?? `IATF ${inicio}`, inicio, protocoloId: tem(prot) ? `ideagri-protocolo-${prot}` : protocolos[0]?.id ?? '', animalIds: as.map(dono).filter((x): x is string => !!x) }]
  })

  return {
    formato: 'gestao-leiteira-carga-v1',
    fazenda: limpo({
      id: fazendaId, nome: s(faz.NOME) ?? 'Fazenda', cidade: municipio ? s(municipio.MUNICIPIO) : undefined, uf: municipio ? s(municipio.UF) : undefined,
      cargaInicial: { origem: 'ideagri' as const, arquivo, dataBackup: g.dataBackup() ?? new Date().toISOString().slice(0, 10) },
    }),
    retiros, animais, eventos, lactacoes, pesagens, pesos, aplicacoes, lotes, doencas, protocolos, programacoes,
  }
}
