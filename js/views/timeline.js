import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const SOIL_ACTIONS = ['Análise do solo', 'Adubação', 'Compostagem', 'Correção de pH', 'Cobertura do solo', 'Outro'];
const FILTERS = [
  ['all', 'Tudo'],
  ['task', 'Tarefas'],
  ['harvest', 'Colheitas'],
  ['water', 'Rega e chuva'],
  ['cost', 'Custos'],
  ['pest', 'Pragas e doenças'],
  ['soil', 'Solo'],
  ['intervention', 'Intervenções e histórico']
];

function localDateValue(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function todayValue() {
  return localDateValue(new Date());
}

function formatDate(value) {
  const dateValue = localDateValue(value);
  if (!dateValue) return 'Data não indicada';
  return new Date(`${dateValue}T12:00:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
}

function taskCompleted(task) {
  return ['completed', 'complete', 'done', 'concluída', 'concluido', 'concluído', 'concluida'].includes(String(task.status || '').toLocaleLowerCase('pt-PT'))
    || task.completed === true;
}

function taskDate(task) {
  return taskCompleted(task) ? (task.completedAt || task.dueDate || task.due_date || task.date || task.createdAt) : (task.dueDate || task.due_date || task.date || task.createdAt);
}

function recordDateTime(value) {
  const dateValue = localDateValue(value);
  return dateValue ? new Date(`${dateValue}T12:00:00`).getTime() : 0;
}

function relationLabel(record, gardens, beds, plantings = []) {
  const planting = plantings.find(item => String(item.id) === String(record.plantingId || record.planting_id));
  const bed = beds.find(item => String(item.id) === String(record.bedId || record.bed_id || planting?.bedId || planting?.bed_id));
  const garden = gardens.find(item => String(item.id) === String(record.gardenId || record.garden_id || bed?.gardenId || bed?.garden_id || planting?.gardenId || planting?.garden_id));
  return [garden?.nome || garden?.name, bed?.nome || bed?.name, planting?.plantName || planting?.nome_planta].filter(Boolean).join(' · ');
}

function renderSoilForm(record) {
  return `
    <article class="card timeline-soil-form">
      <h3>${record ? 'Editar registo do solo' : 'Registar alteração ao solo'}</h3>
      <form class="record-form" id="soil-log-form" data-id="${escapeHTML(record?.id || '')}">
        <div class="wiki-form-grid">
          <label class="form-field"><span>Tipo de intervenção *</span><select name="action" required>${SOIL_ACTIONS.map(action => `<option value="${escapeHTML(action)}"${(record?.action || SOIL_ACTIONS[0]) === action ? ' selected' : ''}>${escapeHTML(action)}</option>`).join('')}</select></label>
          <label class="form-field"><span>Data *</span><input name="recordedAt" type="date" required value="${escapeHTML(record?.recordedAt || todayValue())}"></label>
          <label class="form-field"><span>Horta / canteiro</span><input name="location" maxlength="160" value="${escapeHTML(record?.location || '')}" placeholder="Ex.: Horta de casa · canteiro norte"></label>
          <label class="form-field"><span>pH (opcional)</span><input name="ph" type="number" min="0" max="14" step="0.1" value="${escapeHTML(record?.ph ?? '')}" placeholder="0–14"></label>
          <label class="form-field form-field--wide"><span>Materiais e quantidades</span><input name="materials" maxlength="240" value="${escapeHTML(record?.materials || '')}" placeholder="Ex.: composto, calcário, cobertura vegetal"></label>
          <label class="form-field form-field--wide"><span>Notas</span><textarea name="notes" rows="2" maxlength="2000" placeholder="Observações sobre o solo ou o resultado">${escapeHTML(record?.notes || '')}</textarea></label>
        </div>
        <div class="dialog-actions">
          ${record ? '<button class="button button-secondary" type="button" data-action="cancel-soil-edit">Cancelar</button>' : ''}
          <button class="button button-primary" type="submit">${record ? 'Guardar alterações' : 'Guardar registo'}</button>
        </div>
      </form>
    </article>
  `;
}

export async function renderTimeline(root) {
  let records;
  try {
    records = await DB.getAllStores([
      STORES.TASKS,
      STORES.HARVESTS,
      STORES.WATER_LOGS,
      STORES.COSTS,
      STORES.PEST_LOGS,
      STORES.SOIL_LOGS,
      STORES.INTERVENTIONS,
      STORES.HISTORY,
      STORES.GARDENS,
      STORES.BEDS,
      STORES.PLANTINGS
    ]);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar o diário</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    return;
  }

  let activeFilter = 'all';
  let editingSoilLog = null;
  const photoUrls = [];

  async function reload() {
    records = await DB.getAllStores([
      STORES.TASKS,
      STORES.HARVESTS,
      STORES.WATER_LOGS,
      STORES.COSTS,
      STORES.PEST_LOGS,
      STORES.SOIL_LOGS,
      STORES.INTERVENTIONS,
      STORES.HISTORY,
      STORES.GARDENS,
      STORES.BEDS,
      STORES.PLANTINGS
    ]);
  }

  function collectEvents() {
    const events = [];
    (records[STORES.TASKS] || []).forEach(record => {
      events.push({
        id: `task-${record.id}`,
        kind: 'task',
        date: taskDate(record),
        title: record.title || record.nome || record.name || 'Tarefa sem título',
        detail: [record.type || record.tipo || 'Tarefa', taskCompleted(record) ? 'Concluída' : 'Pendente', relationLabel(record, records[STORES.GARDENS], records[STORES.BEDS], records[STORES.PLANTINGS])].filter(Boolean).join(' · '),
        notes: record.description || record.notes || '',
        nav: 'tarefas'
      });
    });
    (records[STORES.HARVESTS] || []).forEach(record => {
      events.push({
        id: `harvest-${record.id}`,
        kind: 'harvest',
        date: record.harvestedAt,
        title: `Colheita: ${record.cropName || 'Planta sem nome'}`,
        detail: [
          `${record.quantity ?? ''} ${record.unit || ''}`,
          record.location,
          relationLabel(record, records[STORES.GARDENS], records[STORES.BEDS], records[STORES.PLANTINGS])
        ].filter(Boolean).join(' · '),
        notes: record.notes || '',
        nav: 'colheitas'
      });
    });
    (records[STORES.WATER_LOGS] || []).forEach(record => {
      events.push({
        id: `water-${record.id}`,
        kind: 'water',
        date: record.date,
        title: Number(record.waterLiters) > 0 ? 'Registo de rega' : 'Chuva observada',
        detail: [
          Number(record.waterLiters) > 0 ? `${record.waterLiters} L aplicados` : '',
          Number(record.rainfallMm) > 0 ? `${record.rainfallMm} mm de chuva` : '',
          record.method && record.method !== 'Não indicado' ? record.method : '',
          relationLabel(record, records[STORES.GARDENS], records[STORES.BEDS], records[STORES.PLANTINGS])
        ].filter(Boolean).join(' · '),
        notes: record.notes || '',
        nav: 'hortas'
      });
    });
    (records[STORES.COSTS] || []).forEach(record => {
      events.push({
        id: `cost-${record.id}`,
        kind: 'cost',
        date: record.date,
        title: record.description || 'Despesa',
        detail: [
          record.category,
          new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(record.amount) || 0),
          relationLabel(record, records[STORES.GARDENS], records[STORES.BEDS], records[STORES.PLANTINGS])
        ].filter(Boolean).join(' · '),
        nav: 'rendimento'
      });
    });
    (records[STORES.PEST_LOGS] || []).forEach(record => {
      events.push({
        id: `pest-${record.id}`,
        kind: 'pest',
        date: record.detectedAt,
        title: record.pestName || 'Observação de praga ou doença',
        detail: [record.plantName, record.location].filter(Boolean).join(' · '),
        notes: record.notes || '',
        photos: record.photos || [],
        nav: 'pragas'
      });
    });
    (records[STORES.SOIL_LOGS] || []).forEach(record => {
      events.push({
        id: `soil-${record.id}`,
        recordId: record.id,
        kind: 'soil',
        date: record.recordedAt,
        title: record.action || 'Alteração ao solo',
        detail: [record.location, record.materials, record.ph !== '' && record.ph != null ? `pH ${record.ph}` : ''].filter(Boolean).join(' · '),
        notes: record.notes || '',
        editable: true
      });
    });
    [STORES.INTERVENTIONS, STORES.HISTORY].forEach(store => {
      (records[store] || []).forEach(record => {
        events.push({
          id: `${store}-${record.id}`,
          kind: 'intervention',
          date: record.occurredAt || record.date || record.data || record.createdAt || record.timestamp,
          title: record.title || record.name || record.nome || record.type || record.tipo || 'Intervenção',
          detail: record.location || record.local || record.category || '',
          notes: record.description || record.notes || record.content || record.action || record.acoes || '',
          nav: 'historico'
        });
      });
    });
    return events.sort((a, b) => recordDateTime(b.date) - recordDateTime(a.date));
  }

  function renderEvent(event) {
    const photos = event.photos?.length ? `<div class="pest-log-photos">${event.photos.map(photo => {
      if (!photo?.blob) return '';
      const url = URL.createObjectURL(photo.blob);
      photoUrls.push(url);
      return `<img src="${url}" alt="${escapeHTML(photo.name || `Fotografia de ${event.title}`)}" loading="lazy">`;
    }).join('')}</div>` : '';
    return `
      <article class="card timeline-event timeline-event--${escapeHTML(event.kind)}">
        <div class="timeline-event__heading">
          <div><p class="eyebrow">${escapeHTML(formatDate(event.date))} · ${escapeHTML(FILTERS.find(([key]) => key === event.kind)?.[1] || 'Intervenções e histórico')}</p><h3>${escapeHTML(event.title)}</h3>
            ${event.detail ? `<p class="muted">${escapeHTML(event.detail)}</p>` : ''}</div>
          <div class="record-card__actions">
            ${event.nav ? `<button class="button button-quiet" type="button" data-nav="${escapeHTML(event.nav)}">Abrir</button>` : ''}
            ${event.editable ? `<button class="button button-quiet" type="button" data-action="edit-soil-log" data-id="${escapeHTML(event.recordId)}">Editar</button><button class="button button-quiet button-danger" type="button" data-action="delete-soil-log" data-id="${escapeHTML(event.recordId)}">Apagar</button>` : ''}
          </div>
        </div>
        ${event.notes ? `<p class="record-card__notes">${escapeHTML(event.notes)}</p>` : ''}
        ${photos}
      </article>
    `;
  }

  function render() {
    photoUrls.forEach(url => URL.revokeObjectURL(url));
    photoUrls.length = 0;
    const events = collectEvents().filter(event => activeFilter === 'all' || event.kind === activeFilter);
    root.innerHTML = `
      <section class="timeline-view">
        <div class="view-heading">
          <div><p class="eyebrow">REGISTOS DA HORTA</p><h2>Diário da horta</h2><p class="muted">Uma cronologia de tarefas, colheitas, rega, chuva, custos, pragas e cuidados com o solo. Os registos apagados podem ser recuperados na Lixeira.</p></div>
          <label class="form-field timeline-filter"><span>Mostrar</span><select id="timeline-filter">${FILTERS.map(([key, label]) => `<option value="${key}"${activeFilter === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
        </div>
        ${renderSoilForm(editingSoilLog)}
        <div class="timeline-list">
          ${events.length ? events.map(renderEvent).join('') : '<article class="card"><div class="empty-state"><div><span class="empty-state__icon">🗓️</span><strong>Não há registos nesta vista.</strong><p class="muted">Altera o filtro ou regista uma intervenção ao solo para começar.</p></div></div></article>'}
        </div>
      </section>
    `;
  }

  render();
  root.onchange = event => {
    if (!event.target.matches('#timeline-filter')) return;
    activeFilter = event.target.value;
    render();
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('#soil-log-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const ph = values.ph === '' ? '' : Number(values.ph);
    if (ph !== '' && (!Number.isFinite(ph) || ph < 0 || ph > 14)) {
      showToast('O pH tem de estar entre 0 e 14.');
      return;
    }
    const previous = records[STORES.SOIL_LOGS].find(record => String(record.id) === form.dataset.id);
    const now = Date.now();
    try {
      await DB.put(STORES.SOIL_LOGS, {
        ...(previous || {}),
        id: previous?.id || crypto.randomUUID(),
        action: values.action,
        recordedAt: values.recordedAt,
        location: values.location.trim(),
        ph,
        materials: values.materials.trim(),
        notes: values.notes.trim(),
        createdAt: previous?.createdAt || now,
        updatedAt: now
      });
      await reload();
      editingSoilLog = null;
      render();
      showToast(previous ? 'Registo do solo atualizado' : 'Registo do solo guardado');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar o registo do solo.');
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'cancel-soil-edit') {
      editingSoilLog = null;
      render();
      return;
    }
    const record = records[STORES.SOIL_LOGS].find(item => String(item.id) === button.dataset.id);
    if (button.dataset.action === 'edit-soil-log' && record) {
      editingSoilLog = record;
      render();
    } else if (button.dataset.action === 'delete-soil-log' && record) {
      if (!confirm(`Apagar “${record.action}”? Poderá ser recuperado pela Lixeira durante ${TRASH_RETENTION_DAYS} dias.`)) return;
      try {
        await DB.delete(STORES.SOIL_LOGS, record.id);
        await reload();
        editingSoilLog = null;
        render();
        showToast('Registo movido para a Lixeira');
      } catch (error) {
        console.error(error);
        showToast('Não foi possível apagar o registo do solo.');
      }
    }
  };
}
