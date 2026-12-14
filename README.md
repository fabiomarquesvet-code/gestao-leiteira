# Gestão Leiteira

App de gestão e controle zootécnico de rebanho leiteiro, feito para substituir o Prodap aos poucos: o backup do Prodap entra uma vez como carga inicial, e daí em diante os lançamentos de campo são feitos no app, inclusive sem internet no curral.

Escopo completo: [documento de escopo](https://claude.ai/artifact/9g2QwAMKfGK3sfBSnb1r56).

## Estado atual

- App web instalável no celular (PWA), React + TypeScript + Vite.
- Banco local no aparelho (IndexedDB via Dexie), com fazendas, animais, eventos, lactações, pesagens de leite, pesos e aplicações.
- Situação de cada animal calculada a partir dos eventos (`src/dominio/situacao.ts`), com testes.
- Leitura do backup do Prodap (`.gb7`) e do Ideagri (`.fbk`) no próprio aparelho (`src/importacao/gbak.ts`, `prodap.ts` e `ideagri.ts`), só com os dados de rebanho. O financeiro não é importado.
- Telas:
  - Fazendas: importar backup.
  - Rebanho: contagem por categoria e busca.
  - Ficha do animal: linha do tempo; lançamento de IA (IATF ou cio), toque, parto completo (facilidade, crias com cadastro, natimorto, colostro), aborto, secagem com motivo, troca de lote, indução; pesagem com tipo e GMD; doenças com desfecho e aplicações com carência; baixa com motivo padronizado.
  - Lançar: o mesmo evento para várias vacas de uma vez (IA/IATF, toque, secagem, aplicação, troca de lote, pesagem, controle leiteiro), por brinco, lote inteiro ou vacas de uma IATF.
  - Manejo: agenda de BST, IATF (protocolos, programações, agenda e resultado), carência e doenças, crescimento de bezerras e novilhas, lotes e parâmetros da fazenda.
  - Indicadores: rebanho, reprodução (inclui IEP previsto, aptas e atrasadas, perdas de prenhez, concepção por DPP, IATF x cio, inseminador e touro), leite (inclui persistência), entradas e saídas por motivo, listas de manejo.

Conferência com o Ideagri (Fazenda Biboca, backup de 14/12/2026): a situação das 496 fêmeas ativas bate 100% com a do Ideagri (269 vacas, 231 em lactação, 124 gestantes). Detalhes em [docs/ideagri-tabelas.md](docs/ideagri-tabelas.md).

Conferência com a Fazenda Tres Filhas (backup de 26/11/2026): as contagens por categoria calculadas pelo app batem com as do Prodap (26 vacas em lactação gestantes, 19 em lactação vazias, 4 em lactação inseminadas, 13 secas gestantes, 8 novilhas gestantes, 11 novilhas inseminadas, 127 sêmens).

## Como rodar

```bash
npm install
npm run dev      # app em http://localhost:5173
npm test         # testes
npm run build    # versão de produção em dist/
```

## Importar um backup do Prodap ou do Ideagri

No app: Fazendas → Importar backup do Prodap (.gb7) ou do Ideagri (.fbk). Importar de novo a mesma fazenda substitui os dados dela. Backups nunca vão para o repositório (estão no `.gitignore`).

Testes com um backup real: `PRODAP_GB7=/caminho/faz00020.gb7 npm test` ou `IDEAGRI_FBK=/caminho/dados.fbk npm test`.

## Próximos passos

1. Impressão das listas de manejo.
2. Login e sincronização com o Supabase; hospedagem no Netlify.
3. Depois da nuvem: mastite e qualidade do leite do tanque; integrações (SenseHub, ordenha).

Mapa das tabelas do Prodap: [docs/prodap-tabelas.md](docs/prodap-tabelas.md).
