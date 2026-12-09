# Tabelas do Prodap GP e o modelo do app

O backup `.gb7` é um backup `gbak` do Firebird (Prodap GP, versão de banco 7028). O app lê as tabelas direto do arquivo (`src/importacao/gbak.ts`), sem restaurar o banco. São 239 tabelas; na Tres Filhas, 71 têm dados. As tabelas com final `2` guardam o histórico dos animais que já saíram e são lidas junto com as atuais.

| Prodap | App | Notas |
| --- | --- | --- |
| ANIMAL (+GENEALOGIA) | `animais` | `SITUACAO` V = vivo, M = baixado, X = excluído (ignorado). `CDCATEGORIA` M12 = sêmen. `CDDESCARTE` → DESCARTE (motivo). `NUMPARTOINICIAL`/`NUMLACTINICIAL` = histórico antes do Prodap |
| TRANSFERENCIA (+2) | `animais.entrada` / `animais.baixa` | NA nascimento, IN cadastro, EF entre fazendas, VE venda, MO morte, AB abate |
| PERTCOMPRA | `entrada.tipo = compra` | |
| REPRODUCAO (+2) | `eventos` | `TIPOINSEMINACAO` IA/MC/MN → cobertura (`TE`='S' → TE). `DTTOQUE` → toque, positivo quando há `DTPARTOPROVAVEL`. `DTPARTOOCORRIDO` → parto; `SEXO` A = aborto, N = natimorto, F/M/FF/MF… = crias. Sem tipo e com `CDOCORRENCIA` → ocorrência |
| ANIREPRODUCAO (+2) | `eventos.touro` | `CDPAI`/`NOMEPAI` da cobertura |
| LACTACAO (+2) | `lactacoes` + evento de secagem no fim | `PROD305`, `PRODLACTACAO` |
| PESALEITE (+2) | `pesagens` | `PESOLEITE1..3` por ordenha |
| PESO (+2) | `pesos` | |
| ANIMEDLOTE (+2) → LOTE → PRODUTO | `aplicacoes` | |
| UBERE, ANALISELEITE, DISSEMEN, RETSEMEN | ainda não importados | CMT, análise do tanque, estoque de sêmen |
| ALIMENTO, DISTRACAO, AJUSTRACAO | fase 2 | nutrição |
| DOCVENDA, ITVENDA, PERTVENDA, DOCCOMPRA, ITCOMPRA, CAIXA, PAGAR, RECEBER, CONTA | não importados | financeiro fica fora do Prodap; será feito em outro modelo |

Regra que o Prodap não grava de forma explícita: cobertura sem toque, mas seguida de exame ou protocolo (Ov. Liso, Folículo, IATF, CL…), conta como vazia. Retoque, aguardando, gestante e descarte não mudam a situação.
