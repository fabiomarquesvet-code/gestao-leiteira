# Gestão Leiteira

App de gestão e controle zootécnico de rebanho leiteiro, feito para substituir o Prodap aos poucos: o backup do Prodap entra uma vez como carga inicial, e daí em diante os lançamentos de campo são feitos no app, inclusive sem internet no curral.

Escopo completo: [documento de escopo](https://claude.ai/artifact/9g2QwAMKfGK3sfBSnb1r56).

## Estado atual (esqueleto)

- App web instalável no celular (PWA), React + TypeScript + Vite.
- Banco local no aparelho (IndexedDB via Dexie), com fazendas, animais, eventos, lactações, pesagens de leite, pesos e aplicações.
- Situação de cada animal calculada a partir dos eventos (`src/dominio/situacao.ts`), com testes.
- Telas: Fazendas (importar carga), Rebanho (contagem por categoria, busca) e Ficha do animal (linha do tempo e lançamento de eventos).
- Conversor do backup do Prodap (`scripts/prodap/exportar.py`): restaura o `.gb7` e gera o JSON de carga.

Conferência com a Fazenda Tres Filhas (backup de 26/11/2026): as contagens por categoria calculadas pelo app batem com as do Prodap (26 vacas em lactação gestantes, 19 em lactação vazias, 4 em lactação inseminadas, 13 secas gestantes, 8 novilhas gestantes, 11 novilhas inseminadas, 127 sêmens).

## Como rodar

```bash
npm install
npm run dev      # app em http://localhost:5173
npm test         # testes
npm run build    # versão de produção em dist/
```

## Converter um backup do Prodap

```bash
sudo apt install firebird3.0-utils firebird3.0-server-core
pip install firebird-driver
python3 scripts/prodap/exportar.py faz00020.gb7 dados/tres-filhas.json
```

Depois, no app: Fazendas → Importar carga do Prodap (.json). Backups e cargas nunca vão para o repositório (estão no `.gitignore`).

## Próximos passos

1. Ler o `.gb7` direto no aparelho, aproveitando o leitor do artefato "Indicadores de Rebanho Prodap".
2. Painel de indicadores com as regras do artefato.
3. Controle leiteiro, pesagens, aplicações e listas de manejo.
4. Login e sincronização com o Supabase; hospedagem no Netlify.

Mapa das tabelas do Prodap: [docs/prodap-tabelas.md](docs/prodap-tabelas.md).
