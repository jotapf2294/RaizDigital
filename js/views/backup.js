import { DB, STORES } from '../db.js';
import { createBackup, parseBackup, restoreBackup } from '../backup.js';
import { escapeHTML, showToast } from '../utils.js';

const STORE_LABELS = {
  [STORES.META]: 'Configuração',
  [STORES.GARDENS]: 'Hortas',
  [STORES.BEDS]: 'Canteiros',
  [STORES.WIKI]: 'Wiki',
  [STORES.PLANTINGS]: 'Cultivos',
  [STORES.TASKS]: 'Tarefas',
  [STORES.INTERVENTIONS]: 'Intervenções',
  [STORES.HISTORY]: 'Histórico',
  [STORES.NOTES]: 'Caderno',
  [STORES.ATTACHMENTS]: 'Anexos'
};

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function storeSummary(counts) {
  return `<div class="backup-stores">${Object.values(STORES).map(name => `
    <div class="backup-store"><span>${escapeHTML(STORE_LABELS[name] || name)}</span><strong>${counts[name] || 0}</strong></div>
  `).join('')}</div>`;
}

function formatDate(value) {
  return new Date(value).toLocaleString('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export async function renderBackup(root) {
  let pendingRestore = null;
  let safetyBackup = null;
  let safetyDownloaded = false;
  const currentRecords = await DB.getAllStores(Object.values(STORES));
  const currentCounts = Object.fromEntries(Object.values(STORES).map(name => [name, currentRecords[name].length]));

  root.innerHTML = `
    <section class="backup-view">
      <div class="view-heading">
        <div><p class="eyebrow">PROTEÇÃO DOS TEUS DADOS</p><h2>Backups</h2><p class="muted">Exporta uma cópia completa ou recupera os teus dados a partir de um ficheiro.</p></div>
        <button class="button button-primary" type="button" data-action="export-backup">⬇ Exportar backup completo</button>
      </div>
      <aside class="backup-warning">
        <strong>O backup fica sob o teu controlo.</strong>
        <p>A aplicação guarda os dados neste dispositivo; não existe cópia automática na nuvem. Exporta regularmente e guarda o ficheiro JSON noutro local, como um disco externo ou serviço de armazenamento.</p>
      </aside>
      <article class="card backup-inventory">
        <div class="backup-section-heading"><div><p class="eyebrow">INCLUÍDO NO FICHEIRO</p><h3>Dados locais abrangidos</h3></div><span class="backup-count">${Object.values(currentCounts).reduce((total, count) => total + count, 0)} registos</span></div>
        ${storeSummary(currentCounts)}
        <p class="muted">Inclui anexos do Caderno em formato binário, dados da Wiki, hortas, canteiros, cultivos, tarefas, intervenções e histórico. O ficheiro contém uma assinatura SHA-256 para detetar alterações ou corrupção.</p>
      </article>
      <article class="card backup-restore">
        <div class="backup-section-heading"><div><p class="eyebrow">IMPORTAR / RESTAURAR</p><h3>Recuperar a partir de um backup</h3></div></div>
        <div class="backup-form">
          <label class="form-field"><span>Ficheiro de backup JSON</span><input id="backup-file" type="file" accept=".json,application/json"></label>
          <label class="form-field"><span>Como aplicar</span><select id="backup-mode">
            <option value="merge">Mesclar — importar e atualizar registos com o mesmo ID</option>
            <option value="replace">Substituir — deixar a aplicação igual ao backup</option>
          </select></label>
          <p class="backup-mode-help" id="backup-mode-help"></p>
          <button class="button button-secondary" type="button" data-action="validate-backup">Validar ficheiro</button>
          <p class="backup-status" id="backup-status" role="status" aria-live="polite">Escolhe um ficheiro JSON para verificar antes de importar.</p>
        </div>
        <section class="backup-preview" id="backup-preview" hidden>
          <div class="backup-section-heading"><div><p class="eyebrow">VALIDAÇÃO CONCLUÍDA</p><h3>Resumo do ficheiro</h3></div><span class="backup-integrity">✓ Integridade verificada</span></div>
          <p id="backup-metadata"></p>
          <div id="backup-import-counts"></div>
          <div class="backup-safety">
            <div><strong>Protege primeiro os dados que já estão neste dispositivo</strong><p class="muted">Descarrega e guarda esta cópia fora do dispositivo antes de continuar. Só então será possível aplicar o ficheiro selecionado.</p></div>
            <button class="button button-secondary" type="button" data-action="download-safety">⬇ Descarregar cópia atual</button>
            <label class="backup-confirm"><input id="backup-confirm-safety" type="checkbox" disabled> Já guardei a cópia atual noutro local</label>
            <button class="button button-primary" id="backup-apply" type="button" data-action="apply-backup" disabled>Aplicar backup</button>
          </div>
        </section>
      </article>
      <article class="card backup-guidance">
        <p class="eyebrow">BOAS PRÁTICAS</p>
        <h3>Para reduzir o risco de perda</h3>
        <p>Depois de alterações importantes, exporta um backup e mantém mais do que uma cópia em locais diferentes. Antes de substituir dados, a aplicação exige que descarregues uma cópia atual.</p>
        <p class="muted">A importação só começa depois da validação do formato, versão, estrutura, anexos e assinatura de integridade. O restauro é transacional: se falhar, a base de dados mantém o estado anterior.</p>
      </article>
    </section>
  `;

  const fileInput = root.querySelector('#backup-file');
  const modeSelect = root.querySelector('#backup-mode');
  const status = root.querySelector('#backup-status');
  const preview = root.querySelector('#backup-preview');
  const safetyConfirmation = root.querySelector('#backup-confirm-safety');
  const applyButton = root.querySelector('#backup-apply');
  const modeHelp = root.querySelector('#backup-mode-help');

  function setStatus(message, state = '') {
    status.textContent = message;
    status.className = `backup-status${state ? ` backup-status--${state}` : ''}`;
  }

  function updateModeHelp() {
    const replace = modeSelect.value === 'replace';
    modeHelp.textContent = replace
      ? 'Substituir apaga primeiro os dados locais e depois aplica o backup completo. A substituição só fica disponível depois de descarregares e confirmares uma cópia atual.'
      : 'Mesclar mantém os registos locais que não aparecem no ficheiro. Registos com o mesmo ID são atualizados com os dados do backup.';
    applyButton.textContent = replace ? 'Substituir dados pelo backup' : 'Mesclar backup';
  }

  function resetPreparedBackup() {
    pendingRestore = null;
    safetyBackup = null;
    safetyDownloaded = false;
    preview.hidden = true;
    safetyConfirmation.checked = false;
    safetyConfirmation.disabled = true;
    applyButton.disabled = true;
  }

  modeSelect.addEventListener('change', updateModeHelp);
  fileInput.addEventListener('change', () => {
    resetPreparedBackup();
    setStatus(fileInput.files.length ? 'Ficheiro selecionado. Valida-o para ver o resumo e preparar a proteção.' : 'Escolhe um ficheiro JSON para verificar antes de importar.');
  });

  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    switch (button.dataset.action) {
      case 'export-backup': {
        button.disabled = true;
        setStatus('A preparar o backup completo…');
        try {
          const backup = await createBackup();
          download(backup.blob, backup.fileName);
          setStatus(`Download iniciado: ${backup.fileName} · ${backup.totalRecords} registos · ${formatBytes(backup.blob.size)}. Confirma que guardaste o ficheiro.`, 'success');
          showToast('Backup completo preparado para descarregar');
        } catch (error) {
          console.error(error);
          setStatus(error instanceof Error ? error.message : 'Não foi possível criar o backup.', 'error');
        } finally {
          button.disabled = false;
        }
        break;
      }
      case 'validate-backup': {
        const file = fileInput.files[0];
        if (!file) {
          setStatus('Seleciona primeiro um ficheiro JSON.', 'error');
          break;
        }
        button.disabled = true;
        resetPreparedBackup();
        setStatus('A verificar formato, assinatura e conteúdo…');
        try {
          const validated = await parseBackup(await file.text());
          const safety = await createBackup();
          pendingRestore = validated;
          safetyBackup = safety;
          root.querySelector('#backup-metadata').textContent =
            `Criado em ${formatDate(validated.exportedAt)} · versão de dados ${validated.schemaVersion} · ${validated.totalRecords} registos no total.`;
          root.querySelector('#backup-import-counts').innerHTML = storeSummary(validated.storeCounts);
          preview.hidden = false;
          setStatus(`Ficheiro válido (${formatBytes(file.size)}). A cópia de segurança atual também está pronta.`, 'success');
        } catch (error) {
          console.error(error);
          setStatus(error instanceof Error ? error.message : 'Não foi possível validar o ficheiro.', 'error');
        } finally {
          button.disabled = false;
        }
        break;
      }
      case 'download-safety':
        if (!safetyBackup) break;
        download(safetyBackup.blob, safetyBackup.fileName);
        safetyDownloaded = true;
        safetyConfirmation.disabled = false;
        setStatus('Download da cópia atual iniciado. Guarda-o noutro local e confirma abaixo para prosseguir.', 'success');
        break;
      case 'apply-backup': {
        if (!pendingRestore || !safetyBackup || !safetyDownloaded || !safetyConfirmation.checked) {
          setStatus('Descarrega e confirma a cópia atual antes de aplicar o backup.', 'error');
          break;
        }
        const mode = modeSelect.value;
        if (mode === 'replace' && !confirm('Substituir todos os dados locais pelo conteúdo deste backup? A cópia atual já foi preparada e descarregada; confirma que a guardaste noutro local.')) break;
        button.disabled = true;
        try {
          await restoreBackup(pendingRestore, mode);
          setStatus(mode === 'replace'
            ? 'Restauro concluído. A aplicação vai atualizar para carregar todos os dados restaurados.'
            : 'Mesclagem concluída. A aplicação vai atualizar para carregar todos os dados importados.', 'success');
          showToast(mode === 'replace' ? 'Backup restaurado' : 'Backup mesclado');
          setTimeout(() => window.location.reload(), 1600);
        } catch (error) {
          console.error(error);
          const detail = error instanceof Error ? ` (${error.message})` : '';
          setStatus(`Não foi possível aplicar o backup. A transação foi cancelada e os dados atuais permanecem inalterados.${detail}`, 'error');
          button.disabled = false;
        }
        break;
      }
    }
  };
  root.onchange = event => {
    if (event.target === safetyConfirmation) applyButton.disabled = !safetyConfirmation.checked || !safetyDownloaded;
  };

  updateModeHelp();
}
