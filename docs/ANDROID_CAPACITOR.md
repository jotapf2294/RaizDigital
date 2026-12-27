# Android / Capacitor · Raiz Digital

## Arquitetura

A aplicação continua a ser a mesma PWA. O Capacitor só embrulha o conteúdo de `dist/` numa WebView Android.

- Web/browser: PWA normal, com Service Worker e instalação.
- Android: assets locais dentro do APK; o Service Worker é ignorado no nativo porque a app já é offline por natureza.
- Dexie.js/IndexedDB mantém-se igual dentro da WebView. Não há troca de base de dados.

## Comandos

```powershell
npm install
npm run build
npx cap sync android
npx cap open android
```

Ou:

```powershell
npm run cap:android
```

Para gerar um APK de debug:

```powershell
cd android
.\gradlew.bat assembleDebug
```

APK esperado:

`android\app\build\outputs\apk\debug\app-debug.apk`

## Configuração

`capacitor.config.ts`:

- `appId`: `pt.raizdigital.app`
- `appName`: `Raiz Digital`
- `webDir`: `dist`
- `androidScheme`: `https`

## Permissões Android

O manifesto gerado inclui apenas:

- `android.permission.INTERNET` — necessário para a WebView e para o plugin de partilha.
- `FileProvider` do Capacitor para partilhar ficheiros da cache.

Não são necessárias permissões de armazenamento para este adaptador:

- o backup é escrito em `Directory.Documents` (espaço privado da app) ou `Directory.Cache` para partilha;
- a partilha usa o `FileProvider` do Capacitor;
- a importação usa o seletor de ficheiros da WebView.

Se no futuro se quiser gravar em `Downloads` públicos, usar MediaStore/scoped storage em vez de `READ/WRITE_EXTERNAL_STORAGE`.

## Adaptador de transferência

`src/platform/backup-transfer.ts`:

- Browser: descarga por âncora ou Web Share API, quando suportada.
- Android: `@capacitor/filesystem` + `@capacitor/share`.
  - `save`: grava em `Documents/RaizDigital/backups`.
  - `share`: grava em `Cache/RaizDigital/backups` e abre a folha de partilha.
- Importação: lê `File` pelo seletor nativo da WebView.

## Offline e dados

- O Service Worker não é registado no nativo (`Capacitor.isNativePlatform()`).
- No browser, o Service Worker mantém-se.
- Os dados Dexie ficam no armazenamento da WebView.
- Limpar os dados da app ou desinstalar apaga a base local: fazer backup antes.
- O modo avião deve ser testado depois de abrir a app uma vez.

## Checklist rápido no telemóvel

- [ ] Instalar o APK de debug.
- [ ] Abrir a app e confirmar que o tema OLED carrega.
- [ ] Criar uma horta, um canteiro e uma planta (Wiki e livre).
- [ ] Registar rega e adubação; confirmar notas visíveis.
- [ ] Ativar modo avião e reabrir a app.
- [ ] Confirmar que dados e navegação continuam offline.
- [ ] Fechar e reabrir: os dados persistem.
- [ ] Exportar backup em ZIP pelo botão de descarregar.
- [ ] Exportar novamente e confirmar a folha de partilha Android.
- [ ] Importar o ZIP exportado e validar a pré-visualização.
- [ ] Testar restauro em Merge e Substituir.
- [ ] Confirmar que a Wiki pagina e os filtros funcionam.
- [ ] Testar upload de uma foto no diário de planta.
- [ ] Confirmar que a app não pede permissões de armazenamento.
- [ ] Testar rotação e ecrã pequeno.
