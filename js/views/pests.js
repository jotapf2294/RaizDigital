import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const MAX_PHOTOS = 5;
const MAX_PHOTO_SIZE = 8 * 1024 * 1024;

function todayValue() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function formatDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
}

export async function renderPestJournal(root) {
  let entries;
  try {
    entries = await DB.getAll(STORES.PEST_LOGS);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar o diário</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    return;
  }

  const photoUrls = [];
  function render() {
    photoUrls.forEach(url => URL.revokeObjectURL(url));
    photoUrls.length = 0;
    const sorted = [...entries].sort((a, b) => String(b.detectedAt).localeCompare(String(a.detectedAt)));
    root.innerHTML = `
      <section class="pest-journal">
        <div class="view-heading">
          <div><p class="eyebrow">OBSERVAÇÃO E CUIDADOS</p><h2>Diário de pragas e doenças</h2><p class="muted">Regista sinais, tratamentos e fotografias para acompanhar a evolução ao longo do tempo.</p></div>
        </div>
        <article class="card pest-form-card">
          <h3>Adicionar observação</h3>
          <form id="pest-log-form">
            <div class="wiki-form-grid">
              <label class="form-field"><span>Praga ou doença *</span><input name="pestName" maxlength="120" required placeholder="Ex.: pulgões, míldio"></label>
              <label class="form-field"><span>Planta afetada</span><input name="plantName" maxlength="120" placeholder="Ex.: tomateiro"></label>
              <label class="form-field"><span>Horta / canteiro</span><input name="location" maxlength="160" placeholder="Ex.: Horta de casa · canteiro norte"></label>
              <label class="form-field"><span>Data da observação</span><input name="detectedAt" type="date" value="${todayValue()}" required></label>
              <label class="form-field form-field--wide"><span>Observações e tratamento</span><textarea name="notes" rows="3" maxlength="2000" placeholder="Sintomas, evolução, medidas tomadas…"></textarea></label>
              <label class="form-field form-field--wide"><span>Fotografias (até ${MAX_PHOTOS}, máximo 8 MB cada)</span><input name="photos" type="file" accept="image/*" multiple><small class="form-help">As imagens ficam guardadas localmente e são incluídas nos backups.</small></label>
            </div>
            <div class="dialog-actions"><button class="button button-primary" type="submit">Guardar observação</button></div>
          </form>
        </article>
        <div class="pest-log-list">
          ${sorted.length ? sorted.map(entry => `
            <article class="card pest-log-card">
              <div class="pest-log-card__heading">
                <div><p class="eyebrow">${escapeHTML(formatDate(entry.detectedAt))}</p><h3>${escapeHTML(entry.pestName)}</h3>
                  <p class="muted">${[entry.plantName, entry.location].filter(Boolean).map(escapeHTML).join(' · ') || 'Planta e localização não indicadas'}</p></div>
                <button class="button button-quiet button-danger" type="button" data-action="delete-pest-log" data-id="${escapeHTML(entry.id)}">Apagar</button>
              </div>
              ${entry.notes ? `<p class="pest-log-card__notes">${escapeHTML(entry.notes)}</p>` : ''}
              ${entry.photos?.length ? `<div class="pest-log-photos">${entry.photos.map(photo => {
                const url = URL.createObjectURL(photo.blob);
                photoUrls.push(url);
                return `<img src="${url}" alt="${escapeHTML(photo.name || `Fotografia de ${entry.pestName}`)}" loading="lazy">`;
              }).join('')}</div>` : ''}
            </article>
          `).join('') : '<article class="card"><div class="empty-state"><div><span class="empty-state__icon">🌿</span><strong>Ainda não há observações registadas.</strong><p class="muted">Adiciona uma fotografia e algumas notas para começar o diário.</p></div></div></article>'}
        </div>
      </section>
    `;
  }

  render();
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('#pest-log-form')) return;
    event.preventDefault();
    const files = [...form.elements.photos.files];
    if (files.length > MAX_PHOTOS) {
      showToast(`Podes anexar até ${MAX_PHOTOS} fotografias por observação.`);
      return;
    }
    if (files.some(file => !file.type.startsWith('image/') || file.size === 0 || file.size > MAX_PHOTO_SIZE)) {
      showToast('Cada ficheiro tem de ser uma imagem válida até 8 MB.');
      return;
    }
    const values = Object.fromEntries(new FormData(form).entries());
    const now = Date.now();
    try {
      await DB.put(STORES.PEST_LOGS, {
        id: crypto.randomUUID(),
        pestName: values.pestName.trim(),
        plantName: values.plantName.trim(),
        location: values.location.trim(),
        detectedAt: values.detectedAt,
        notes: values.notes.trim(),
        photos: files.map(file => ({ name: file.name, mimeType: file.type, blob: file })),
        createdAt: now,
        updatedAt: now
      });
      entries = await DB.getAll(STORES.PEST_LOGS);
      render();
      showToast('Observação guardada no diário');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar a observação.');
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action="delete-pest-log"]');
    if (!button) return;
    const entry = entries.find(item => String(item.id) === button.dataset.id);
    if (!entry || !confirm(`Apagar “${entry.pestName}”? Poderá ser recuperado pela Lixeira durante ${TRASH_RETENTION_DAYS} dias.`)) return;
    try {
      await DB.delete(STORES.PEST_LOGS, entry.id);
      entries = await DB.getAll(STORES.PEST_LOGS);
      render();
      showToast('Observação movida para a Lixeira');
    } catch (error) {
      console.error(error);
      showToast('Não foi possível apagar a observação.');
    }
  };
}
