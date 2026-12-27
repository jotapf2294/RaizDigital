# 🌿 Raiz Digital

PWA local-first para gestão de hortas, com uma interface inspirada na organização por espaços e canais do Discord.

## Stack

- Vite + React + TypeScript
- Tailwind CSS
- IndexedDB através de Dexie.js
- Service Worker com `vite-plugin-pwa`

Não há dependência de rede em runtime. A aplicação funciona offline depois da primeira instalação.

## Fase 2

- Tema OLED escuro por defeito e alvos de toque grandes.
- Drawer de canais fixo no desktop (pode ser escondido) e deslizante em mobile.
- Quatro canais principais: Início, Hortas, Wiki e Caderno.
- Bottom navigation em mobile.
- Drawer de utilidades com armazenamento usado/quota, persistência, contador da outbox e atalho de pesquisa.
- Pesquisa global em Hortas, Wiki e Caderno (`Ctrl/Cmd+K`).
- Aviso discreto quando o App Shell fica disponível offline ou há uma atualização.
- Seed idempotente com Horta Principal, Estufa e Varanda para testar navegação offline.

## Fase 3

- Wiki botânica com CRUD, duplicação, soft-delete e histórico de revisões com diff.
- Campos de fase lunar, adubação, germinação, dias até colheita, companheirismo e pragas.
- Templates de ficha, filtros multi-critério e export/import parcial JSON/CSV.
- Caderno com editor Markdown, pré-visualização, checklists, tabelas e callouts.
- Pastas, tags, favoritos, documentos fixados e histórico de revisões.
- Ligações internas `[[Planta]]` e `#Horta`.
- Anexos locais de PDFs e imagens; imagens comprimidas via Canvas com thumbnail guardada em `anexos_media`.
- Validação Zod nos repositórios e escrita atómica de domínio + outbox.

## Fase 5

- Cálculo lunar local determinístico: fase, dia do ciclo, iluminação e próxima lua nova/cheia.
- Janela de trabalho por fase, com ações favorecidas e a evitar.
- Motor de matching que cruza fase lunar, categorias/tags da Wiki, plantas ativas e estado das hortas.
- Feed Início com cards acionáveis: concluir rega/adubação ou marcar dicas Wiki como vistas.
- Adiamento e conclusão de cards persistidos em IndexedDB (`meta`) com evento na `outbox`.
- Explicação do motivo de cada sugestão.

## Shell de uso diário

- Command Palette com `Ctrl/Cmd+K` e botão na barra: hortas, canteiros, plantas da Wiki, documentos do Caderno e ações rápidas (regar, backup, nova nota).
- Navegação por teclado com `↑`/`↓`, `Enter`, `Esc` e atributos ARIA de combobox/listbox.
- Menções e ligações internas `[[Planta]]`, `#canteiro` e `@tarefa` com pré-visualização em drawer.
- Histórico de navegação com voltar/avançar.
- Swipe horizontal nos cards de tarefas para concluir ou adiar, mantendo os botões acessíveis.
- Drawer móvel e navegação sem desmontar a vista nem perder o scroll.
- Barra lateral de canais pode ser escondida no desktop; a preferência fica guardada localmente.
- Feedback tátil leve quando o dispositivo suporta `navigator.vibrate`.
- Wiki e Caderno com master-detail responsivo: lista em mobile e painel de detalhe com separadores no desktop.

## Calendário lunar refinado

- Astronomia local determinística: fase, iluminação, idade, declinação, tendência ascendente/descendente e nodo mais próximo.
- Alertas aproximados de eclipse e janelas neutras configuráveis em torno da lua nova/cheia.
- Presets de regras: biodinâmica clássica ou tradição popular local, com margem de dias ajustável.
- Agenda explicada com “Fazer hoje”, “Evitar hoje” e “Próximas 72h”, cruzando Wiki, categorias/tags e instâncias das Hortas.
- Componente compacto `LunarCompact` no Início, com controlo de regras e janela de trabalho.
- As regras são guardadas em `meta` e entram nos backups.

## Fase 6

- Backup em ZIP com `backup.json` normalizado e pasta `media/` para Blobs.
- Manifesto com `schemaVersion`, `exportedAt`, contagens por tabela, checksums SHA-256 por tabela e checksum global.
- Validação de integridade antes de qualquer escrita.
- Pré-visualização do backup na UI.
- Restauro em modo **Substituir tudo** ou **Merge seguro** por chave primária + `updatedAt`.
- Download direto do ZIP e partilha via Web Share API quando disponível.
- Registo de snapshots em `backups_log`.
- Compatibilidade de importação com backups JSON anteriores.
- Checklist manual em `docs/MANUAL_OFFLINE_CHECKLIST.md`.

## Seed da Wiki

`src/db/seed.ts` mantém um pack idempotente de fichas botânicas e templates.

- **Pack Inicial**: 13 espécies representativas + templates.
- **Pack Completo**: 24 espécies cobrindo fruteiras, citrinos, hortícolas, aromáticas, medicinais, leguminosas de cobertura, trepadeiras e fungos.
- IDs determinísticos derivados do slug, sem duplicar ao reabrir.
- Cada ficha inclui fases lunares de sementeira, poda e colheita, luz, solo/pH, rega, adubação orgânica/mineral, companheirismo, pragas e tags.
- `updateUnedited` atualiza apenas registos não editados (por `editedManually`/`updatedAt`).
- `force` repõe registos mesmo que tenham sido editados.
- O estado do pack e a versão dos templates ficam em `meta`.

```ts
await seedWikiPack(db, repos, { pack: 'completo', updateUnedited: true });
```

## Dataset ibérico · Lotes 1–4

- 132 espécies: `wiki-iberia-batch1.json` (1–33), `wiki-iberia-batch2.json` (34–66), `wiki-iberia-batch3.json` (67–99) e `wiki-iberia-batch4.json` (100–132).
- O Lote 4 acrescenta 33 legumes, hortícolas, aromáticas e frutos comuns em Portugal.
- Campos completos em PT-PT: clima ibérico, épocas, fases lunares, solo/pH, rega, adubação, espaçamento, germinação, colheita, companheirismo, pragas e fonte de referência.
- `seedIberianBatch1()`, `seedIberianBatch2()`, `seedIberianBatch3()` e `seedIberianBatch4()` mapeiam os datasets para `WikiPlanta` com IDs determinísticos.
- O dataset original completo fica também em `meta`.
- Registos já editados manualmente não são substituídos sem `force`.
- A integração é idempotente e corre no arranque da app.

## Guias oficiais no Caderno

- 28 guias de agricultura, solo, rega, proteção integrada, poda, citrinos, olival, vinha, montado, pós-colheita, segurança alimentar, resíduos, cultivo protegido, seca, frutos secos, pragas das couves, invasoras e segurança com máquinas.
- Guardados na pasta **Guias Oficiais** do Caderno.
- Cada guia inclui síntese operacional em PT-PT e fonte institucional (DGADR, INIAV, GPP, APA, ICNF, MAPA, FAO, EEA, IPMA ou Comissão Europeia).
- O seed é idempotente e pode ser reposto com `force`.

## Hortas avançadas

- CRUD de hortas, canteiros/vasos e plantas ligadas à Wiki ou livres.
- Cálculo puro de atraso de rega com frequência fixa, estação e chuva.
- Rega em lote por horta ou canteiro numa única transação Dexie + outbox.
- Planos de adubação com tipo, dose, intervalo, próxima data, aplicação e histórico.
- Diário por planta com colheitas, pragas/tratamentos e fotografias comprimidas.

## Android / Capacitor

- Configuração em `capacitor.config.ts`.
- Plataforma Android em `android/`.
- Transferência/partilha nativa em `src/platform/backup-transfer.ts`.
- Guia completo e checklist: `docs/ANDROID_CAPACITOR.md`.

```powershell
npm run cap:android
```

Requer Android Studio + Android SDK. O Dexie/IndexedDB mantém-se intacto na WebView.

## Comandos

```bash
npm install
npm run dev             # desenvolvimento
npm run build           # typecheck + build de produção
npm run typecheck       # só a verificação de tipos
npm test                # testes Dexie/IndexedDB com fake-indexeddb
npm run test:watch      # testes em modo watch
npm run verify:offline  # build + testes (verificação completa offline)
npm run preview         # serve o build para testar o Service Worker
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
docs/              checklist manual de validação offline
tests/             verificação CRUD, pesquisa, soft-delete, outbox e backup
```

## Modelo local

Todas as entidades guardam:

- `id` UUIDv7 gerado no cliente;
- `createdAt` e `updatedAt` em ISO-8601;
- `deletedAt` para soft delete.

As tabelas Dexie são: `hortas`, `canteiros`, `plantas_instancias`, `eventos_rega`, `eventos_adubacao`, `diarios_campo`, `wiki_plantas`, `wiki_revisoes`, `caderno_pastas`, `caderno_docs`, `caderno_revisoes`, `anexos_media`, `outbox`, `backups_log` e `meta`.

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

`tests/phase1.test.ts` e `tests/phase3.test.ts` correm contra `fake-indexeddb` e cobrem:

- criação do esquema e índices;
- CRUD de hortas, canteiros e plantas;
- pesquisa por prefixo na Wiki e no Caderno;
- revisões de Wiki e Caderno;
- soft delete;
- leitura e processamento da outbox sem rede;
- rollback do domínio quando a escrita da outbox falha;
- exportação/restauro de backup com Blobs e rejeição de checksum inválido;
- validação Zod e migração Dexie v2 → v3;
- filtros multi-critério, duplicação e histórico com snapshot;
- export/import parcial JSON/CSV;
- ligações internas, destaque de termos e anexos guardados como Blob;
- histórico de navegação com ida, volta, avanço e truncamento do ramo futuro;
- fases lunares com datas de referência, tendência ascendente/descendente, nodos e alertas de eclipse;
- presets de regras lunares e margem configurável;
- agenda explicada de Fazer/Evitar/Próximas 72h cruzada com Wiki e Hortas;
- matching de dicas Wiki/Hortas, motivos explicados e adiamento de cards;
- ações de cards persistidas em `meta` e na outbox;
- backup ZIP com media, checksums e restauro;
- rollback quando o ZIP ou o import falham a meio;
- conflitos de merge por `updatedAt`;
- Wiki com mais de 1.000 plantas;
- idempotência do seed, Pack Inicial/Completo e atualização sem tocar em fichas editadas;
- integração idempotente dos lotes ibéricos e reposição forçada;
- cálculo de atraso de rega e ajuste por estação/chuva;
- rega em lote transacional com rollback;
- aplicação de planos de adubação e diário por planta.

Para testar o Service Worker no browser:

```bash
npm run build
npm run preview
```

Abre a app, espera pela instalação do Service Worker e desliga a rede. A navegação deve continuar a funcionar a partir do pré-cache.
