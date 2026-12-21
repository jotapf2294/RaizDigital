# 🌿 Raiz Digital

PWA local-first para gestão de hortas, com uma interface inspirada na organização por espaços e canais do Discord.

## Stack

- Vite + React + TypeScript
- Tailwind CSS
- IndexedDB através de Dexie.js
- Service Worker com `vite-plugin-pwa`

Não há dependência de rede em runtime. A aplicação funciona offline depois da primeira instalação.

## Comandos

```bash
npm install
npm run dev        # desenvolvimento
npm run build      # typecheck + build de produção
npm test           # testes Dexie/IndexedDB com fake-indexeddb
npm run verify:offline
npm run preview    # serve o build para testar o Service Worker
```

Requer Node.js 20+.

## Estrutura

```text
src/
  backup/          exportação, validação e restauro JSON
  db/              Dexie, esquema, migrações e armazenamento persistente
  domain/          entidades, IDs UUIDv7, códigos, pesquisa e utilitários
  media/           blobs, hash e metadados de anexos
  repositories/    repositório base, outbox e repositórios por agregado
  sw/              Service Worker e registo da PWA
  ui/              shell Discord-like, componentes, hooks e vistas
tests/             verificação CRUD, pesquisa, soft-delete e outbox
```

## Modelo local

Todas as entidades guardam:

- `id` UUIDv7 gerado no cliente;
- `createdAt` e `updatedAt` em ISO-8601;
- `deletedAt` para soft delete.

As tabelas Dexie são: `hortas`, `canteiros`, `plantas_instancias`, `eventos_rega`, `eventos_adubacao`, `diarios_campo`, `wiki_plantas`, `wiki_revisoes`, `caderno_pastas`, `caderno_docs`, `caderno_revisoes`, `anexos_media`, `outbox` e `backups_log`.

Os anexos são guardados como `Blob` em `anexos_media`. O backup JSON codifica esses blobs em base64 e valida a integridade com SHA-256.

## Pesquisa local

`wiki_plantas.searchTokens` e `caderno_docs.searchTokens` são índices Dexie `multiEntry`. Os tokens são normalizados (minúsculas, sem acentos, stopwords removidas) e a pesquisa usa prefixos, por exemplo `tom` encontra `tomate`.

## Migrações e outbox

- O esquema é versionado em `src/db/migrations.ts`.
- Cada escrita de domínio e o evento correspondente em `outbox` acontecem na mesma transação Dexie.
- Tipos de evento: `created`, `updated`, `deleted`, `restored`.
- A outbox pode ser lida e processada localmente, sem rede.

## Armazenamento e quotas

A aplicação pede `navigator.storage.persist()` quando possível e mostra uso/quota em Backup. Erros de quota ao guardar anexos são convertidos numa mensagem com os valores disponíveis. O backup continua a ser a proteção principal contra limpeza do navegador.

## Teste offline

`tests/phase1.test.ts` corre contra `fake-indexeddb` e cobre:

- criação do esquema e índices;
- CRUD de hortas, canteiros e plantas;
- pesquisa por prefixo na Wiki e no Caderno;
- revisões de Wiki e Caderno;
- soft delete;
- leitura e processamento da outbox sem rede;
- rollback do domínio quando a escrita da outbox falha;
- exportação/restauro de backup com Blobs e rejeição de checksum inválido.

Para testar o Service Worker no browser:

```bash
npm run build
npm run preview
```

Abre a app, espera pela instalação do Service Worker e desliga a rede. A navegação deve continuar a funcionar a partir do pré-cache.
