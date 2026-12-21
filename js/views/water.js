import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

function todayValue() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function formatDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatAmount(value) {
  return new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 }).format(Number(value) || 0);
}

function gardenName(garden) {
  return garden.nome || garden.name || 'Horta sem nome';
}

function bedName(bed) {
  return bed.nome || bed.name || 'Canteiro sem nome';
}

function renderForm(entry, gardens, beds, defaultGardenId = '') {
  const gardenId = entry?.gardenId || defaultGardenId || '';
  const bedId = entry?.bedId || '';
  const availableBeds = beds.filter(bed => !gardenId || String(bed.gardenId || bed.garden_id) === String(gardenId));
  return `
    <article class="card water-form-card">
      <h3>${entry ? 'Editar registo' : 'Registar água ou chuva'}</h3>
      <form class="record-form" id="water-form" data-id="${escapeHTML(entry?.id || '')}">
        <div class="wiki-form-grid">
          <label class="form-field"><span>Data *</span><input name="date" type="date" required value="${escapeHTML(entry?.date || todayValue())}"></label>
          <label class="form-field"><span>Água aplicada (litros)</span><input name="waterLiters" type="number" min="0" step="0.1" value="${escapeHTML(entry?.waterLiters ?? '')}" placeholder="Ex.: 12"></label>
          <label class="form-field"><span>Chuva (mm)</span><input name="rainfallMm" type="number" min="0" step="0.1" value="${escapeHTML(entry?.rainfallMm ?? '')}" placeholder="Ex.: 4,5"></label>
          <label class="form-field"><span>Método de rega</span><select name="method">
            ${['Não indicado', 'Regador', 'Gota a gota', 'Aspersão', 'Mangueira'].map(method => `<option value="${escapeHTML(method)}"${(entry?.method || 'Não indicado') === method ? ' selected' : ''}>${escapeHTML(method)}</option>`).join('')}
          </select></label>
          <label class="form-field"><span>Horta (opcional)</span><select name="gardenId"><option value="">Sem horta associada</option>${gardens.map(garden => `<option value="${escapeHTML(garden.id)}"${String(gardenId) === String(garden.id) ? ' selected' : ''}>${escapeHTML(gardenName(garden))}</option>`).join('')}</select></label>
          <label class="form-field"><span>Canteiro (opcional)</span><select name="bedId"><option value="">Sem canteiro associado</option>${availableBeds.map(bed => `<option value="${escapeHTML(bed.id)}"${String(bedId) === String(bed.id) ? ' selected' : ''}>${escapeHTML(bedName(bed))}</option>`).join('')}</select></label>
          <label class="form-field form-field--wide"><span>Notas</span><textarea name="notes" rows="2" maxlength="2000" placeholder="Condições do solo ou observações">${escapeHTML(entry?.notes || '')}</textarea></label>
        </div>
        <div class="dialog-actions">
          ${entry ? '<button class="button button-secondary" type="button" data-action="cancel-water-edit">Cancelar</button>' : ''}
          <button class="button button-primary" type="submit">${entry ? 'Guardar alterações' : 'Guardar registo'}</button>
        </div>
      </form>
    </article>
  `;
}

function entryGardenId(entry, beds) {
  const bed = beds.find(item => String(item.id) === String(entry.bedId || entry.bed_id));
  return entry.gardenId || entry.garden_id || bed?.gardenId || bed?.garden_id || '';
}

function locationLabel(entry, gardens, beds) {
  const bed = beds.find(item => String(item.id) === String(entry.bedId || entry.bed_id));
  const garden = gardens.find(item => String(item.id) === String(entryGardenId(entry, beds)));
  return [garden && gardenName(garden), bed && bedName(bed)].filter(Boolean).join(' · ');
}

export async function renderWaterDiary(root, { initialGardenId = '', embedded = false } = {}) {
  let logs;
  let gardens;
  let beds;
  try {
    [logs, gardens, beds] = await Promise.all([
      DB.getAll(STORES.WATER_LOGS),
      DB.getAll(STORES.GARDENS),
      DB.getAll(STORES.BEDS)
    ]);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar o diário de água</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    return;
  }

  let editingEntry = null;
  let filterGardenId = initialGardenId || '';
  function render() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 29);
    const cutoffValue = [cutoff.getFullYear(), String(cutoff.getMonth() + 1).padStart(2, '0'), String(cutoff.getDate()).padStart(2, '0')].join('-');
    const visibleLogs = filterGardenId
      ? logs.filter(entry => String(entryGardenId(entry, beds)) === String(filterGardenId))
      : logs;
    const recent = visibleLogs.filter(entry => entry.date >= cutoffValue && entry.date <= todayValue());
    const recentWater = recent.reduce((total, entry) => total + (Number(entry.waterLiters) || 0), 0);
    const recentRain = recent.reduce((total, entry) => total + (Number(entry.rainfallMm) || 0), 0);
    const sorted = [...visibleLogs].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0));
    root.innerHTML = `
      <section class="water-view">
        ${embedded ? '' : `<div class="view-heading">
          <div><p class="eyebrow">REGA E PRECIPITAÇÃO</p><h2>Diário de água</h2><p class="muted">Regista a água aplicada e a chuva observada. Os totais dos últimos 30 dias são apresentados separadamente.</p></div>
        </div>`}
        ${renderForm(editingEntry, gardens, beds, filterGardenId)}
        <div class="wiki-filters water-filters card">
          <label class="filter-field"><span>Filtrar por horta</span><select id="water-filter-garden">
            <option value="">Todas as hortas</option>
            ${gardens.map(garden => `<option value="${escapeHTML(garden.id)}"${String(filterGardenId) === String(garden.id) ? ' selected' : ''}>${escapeHTML(gardenName(garden))}</option>`).join('')}
          </select></label>
          <span class="wiki-count">${visibleLogs.length} registo(s)</span>
        </div>
        <div class="record-summary">
          <article class="card record-summary__item"><span>Água aplicada · 30 dias</span><strong>${escapeHTML(formatAmount(recentWater))} L</strong></article>
          <article class="card record-summary__item"><span>Chuva registada · 30 dias</span><strong>${escapeHTML(formatAmount(recentRain))} mm</strong></article>
          <article class="card record-summary__item"><span>Registos</span><strong>${visibleLogs.length}</strong></article>
        </div>
        <div class="record-list">
          ${sorted.length ? sorted.map(entry => `
            <article class="card record-card">
              <div class="record-card__heading">
                <div><p class="eyebrow">${escapeHTML(formatDate(entry.date || ''))}</p><h3>${escapeHTML(locationLabel(entry, gardens, beds) || 'Registo geral')}</h3>
                  <p class="muted">${Number(entry.waterLiters) > 0 ? `${escapeHTML(formatAmount(entry.waterLiters))} L aplicados` : ''}${Number(entry.waterLiters) > 0 && Number(entry.rainfallMm) > 0 ? ' · ' : ''}${Number(entry.rainfallMm) > 0 ? `${escapeHTML(formatAmount(entry.rainfallMm))} mm de chuva` : ''}${entry.method && entry.method !== 'Não indicado' ? ` · ${escapeHTML(entry.method)}` : ''}</p></div>
                <div class="record-card__actions">
                  <button class="button button-quiet" type="button" data-action="edit-water" data-id="${escapeHTML(entry.id)}">Editar</button>
                  <button class="button button-quiet button-danger" type="button" data-action="delete-water" data-id="${escapeHTML(entry.id)}">Apagar</button>
                </div>
              </div>
              ${entry.notes ? `<p class="record-card__notes">${escapeHTML(entry.notes)}</p>` : ''}
            </article>
          `).join('') : `<article class="card"><div class="empty-state"><div><span class="empty-state__icon">💧</span><strong>${filterGardenId ? 'Ainda não há registos nesta horta.' : 'Ainda não há registos.'}</strong><p class="muted">Adiciona a primeira rega ou observação de chuva para começar o diário.</p></div></div></article>`}
        </div>
      </section>
    `;
  }

  render();
  root.onchange = event => {
    if (event.target.matches('#water-filter-garden')) {
      filterGardenId = event.target.value;
      editingEntry = null;
      render();
      return;
    }
    if (!event.target.matches('#water-form select[name="gardenId"]')) return;
    const form = event.target.form;
    const selectedBedId = form.elements.bedId.value;
    const availableBeds = beds.filter(bed => !event.target.value || String(bed.gardenId || bed.garden_id) === String(event.target.value));
    form.elements.bedId.innerHTML = '<option value="">Sem canteiro associado</option>' + availableBeds.map(bed => `<option value="${escapeHTML(bed.id)}">${escapeHTML(bedName(bed))}</option>`).join('');
    if (availableBeds.some(bed => String(bed.id) === String(selectedBedId))) form.elements.bedId.value = selectedBedId;
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('#water-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const waterLiters = values.waterLiters === '' ? 0 : Number(values.waterLiters);
    const rainfallMm = values.rainfallMm === '' ? 0 : Number(values.rainfallMm);
    if (!values.date || !Number.isFinite(waterLiters) || waterLiters < 0 || !Number.isFinite(rainfallMm) || rainfallMm < 0 || (waterLiters === 0 && rainfallMm === 0)) {
      showToast('Indica uma data e pelo menos um valor válido de água ou chuva.');
      return;
    }
    const previous = logs.find(entry => String(entry.id) === form.dataset.id);
    const now = Date.now();
    try {
      await DB.put(STORES.WATER_LOGS, {
        ...(previous || {}),
        id: previous?.id || crypto.randomUUID(),
        date: values.date,
        waterLiters,
        rainfallMm,
        method: values.method,
        gardenId: values.gardenId,
        bedId: values.bedId,
        notes: values.notes.trim(),
        createdAt: previous?.createdAt || now,
        updatedAt: now
      });
      logs = await DB.getAll(STORES.WATER_LOGS);
      editingEntry = null;
      render();
      showToast(previous ? 'Registo atualizado' : 'Água registada');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar o registo.');
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'cancel-water-edit') {
      editingEntry = null;
      render();
      return;
    }
    const entry = logs.find(item => String(item.id) === button.dataset.id);
    if (button.dataset.action === 'edit-water' && entry) {
      editingEntry = entry;
      render();
    } else if (button.dataset.action === 'delete-water' && entry) {
      if (!confirm(`Apagar este registo de água? Poderá ser recuperado pela Lixeira durante ${TRASH_RETENTION_DAYS} dias.`)) return;
      try {
        await DB.delete(STORES.WATER_LOGS, entry.id);
        logs = await DB.getAll(STORES.WATER_LOGS);
        editingEntry = null;
        render();
        showToast('Registo movido para a Lixeira');
      } catch (error) {
        console.error(error);
        showToast('Não foi possível apagar o registo.');
      }
    }
  };
}
