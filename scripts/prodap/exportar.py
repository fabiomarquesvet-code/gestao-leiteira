"""Converte um backup do Prodap GP (.gb7) no JSON de carga inicial do app.

Uso:
    python3 scripts/prodap/exportar.py faz00020.gb7 saida.json [--fazenda-id ID]

Requisitos (Linux/Ubuntu):
    apt install firebird3.0-utils firebird3.0-server-core
    pip install firebird-driver

O .gb7 é um backup gbak do Firebird. O script restaura o banco numa pasta
temporária e lê as tabelas atuais e as de histórico (final "2", animais que
já saíram). O formato de saída segue src/dominio/tipos.ts.

Etapa provisória: na versão final a leitura roda no próprio aparelho,
como no artefato "Indicadores de Rebanho Prodap".
"""

import argparse
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import tempfile

from firebird.driver import connect

AGORA = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def restaurar(gb7: str, pasta: str) -> str:
    fdb = os.path.join(pasta, "faz.fdb")
    cmd = ["gbak", "-c", "-user", "SYSDBA", "-fix_fss_metadata", "ISO8859_1",
           "-fix_fss_data", "ISO8859_1", os.path.abspath(gb7), fdb]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(fdb):
        sys.exit("gbak falhou: " + (r.stderr or r.stdout)[-500:])
    return fdb


def d(v):
    """Data do Firebird para ISO."""
    return v.date().isoformat() if isinstance(v, dt.datetime) else (v.isoformat() if isinstance(v, dt.date) else None)


def s(v):
    v = (v or "").strip() if isinstance(v, str) else v
    return v or None


class Exportador:
    def __init__(self, con, fazenda_id: str):
        self.cur = con.cursor()
        self.faz = fazenda_id
        self.n = 0

    def q(self, sql):
        self.cur.execute(sql)
        cols = [c[0].lower() for c in self.cur.description]
        return [dict(zip(cols, r)) for r in self.cur.fetchall()]

    def tabelas(self, nome):
        """Linhas da tabela atual e da de histórico (nome + '2'), quando existir."""
        linhas = self.q(f"select * from {nome}")
        try:
            linhas += self.q(f"select * from {nome}2")
        except Exception:
            pass
        return linhas

    def reg(self, prefixo):
        self.n += 1
        return {"id": f"prodap-{prefixo}-{self.n}", "fazendaId": self.faz, "alteradoEm": AGORA, "alteradoPor": "importacao-prodap"}

    @staticmethod
    def aid(cd):
        return f"prodap-animal-{cd}" if cd else None

    def exportar(self):
        faz = (self.q("select first 1 nome, cidade, estado from fazlocal") or [{}])[0]
        retiros = [{**self.reg("retiro"), "id": f"prodap-retiro-{r['cdretiro']}", "nome": s(r["nome"]), "codigoOrigem": r["cdretiro"]}
                   for r in self.q("select cdretiro, nome from retiro")]
        descarte = {r["cddescarte"]: s(r["nomedescarteleite"]) for r in self.q("select cddescarte, nomedescarteleite from descarte")}
        ocorr = {r["cdocorrencia"]: s(r["nome"]) for r in self.q("select cdocorrencia, nome from ocorrencia")}

        # entradas e saídas (transferências)
        entrada, saida = {}, {}
        tipos_ent = {"NA": "nascimento", "IN": "cadastro", "EF": "transferencia"}
        tipos_sai = {"VE": "venda", "MO": "morte", "AB": "outra", "EF": "transferencia"}
        for t in sorted(self.tabelas("transferencia"), key=lambda t: (t["dttransferencia"] or dt.datetime.min)):
            tp, cd, data = s(t["tipotransferencia"]), t["cdanimal"], d(t["dttransferencia"])
            if tp in ("NA", "IN") or (tp == "EF" and cd not in entrada):
                entrada.setdefault(cd, {"data": data, "tipo": tipos_ent[tp]})
            if tp in ("VE", "MO", "AB") or (tp == "EF" and cd in entrada and entrada[cd]["data"] != data):
                saida[cd] = {"data": data, "tipo": tipos_sai[tp]}
        compras = {r["cdanimal"] for r in self.q("select cdanimal from pertcompra")}

        animais = []
        for a in self.q("select * from animal"):
            if s(a["situacao"]) == "X":
                continue  # registro excluído no Prodap
            cd = a["cdanimal"]
            ent = entrada.get(cd)
            if ent and cd in compras:
                ent = {**ent, "tipo": "compra"}
            an = {**self.reg("animal"), "id": self.aid(cd), "codigoOrigem": cd,
                  "brinco": s(a["siglaanimal"]) or str(cd), "nome": s(a["nome"]), "sexo": s(a["sexo"]) or "F",
                  "nascimento": d(a["dtnasc"]), "grauSangue": s(a["grausangue"]),
                  "retiroId": f"prodap-retiro-{a['cdretiro']}" if a["cdretiro"] is not None else None,
                  "paiId": self.aid(a["cdpai"]), "maeId": self.aid(a["cdmae"]),
                  "semen": s(a["cdcategoria"]) == "M12" or None,
                  "entrada": ent, "partosAnteriores": a["numpartoinicial"] or None,
                  "lactacoesAnteriores": a["numlactinicial"] or None, "observacao": s(a["observacao"])}
            if a["dtbaixa"]:
                sai = saida.get(cd, {"tipo": "outra"})
                an["baixa"] = {"data": d(a["dtbaixa"]), "tipo": sai["tipo"], "motivo": descarte.get(s(a["cddescarte"]))}
            animais.append({k: v for k, v in an.items() if v is not None})
        ids = {a["id"] for a in animais}

        # touro de cada cobertura
        touro = {}
        nomes = {a["cdanimal"]: s(a["nome"]) or s(a["siglaanimal"]) for a in self.q("select cdanimal, nome, siglaanimal from animal")}
        for r in self.tabelas("anireproducao"):
            touro[(r["cdanimal"], r["cdreproducao"])] = s(r["nomepai"]) or nomes.get(r["cdpai"])

        eventos = []
        def ev(cd, data, tipo, **x):
            if data and self.aid(cd) in ids:
                eventos.append({**self.reg("evento"), "animalId": self.aid(cd), "data": data, "tipo": tipo,
                                **{k: v for k, v in x.items() if v is not None}})

        for r in self.tabelas("reproducao"):
            cd = r["cdanimal"]
            ti = s(r["tipoinseminacao"])
            if ti in ("IA", "MC", "MN"):
                ev(cd, d(r["dtreproducao"]), "cobertura", cobertura="TE" if s(r["te"]) == "S" else ti,
                   touro=touro.get((cd, r["cdreproducao"])), numero=r["numinseminacao"])
                if r["dttoque"]:
                    ev(cd, d(r["dttoque"]), "toque", prenhe=bool(r["dtpartoprovavel"]), partoPrevisto=d(r["dtpartoprovavel"]))
            elif r["cdocorrencia"] is not None:
                ev(cd, d(r["dtreproducao"]), "ocorrencia", ocorrencia=ocorr.get(r["cdocorrencia"]) or str(r["cdocorrencia"]),
                   obs=s(r["obsocorrencia"]))
            if r["dtpartoocorrido"]:
                sx = s(r["sexo"]) or ""
                if sx == "A":
                    ev(cd, d(r["dtpartoocorrido"]), "aborto")
                else:
                    crias = [{"sexo": c, "animalId": self.aid(r[f"cdcria{i + 1}"])} for i, c in enumerate(sx) if c in "FM"]
                    ev(cd, d(r["dtpartoocorrido"]), "parto", crias=[{k: v for k, v in c.items() if v} for c in crias],
                       retencaoPlacenta=s(r["retplacenta"]) == "S", obs="natimorto" if sx == "N" else s(r["obsparto"]))

        lactacoes = []
        for l in self.tabelas("lactacao"):
            if self.aid(l["cdanimal"]) not in ids:
                continue
            fim = d(l["dtfinlactacao"])
            lactacoes.append({k: v for k, v in {**self.reg("lactacao"), "animalId": self.aid(l["cdanimal"]),
                              "inicio": d(l["dtinilactacao"]), "fim": fim, "producaoTotal": l["prodlactacao"],
                              "producao305": l["prod305"]}.items() if v is not None})
            if fim:
                ev(l["cdanimal"], fim, "secagem")

        pesagens = [{**self.reg("pesagem"), "animalId": self.aid(p["cdanimal"]), "data": d(p["dtpesaleite"]),
                     "ordenhas": [x for x in (p["pesoleite1"], p["pesoleite2"], p["pesoleite3"]) if x is not None] or [p["pesoleite"] or 0]}
                    for p in self.tabelas("pesaleite") if self.aid(p["cdanimal"]) in ids]
        pesos = [{**self.reg("peso"), "animalId": self.aid(p["cdanimal"]), "data": d(p["dtpeso"]), "kg": p["peso"],
                  **({"escore": p["escore"]} if p["escore"] else {})}
                 for p in self.tabelas("peso") if self.aid(p["cdanimal"]) in ids and p["peso"]]
        apl = []
        for t in ("animedlote", "animedlote2"):
            try:
                rows = self.q(f"select a.cdanimal, a.dtaplicacao, a.dose, l.numero, p.descricao from {t} a "
                              "join lote l on l.cdlote=a.cdlote join produto p on p.cdproduto=l.cdproduto")
            except Exception:
                continue
            for a in rows:
                if self.aid(a["cdanimal"]) in ids:
                    x = {**self.reg("aplicacao"), "animalId": self.aid(a["cdanimal"]), "data": d(a["dtaplicacao"]),
                         "produto": s(a["descricao"]), "loteProduto": s(a["numero"])}
                    apl.append({k: v for k, v in x.items() if v is not None})

        data_backup = max([e["data"] for e in eventos] + [p["data"] for p in pesagens])
        return {
            "formato": "gestao-leiteira-carga-v1",
            "fazenda": {"id": self.faz, "nome": s(faz.get("nome")) or "Fazenda", "cidade": s(faz.get("cidade")), "uf": s(faz.get("estado")),
                        "cargaInicial": {"origem": "prodap", "arquivo": "", "dataBackup": data_backup}},
            "retiros": retiros, "animais": animais, "eventos": eventos, "lactacoes": lactacoes,
            "pesagens": pesagens, "pesos": pesos, "aplicacoes": apl,
        }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("gb7")
    ap.add_argument("saida")
    ap.add_argument("--fazenda-id", default=None)
    a = ap.parse_args()
    pasta = tempfile.mkdtemp(prefix="prodap-")
    try:
        con = connect(restaurar(a.gb7, pasta), user="SYSDBA", charset="ISO8859_1")
        fid = a.fazenda_id or "fazenda-" + os.path.splitext(os.path.basename(a.gb7))[0]
        dados = Exportador(con, fid).exportar()
        dados["fazenda"]["cargaInicial"]["arquivo"] = os.path.basename(a.gb7)
        con.close()
    finally:
        shutil.rmtree(pasta, ignore_errors=True)
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False)
    print({k: len(v) for k, v in dados.items() if isinstance(v, list)})


if __name__ == "__main__":
    main()
