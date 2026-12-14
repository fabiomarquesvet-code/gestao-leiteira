# Tabelas do Ideagri e o modelo do app

O backup `.fbk` do Ideagri é um backup `gbak` do Firebird, lido direto no aparelho pelo mesmo leitor do Prodap (`src/importacao/gbak.ts`). São 493 tabelas; na Fazenda Biboca (backup de 14/12/2026), 191 têm dados. O app importa só a parte de rebanho (`src/importacao/ideagri.ts`).

| Ideagri | App | Notas |
| --- | --- | --- |
| ANIMAL | `animais` | `TIPOANIMAL` A = animal, S = sêmen, I = embrião (os dois últimos viram `semen`). `NUMERO` = brinco. `DTBAIXA` + `CDTIPOBAIXA` (1 voluntária, 2 descarte involuntário, 3 morte) + MOTIVOBAIXA. `NUMPARTOENTRADA` = partos antes do sistema. `DTDESMAMA` |
| SETOR | `retiros` | |
| REPRODUCAO, `CDTIPOREPRODUCAO` 1/2/3 | `eventos` cobertura IA / MC / TE | `CONDICAOIA` I = IATF, N = cio. `CDREPRODUTOR` → ANIMAL (touro). `CDPESSOA` → PESSOA (inseminador). `CDPROGRAMACAOIATF` |
| REPRODUCAO tipo 4 | toque | `DIAGNOSTICO` P/N, `DTPARTOPROVAVEL` |
| REPRODUCAO tipo 7 | parto ou aborto | `CDTIPOPARTO` 3 = aborto, 4 = natimorto, 7 = vivo + natimorto. `CDAUXILIOPARTO` → facilidade. `SEXOCRIA1/2`; a cria é ligada pelo cadastro (mãe + data de nascimento). Colostro: `VALORREFRATOMETRO` (Brix), `QUANTIDADECOLOSTRO` |
| LACTACAO | `lactacoes` + secagem no fim | `CDMOTIVOSECAGEM`. Lactação que não começa num parto vira aborto com lactação ou evento `inducao` |
| LEITE | `pesagens` | `PESO1..3` por ordenha |
| PESO + TIPOPESO | `pesos` com tipo | 0 rotina, 1/2 nascimento, 3 desmama, 4 aptidão, 5 parto, 6 entrada |
| GRUPOANIMAL (tipos 1, 3, 5, 6) + MOVGRUPOANIMAL | `lotes` + eventos `lote` | |
| DOENCAANIMAL + DOENCA, MAMITE | `doencas` | mastite com quartos e cultura |
| APLICACAOPRODUTO + PRODUTO | `aplicacoes` | `CARENCIA` → carência do leite; `CDDOENCAANIMAL` liga o tratamento à doença |
| PROTOCOLOIATF + PROTOCOLOIATFPRINCIPIOATIVO | `protocolos` | manejos por dia (`DIA`, TIPOMANEJOPROTOCOLOREP, produto) |
| PROGRAMACAOIATF + PROGRAMACAOIATFASSOCIACAO | `programacoes` | D0 = `DTIMPLANTE`, vacas associadas |
| NOTA*, MOVIMENTO, CONTAGERENCIAL, DFE*, XML_*, BANCO, PATRIMONIO, custos | não importados | financeiro fica fora |
| ANIMALINFO_* | não importados | resumos calculados pelo Ideagri; usados só para conferir |

Conferência com a Biboca: a situação reprodutiva (gestante, inseminada, vazia) e produtiva (lactação, seca) calculada pelo app bate com a do Ideagri (`ANIMALINFO_CADASTRO`) nas 496 fêmeas ativas: 269 vacas, 231 em lactação, 38 secas, 124 gestantes.

Teste com o backup real: `IDEAGRI_FBK=/caminho/dados.fbk npm test`. Para consultar o banco no Linux: `apt install firebird3.0-utils firebird3.0-server-core`, `gbak -c -user SYSDBA -fix_fss_metadata ISO8859_1 -fix_fss_data ISO8859_1 dados.fbk dados.fdb`, `isql-fb -ch UTF8`. Cada consulta mostra um erro de trigger (`SU$APPENDBLOBTOFILE`, função externa ausente) que pode ser ignorado.
