# 🌿 RaizDigital v2

**RaizDigital** é uma Progressive Web App (PWA)

A primeira instalação/abertura deve ser feita online para a aplicação guardar o shell e os recursos locais na cache do navegador. Depois de o Service Worker concluir a instalação, hortas, tarefas, Wiki, diário, colheitas, custos, backups e restantes dados locais continuam disponíveis sem rede ou em modo de voo. A previsão do Open-Meteo é a única funcionalidade que precisa de internet; quando offline, a última previsão guardada continua disponível.

![License](https://img.shields.io/badge/license-MIT-green)
![PWA](https://img.shields.io/badge/PWA-Ready-orange)
![Version](https://img.shields.io/badge/version-2.0.0-blue)

## 🚀 Funcionalidades Principais

### 🌱 Gestão da horta

Hortas, canteiros, cultivos, tarefas, regas, colheitas, inventário e rendimento.

### 📖 Wiki e caderno

Fichas botânicas, calendário lunar, diário de pragas e caderno com anexos.

### ⚙️ Configurações e dados

Os dados são mantidos localmente no navegador. A área **Backup** permite exportar JSON completo, opcionalmente protegido com AES-GCM e palavra-passe, e importar backups existentes. Backups JSON não encriptados da versão anterior continuam compatíveis.

Itens apagados vão para a **Lixeira**, onde podem ser restaurados durante 30 dias. A limpeza de itens expirados ocorre quando a aplicação inicia. O lembrete semanal de backup aparece na aplicação; notificações do navegador são opcionais e dependem de permissão e da aplicação estar aberta ou ativa.

O **Diário de pragas e doenças** guarda observações e fotografias localmente e inclui as imagens nos backups. Em **Tarefas**, podes pedir uma previsão local do Open-Meteo para cinco dias; a localização só é solicitada quando ativada, e as sugestões de rega exigem confirmação antes de alterar o planeamento.

**Colheitas** regista quantidades por planta e unidade, com totais separados para não somar medidas incompatíveis. O **Inventário**, acessível dentro de Hortas, acompanha sementes e materiais, limites de stock e validades. O **Diário da horta** reúne tarefas, colheitas, observações de pragas, intervenções e alterações ao solo numa cronologia; inclui filtros e permite registar pH, materiais e notas do solo. Estes dados também são incluídos nos backups e os registos apagados podem ser recuperados pela Lixeira.

Em **Hortas**, cada cultivo pode registar sementeira, germinação, transplante e previsão de colheita; a aplicação avisa quando a mesma família botânica está ativa ou foi cultivada nos últimos três anos no mesmo canteiro. O **Diário de água**, dentro de Hortas, separa litros de rega e milímetros de chuva, com totais dos últimos 30 dias e filtro por horta. Em **Rendimento**, podes registar despesas e atribuir um valor por unidade às colheitas para consultar receita, custos, saldo estimado e produção por canteiro. O Diário da horta inclui também rega, chuva e despesas. Os novos registos locais fazem parte dos backups completos e da Lixeira.

## 🛠️ Stack Tecnológica

- HTML, CSS e JavaScript moderno (ES modules), sem framework.
- IndexedDB para os dados locais.
- Service Worker para o funcionamento offline.
- Open-Meteo para a previsão meteorológica (opcional).
- Sem dependências de runtime.

## ▶️ Como executar localmente

A app usa ES modules, IndexedDB e Service Worker, por isso não abras o `index.html` diretamente por `file://`. Serve a pasta por HTTP:

```bash
npx serve .
# ou
python -m http.server 8080
```

Depois abre `http://localhost:8080`. O Service Worker só funciona em `localhost` ou HTTPS.

## 🧱 Estrutura

- `index.html` — shell da aplicação.
- `js/app.js` — navegação e arranque.
- `js/db.js` — IndexedDB, transações, lixeira e migrações.
- `js/legacy.js` — conversão de dados da versão antiga.
- `js/backup.js` — exportação, validação, encriptação e restauro.
- `js/views/` — uma vista por funcionalidade.
- `css/` — base, layout e componentes.
- `sw.js` — cache offline.
- `tests/` e `scripts/` — testes e verificações de manutenção.

## 🔐 Dados e privacidade

- Os dados ficam no dispositivo, em IndexedDB. Não há conta nem sincronização automática.
- O backup pode ser exportado em JSON ou protegido com palavra-passe (AES-GCM + PBKDF2).
- Na v1, zonas, cultivos e diário são convertidos para o modelo atual; os restantes dados antigos ficam preservados no arquivo `legacy`.
- A localização só é pedida quando ativada, e as coordenadas só são enviadas ao Open-Meteo quando se atualiza a previsão.

## 🧪 Verificação e testes

Requer Node.js 20 ou superior:

```bash
npm test
npm run check:modules
npm run check:sw
npm run check
```

`npm test` corre os testes com o test runner nativo do Node. `npm run check:modules` valida a sintaxe de todos os módulos. `npm run check:sw` confirma que o pré-cache do Service Worker contém exatamente os recursos ativos.

## 📦 Versões e compatibilidade

- Versão dos dados: `DB_VERSION` em `js/db.js` (atualmente 11).
- Cache offline: `CACHE_NAME` em `sw.js`.
- Backups do formato atual incluem versão, assinatura SHA-256 e validação por área de dados.
- Backups JSON da v1 são reconhecidos e convertidos durante a importação.
- É necessário um navegador com IndexedDB, ES modules, Service Worker e Web Crypto (para backups encriptados).

## 🤝 Contribuição

Mantém as alterações pequenas, corre `npm run check` antes de submeter e não introduzas dependências de runtime sem necessidade. Sobe `CACHE_NAME` em `sw.js` quando alterares recursos estáticos. Para alterações ao modelo de dados, atualiza `DB_VERSION`, as migrações e os testes de backup.

## 📄 Licença

MIT. Ver `LICENSE`.

