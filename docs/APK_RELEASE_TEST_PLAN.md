# 📋 Plano de Testes QA — APK de Release «Raiz Digital»

**Objetivo:** Validar o `app-release.apk` assinado antes de arquivar uma versão na Play Store / distribuir internamente.

**Aplicação:** Raiz Digital (PWA local-first)  
**Pacote Android:** `pt.raizdigital.app`  
**Plataforma:** Capacitor 7 + Android WebView + Dexie.js (IndexedDB)  
**Ambiente de teste:** Dispositivo físico Android (recomendado API 33+) ou Emulador  
**Ferramentas:** `adb`, `keytool`, `jarsigner`, `apksigner`, Android Studio Logcat

---

## 🗂️ Estrutura de Testes

| ID | Módulo | Descrição | Critério de Aceitação |
|----|--------|-----------|----------------------|
| TC-01 | Instalação limpa | Instalar `app-release.apk` em dispositivo sem versão anterior | App instalada, ícone na launcher, arranque bem-sucedido |
| TC-02 | Modo avião | Arranque sem ligação de rede (modo avião) | Ecrã inicial carrega, Service Worker ativo (se aplicável) |
| TC-03 | Persistência Dexie | Criar dados → fechar processo → reabrir → dados intactos | Hortas, plantas, notas do Caderno, outbox persistem |
| TC-04 | Atualização por cima | Instalar `v1.0.0` → criar dados → instalar `v1.0.1` por cima (mesma keystore, `versionCode` incrementado) | Sem perda de registos, anexos ou itens de `outbox` |
| TC-05 | Export Backup | Exportar ZIP via `@capacitor/filesystem` | Ficheiro ZIP válido criado na pasta Documents/backups |
| TC-06 | Share Backup | Partilhar ZIP via `@capacitor/share` | Dialog de partilha abre; cancelamento tratado |
| TC-07 | Import Backup | Importar ZIP previamente exportado | Dados restaurados corretamente no IndexedDB |
| TC-08 | Ficheiro corrompido | Tentar importar ZIP inválido / corrompido | Erro tratado graciosamente, sem crash, dados existentes intactos |

---

## 📜 Scripts de Validação

Localização: `scripts/test-apk-release.ps1` (PowerShell, Windows)  
Execução prévia: instalar [Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools) e adicionar `adb` ao PATH.

### Pré-requisitos

```powershell
# Verificar dispositivos conectados
adb devices

# Verificar versão do APK (opcional, requer aapt)
aapt dump badging android\app\build\outputs\apk\release\app-release.apk | Select-String "package:|versionCode|versionName"
```

---

## 🔬 TC-01 — Instalação Limpa (Clean Install)

### Passos
1. Desinstalar versão anterior (se existir):
   ```powershell
   adb uninstall pt.raizdigital.app
   ```
2. Instalar o APK de release:
   ```powershell
   adb install -r -d android\app\build\outputs\apk\release\app-release.apk
   ```
3. Abrir a aplicação:
   ```powershell
   adb shell am start -n pt.raizdigital.app/.MainActivity
   ```
4. Verificar que o ecrã inicial («Início») carrega sem erros.

### Verificações
- [ ] Ícone `Raiz Digital` visível na launcher
- [ ] Sem tela branca/erro de WebView
- [ ] Logcat sem erros críticos (`E/`, `F/`)

### Logs a inspecionar
```powershell
adb logcat -d | Select-String "Capacitor|Dexie|Chromium|WebView|pt.raizdigital" | Tail -n 50
```

---

## 🔬 TC-02 — Arranque em Modo Avião

### Passos
1. Ativar modo avião no dispositivo:
   ```powershell
   adb shell svc data disable
   adb shell svc wifi disable
   ```
2. Forçar parada da app e reabrir:
   ```powershell
   adb shell am force-stop pt.raizdigital.app
   adb shell am start -n pt.raizdigital.app/.MainActivity
   ```
3. Verificar que a app carrega (PWA local-first, sem dependência de rede).
4. Reativar rede após teste:
   ```powershell
   adb shell svc data enable
   adb shell svc wifi enable
   ```

### Verificações
- [ ] App arranca sem rede
- [ ] Sem erros de rede no logcat
- [ ] Service Worker (se presente) serve do cache

---

## 🔬 TC-03 — Persistência Dexie / IndexedDB

### Passos
1. Abrir a app e criar dados de teste:
   - 1 Horta (ex.: «Horta Teste QA»)
   - 1 Planta (ex.: «Tomate QA», família Solanaceae)
   - 1 Nota do Caderno (ex.: «Nota persistência QA»)
2. Forçar parada do processo Android:
   ```powershell
   adb shell am force-stop pt.raizdigital.app
   ```
3. Reabrir a aplicação:
   ```powershell
   adb shell am start -n pt.raizdigital.app/.MainActivity
   ```
4. Navegar para Hortas, Wiki e Caderno e verificar que os dados criados estão presentes.

### Verificações
- [ ] Horta «Horta Teste QA» listada
- [ ] Planta «Tomate QA» listada na Wiki
- [ ] Nota «Nota persistência QA» listada no Caderno
- [ ] Nenhum dado perdido após `force-stop`

### Logs a inspecionar
```powershell
adb logcat -d | Select-String "Dexie|IndexedDB|deleteHortaBranch|saveWithRevision"
```

---

## 🔬 TC-04 — Atualização por cima (Update Over Existing)

### Passos
1. Instalar versão anterior (`v1.0.0`, `versionCode` 1):
   ```powershell
   adb install -r app-release-v1.0.0.apk
   ```
2. Criar dados de atualização:
   - 2 Hortas
   - 3 Plantas (incluindo anexos, se aplicável)
   - 3 Notas do Caderno
   - Criar um item de `outbox` pendente (ex.: iniciar backup/export sem concluir, ou aguardar sincronização pendente)
3. Instalar nova versão por cima (`v1.0.1`, `versionCode` 2, **mesma keystore**):
   ```powershell
   adb install -r app-release-v1.0.1.apk
   ```
   > ⚠️ Se a keystore for diferente, o Android rejeitará com `INSTALL_FAILED_UPDATE_INCOMPATIBLE`.
4. Abrir a aplicação e verificar:
   - Todas as hortas, plantas e notas estão presentes
   - Anexos (imagens/PDFs) ainda acessíveis
   - Itens de `outbox` pendentes ainda existem

### Verificações
- [ ] Sem erro de assinatura na instalação
- [ ] Contagem de registos igual antes e depois da atualização
- [ ] Anexos não corrompidos
- [ ] Itens de `outbox` não perdidos

### Verificação programática (via adb shell, se necessário)
```powershell
# Contar registos via Dexie não é direto via adb; validar via UI da app
adb shell am start -n pt.raizdigital.app/.MainActivity
# Navegar manualmente e confirmar contagens
```

---

## 🔬 TC-05 — Exportação de Backup ZIP (@capacitor/filesystem)

### Passos
1. Abrir a app → Backup → «Exportar Backup».
2. Verificar toast de sucesso («Backup exportado com sucesso»).
3. Verificar ficheiro no dispositivo:
   ```powershell
   adb shell ls -la /data/user/0/pt.raizdigital.app/files/Documents/backups/
   # ou, dependendo do Android version:
   adb shell ls -la /storage/emulated/0/Android/data/pt.raizdigital.app/files/Documents/backups/
   ```

### Verificações
- [ ] Ficheiro `.zip` criado com nome `raiz-digital-backup-YYYY-MM-DD.zip`
- [ ] Tamanho do ficheiro > 0
- [ ] Toast de sucesso apresentado

### Logs a inspecionar
```powershell
adb logcat -d | Select-String "Filesystem|backup|export|zip"
```

---

## 🔬 TC-06 — Partilha de Backup (@capacitor/share) e Cancelamento

### Passos
1. Exportar backup primeiro (TC-05).
2. Clicar em «Partilhar Backup» (se disponível na UI) ou acionar o fluxo de share do ficheiro ZIP.
3. No dialog de partilha do Android, **cancelar** (pressionar «Voltar» ou «Cancelar»).
4. Verificar que a app retorna ao ecrã anterior sem erro.

### Verificações
- [ ] Dialog de partilha abre
- [ ] Cancelamento não causa crash
- [ ] App volta ao estado anterior ao share

---

## 🔬 TC-07 — Importação de Backup ZIP

### Passos
1. Exportar um backup (TC-05).
2. Criar dados adicionais na app (para diferenciar estado antes/depois).
3. Clicar em «Importar Backup» e selecionar o ZIP exportado.
4. Verificar toast de sucesso.
5. Verificar que os dados do backup foram restaurados (hortas, plantas, notas do momento da exportação).

### Verificações
- [ ] Importação concluída com sucesso
- [ ] Dados do backup presentes na app
- [ ] Não há duplicação indevida de registos (se aplicável)

---

## 🔬 TC-08 — Ficheiro Corrompido / Inválido

### Passos
1. Criar um ficheiro com extensão `.zip` mas conteúdo inválido (ex.: texto simples renomeado):
   ```powershell
   echo "isto nao e um zip valido" > /tmp/corrupto.zip
   adb push /tmp/corrupto.zip /sdcard/Download/corrupto.zip
   ```
2. Tentar importar este ficheiro na app.
3. Verificar que a app apresenta erro gracioso («O ficheiro de backup é inválido») e **não crasha**.

### Verificações
- [ ] App não fecha inesperadamente
- [ ] Mensagem de erro apresentada ao utilizador
- [ ] Dados existentes na app permanecem intactos

---

## ✅ Checklist de Aprovação / Rejeição

| # | Item | Status | Comentário |
|---|------|--------|------------|
| 1 | Instalação limpa do `app-release.apk` bem-sucedida | ☐ | |
| 2 | Arranque em modo avião (sem rede) | ☐ | |
| 3 | Persistência Dexie/IndexedDB após `force-stop` | ☐ | |
| 4 | Atualização por cima (mesma keystore, `versionCode` +1) | ☐ | |
| 5 | Sem perda de registos, anexos ou `outbox` na atualização | ☐ | |
| 6 | Export ZIP via `@capacitor/filesystem` | ☐ | |
| 7 | Partilha ZIP via `@capacitor/share` | ☐ | |
| 8 | Cancelamento do utilizador no share tratado | ☐ | |
| 9 | Import ZIP restaura dados corretamente | ☐ | |
| 10 | Ficheiro corrompido não causa crash | ☐ | |

**Resultado final:**  
☐ **APROVADO** — Pode arquivar versão e publicar  
☐ **REJEITADO** — Corrigir falhas e repetir testes

---

## 🪵 Pontos de Log a Inspecionar em Caso de Falha

### Comando geral
```powershell
# Capturar logcat completo para ficheiro
adb logcat -d > logs\apk-test-$(Get-Date -Format "yyyyMMdd-HHmmss").txt

# Filtrar por erros críticos
adb logcat -d | Select-String -Pattern "E/|F/|AndroidRuntime|Capacitor|Dexie|Exception|Error"
```

### Tags e padrões relevantes

| Tag / Padrão | O que indica |
|--------------|--------------|
| `E/AndroidRuntime` | Crash nativo / Java da aplicação |
| `E/Capacitor` | Erro de plugin Capacitor (Filesystem, Share) |
| `E/Dexie` | Erro de base de dados IndexedDB |
| `E/chromium` / `E/WebView` | Erro do WebView Android (PWA) |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Keystore diferente entre versões |
| `E/fflate` | Erro de compactação/descompactação ZIP |
| `W/` | Avisos (não bloqueantes, mas a revisar) |

### Exemplo de filtro por sessão de teste
```powershell
# Limpar log antes do teste
adb logcat -c

# Executar o teste manualmente na app...

# Capturar apenas erros do teste
adb logcat -d | Select-String "E/" | Tail -n 30
```

---

## 📦 Comandos Rápidos (Resumo)

```powershell
# 1. Ver dispositivos
adb devices

# 2. Desinstalar versão anterior
adb uninstall pt.raizdigital.app

# 3. Instalar release
adb install -r -d android\app\build\outputs\apk\release\app-release.apk

# 4. Abrir app
adb shell am start -n pt.raizdigital.app/.MainActivity

# 5. Forçar parada (teste de persistência)
adb shell am force-stop pt.raizdigital.app

# 6. Modo avião (sem rede)
adb shell svc data disable
adb shell svc wifi disable

# 7. Capturar logs
adb logcat -d > logs\teste-apk.txt

# 8. Ver ficheiros de backup no dispositivo
adb shell ls /data/user/0/pt.raizdigital.app/files/Documents/backups/
```

---

**Notas:**
- Nunca arquive uma versão se qualquer item do checklist estiver em **REJEITADO**.
- Sempre use a **mesma keystore** para atualizações; caso contrário, o Android bloqueia a instalação por cima.
- O Dexie/IndexedDB armazena dados no WebView do Android; `force-stop` não apaga os dados, mas `desinstalar a app` sim.
