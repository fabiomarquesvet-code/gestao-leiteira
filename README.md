# Gestão Leiteira

App de gestão e controle zootécnico de rebanho leiteiro, feito para substituir o Prodap aos poucos: o backup do Prodap entra uma vez como carga inicial, e daí em diante os lançamentos de campo são feitos no app, inclusive sem internet no curral.

Escopo completo: [documento de escopo](https://claude.ai/artifact/9g2QwAMKfGK3sfBSnb1r56).

## Estado atual (esqueleto)

- App web instalável no celular (PWA), React + TypeScript + Vite.
- Banco local no aparelho (IndexedDB via Dexie), com fazendas, animais, eventos, lactações, pesagens de leite, pesos e aplicações.
- Situação de cada animal calculada a partir dos eventos (`src/dominio/situacao.ts`), com testes.
- Leitura do backup do Prodap (`.gb7`) no próprio aparelho (`src/importacao/gbak.ts` e `prodap.ts`), só com os dados de rebanho. O financeiro do Prodap não é importado.
- Telas: Fazendas (importar backup), Rebanho (contagem por categoria, busca), Ficha do animal (linha do tempo e lançamento de eventos) e Indicadores (rebanho, reprodução, leite, entradas e saídas, listas de manejo).

Conferência com a Fazenda Tres Filhas (backup de 26/11/2026): as contagens por categoria calculadas pelo app batem com as do Prodap (26 vacas em lactação gestantes, 19 em lactação vazias, 4 em lactação inseminadas, 13 secas gestantes, 8 novilhas gestantes, 11 novilhas inseminadas, 127 sêmens).

## Como rodar

```bash
npm install
npm run dev      # app em http://localhost:5173
npm test         # testes
npm run build    # versão de produção em dist/
```

## Importar um backup do Prodap

No app: Fazendas → Importar backup do Prodap (.gb7). Importar de novo a mesma fazenda substitui os dados dela. Backups nunca vão para o repositório (estão no `.gitignore`).

Testes com um backup real: `PRODAP_GB7=/caminho/faz00020.gb7 npm test`.

## Próximos passos

1. Controle leiteiro em lote, pesagens, aplicações e lançamento em lote (IATF).
2. Impressão das listas de manejo.
3. Leitura do backup do Ideagri (.fbk).
4. Login e sincronização com o Supabase; hospedagem no Netlify.

Mapa das tabelas do Prodap: [docs/prodap-tabelas.md](docs/prodap-tabelas.md).
