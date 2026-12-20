import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const UNITS = ['kg', 'g', 'unidades', 'molhos', 'L'];

function todayValue() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function formatDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatQuantity(value) {
  return new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 }).format(value);
}

function renderForm(entry, wikiPlants, gardens, beds, plantings) {
  const cropName = entry?.cropName || '';
  return `
    <article class="card harvest-form-card">
      <h3>${entry ? 'Editar colheita' : 'Registar colheita'}</h3>
      <form class="record-form" id="harvest-form" data-id="${escapeHTML(entry?.id || '')}">
        <div class="wiki-form-grid">
          <label class="form-field"><span>Planta ou produto *</span><input name="cropName" list="harvest-plant-options" maxlength="120" required value="${escapeHTML(cropName)}" placeholder="Ex.: tomate"></label>
          <datalist id="harvest-plant-options">${wikiPlants.map(plant => `<option value="${escapeHTML(plant.nome || plant.name || '')}"></option>`).join('')}</datalist>
          <label class="form-field"><span>Quantidade *</span><input name="quantity" type="number" min="0.01" step="any" required value="${entry ? escapeHTML(entry.quantity) : ''}" placeholder="Ex.: 1,5"></label>
          <label class="form-field"><span>Unidade</span><select name="unit">${UNITS.map(unit => `<option value="${unit}"${(entry?.unit || 'kg') === unit ? ' selected' : ''}>${unit}</option>`).join('')}</select></label>
          <label class="form-field"><span>Data da colheita</span><input name="harvestedAt" type="date" required value="${escapeHTML(entry?.harvestedAt || todayValue())}"></label>
          <label class="form-field"><span>Valor por unidade (€), opcional</span><input name="unitValue" type="number" min="0" step="0.01" value="${escapeHTML(entry?.unitValue ?? '')}" placeholder="Ex.: 2,50"></label>
          <label class="form-field"><span>Local adicional (opcional)</span><input name="location" maxlength="160" value="${escapeHTML(entry?.location || '')}" placeholder="Ex.: estufa, bancada norte"></label>
          <label class="form-field"><span>Horta associada</span><select name="gardenId"><option value="">Sem horta associada</option>${gardens.map(garden => `<option value="${escapeHTML(garden.id)}"${String(entry?.gardenId || '') === String(garden.id) ? ' selected' : ''}>${escapeHTML(garden.nome || garden.name || 'Horta sem nome')}</option>`).join('')}</select></label>
          <label class="form-field"><span>Canteiro associado</span><select name="bedId" data-selected="${escapeHTML(entry?.bedId || '')}"><option value="">Sem canteiro associado</option></select></label>
          <label class="form-field form-field--wide"><span>Cultivo associado</span><select name="plantingId" data-selected="${escapeHTML(entry?.plantingId || '')}"><option value="">Sem cultivo associado</option></select></label>
          <label class="form-field form-field--wide"><span>Notas</span><textarea name="notes" rows="2" maxlength="2000" placeholder="Variedade, qualidade ou observações">${escapeHTML(entry?.notes || '')}</textarea></label>
        </div>
        <div class="dialog-actions">
          ${entry ? '<button class="button button-secondary" type="button" data-action="cancel-harvest-edit">Cancelar</button>' : ''}
          <button class="button button-primary" type="submit">${entry ? 'Guardar alterações' : 'Guardar colheita'}</button>
        </div>
      </form>
    </article>
  `;
}

function plantingName(planting, wikiPlants) {
  const plant = wikiPlants.find(item => String(item.id) === String(planting.wikiId || planting.wiki_id));
  return plant?.nome || planting.plantName || planting.nome_planta || 'Cultivo';
}

function prepareHarvestRelations(form, gardens, beds, plantings, wikiPlants) {
  if (!form) return;
  const gardenId = form.elements.gardenId.value;
  const selectedBedId = form.elements.bedId.dataset.selected || form.elements.bedId.value;
  const selectedPlantingId = form.elements.plantingId.dataset.selected || form.elements.plantingId.value;
  const availableBeds = beds.filter(bed => !gardenId || String(bed.gardenId || bed.garden_id) === String(gardenId));
  form.elements.bedId.innerHTML = '<option value="">Sem canteiro associado</option>' + availableBeds.map(bed => `<option value="${escapeHTML(bed.id)}">${escapeHTML(bed.nome || bed.name || 'Canteiro sem nome')}</option>`).join('');
  if (availableBeds.some(bed => String(bed.id) === String(selectedBedId))) form.elements.bedId.value = selectedBedId;
  const bedId = form.elements.bedId.value;
  const availablePlantings = plantings.filter(planting => (!bedId || String(planting.bedId || planting.bed_id) === String(bedId))
    && (!gardenId || String(planting.gardenId || planting.garden_id) === String(gardenId)));
  form.elements.plantingId.innerHTML = '<option value="">Sem cultivo associado</option>' + availablePlantings.map(planting => `<option value="${escapeHTML(planting.id)}">${escapeHTML(plantingName(planting, wikiPlants))}</option>`).join('');
  if (availablePlantings.some(planting => String(planting.id) === String(selectedPlantingId))) form.elements.plantingId.value = selectedPlantingId;
  form.elements.bedId.dataset.selected = '';
  form.elements.plantingId.dataset.selected = '';
}

export async function renderHarvests(root) {
  let entries;
  let wikiPlants;
  let gardens;
  let beds;
  let plantings;
  try {
    [entries, wikiPlants, gardens, beds, plantings] = await Promise.all([
      DB.getAll(STORES.HARVESTS),
      DB.getAll(STORES.WIKI),
      DB.getAll(STORES.GARDENS),
      DB.getAll(STORES.BEDS),
      DB.getAll(STORES.PLANTINGS)
    ]);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar as colheitas</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    return;
  }

  let editingEntry = null;
  function render() {
    const groups = new Map();
    entries.forEach(entry => {
      const key = `${String(entry.cropName || '').trim().toLocaleLowerCase('pt-PT')}\u0000${entry.unit || 'kg'}`;
      const group = groups.get(key) || { cropName: entry.cropName || 'Planta sem nome', unit: entry.unit || 'kg', quantity: 0 };
      group.quantity += Number(entry.quantity) || 0;
      groups.set(key, group);
    });
    const totals = [...groups.values()].sort((a, b) => a.cropName.localeCompare(b.cropName, 'pt'));
    const sorted = [...entries].sort((a, b) => String(b.harvestedAt).localeCompare(String(a.harvestedAt)));
    root.innerHTML = `
      <section class="harvest-view">
        <div class="view-heading">
          <div><p class="eyebrow">COLHEITAS E PRODUTIVIDADE</p><h2>Colheitas</h2><p class="muted">Regista quantidades por planta e unidade para acompanhar a produção sem misturar medidas diferentes.</p></div>
        </div>
        ${renderForm(editingEntry, wikiPlants, gardens, beds, plantings)}
        ${totals.length ? `<div class="record-summary">${totals.map(group => `
          <article class="card record-summary__item"><span>${escapeHTML(group.cropName)}</span><strong>${escapeHTML(formatQuantity(group.quantity))} ${escapeHTML(group.unit)}</strong></article>
        `).join('')}</div>` : ''}
        <div class="record-list">
          ${sorted.length ? sorted.map(entry => `
            <article class="card record-card">
              <div class="record-card__heading">
                <div><p class="eyebrow">${escapeHTML(formatDate(entry.harvestedAt || ''))}</p><h3>${escapeHTML(entry.cropName || 'Colheita sem nome')}</h3>
                  <p class="muted">${escapeHTML(formatQuantity(Number(entry.quantity) || 0))} ${escapeHTML(entry.unit || '')}${entry.unitValue > 0 ? ` · ${escapeHTML(new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(entry.quantity) * Number(entry.unitValue)))}` : ''}${entry.location ? ` · ${escapeHTML(entry.location)}` : ''}</p></div>
                <div class="record-card__actions">
                  <button class="button button-quiet" type="button" data-action="edit-harvest" data-id="${escapeHTML(entry.id)}">Editar</button>
                  <button class="button button-quiet button-danger" type="button" data-action="delete-harvest" data-id="${escapeHTML(entry.id)}">Apagar</button>
                </div>
              </div>
              ${entry.notes ? `<p class="record-card__notes">${escapeHTML(entry.notes)}</p>` : ''}
            </article>
          `).join('') : '<article class="card"><div class="empty-state"><div><span class="empty-state__icon">🧺</span><strong>Ainda não há colheitas registadas.</strong><p class="muted">Guarda a quantidade e a unidade para veres a produtividade acumulada.</p></div></div></article>'}
        </div>
      </section>
    `;
    prepareHarvestRelations(root.querySelector('#harvest-form'), gardens, beds, plantings, wikiPlants);
  }

  render();
  root.onchange = event => {
    if (!event.target.matches('#harvest-form select[name="gardenId"], #harvest-form select[name="bedId"]')) return;
    prepareHarvestRelations(event.target.form, gardens, beds, plantings, wikiPlants);
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('#harvest-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const quantity = Number(values.quantity);
    const unitValue = values.unitValue === '' ? null : Number(values.unitValue);
    if (!Number.isFinite(quantity) || quantity <= 0 || (unitValue !== null && (!Number.isFinite(unitValue) || unitValue < 0))) {
      showToast('Indica uma quantidade superior a zero e um valor por unidade válido.');
      return;
    }
    const previous = entries.find(entry => String(entry.id) === form.dataset.id);
    const now = Date.now();
    try {
      await DB.put(STORES.HARVESTS, {
        ...(previous || {}),
        id: previous?.id || crypto.randomUUID(),
        cropName: values.cropName.trim(),
        quantity,
        unit: values.unit,
        unitValue,
        harvestedAt: values.harvestedAt,
        location: values.location.trim(),
        gardenId: values.gardenId,
        bedId: values.bedId,
        plantingId: values.plantingId,
        notes: values.notes.trim(),
        createdAt: previous?.createdAt || now,
        updatedAt: now
      });
      entries = await DB.getAll(STORES.HARVESTS);
      editingEntry = null;
      render();
      showToast(previous ? 'Colheita atualizada' : 'Colheita registada');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar a colheita.');
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'cancel-harvest-edit') {
      editingEntry = null;
      render();
      return;
    }
    const entry = entries.find(item => String(item.id) === button.dataset.id);
    if (button.dataset.action === 'edit-harvest' && entry) {
      editingEntry = entry;
      render();
    } else if (button.dataset.action === 'delete-harvest' && entry) {
      if (!confirm(`Apagar a colheita de “${entry.cropName}”? Poderá ser recuperada pela Lixeira durante ${TRASH_RETENTION_DAYS} dias.`)) return;
      try {
        await DB.delete(STORES.HARVESTS, entry.id);
        entries = await DB.getAll(STORES.HARVESTS);
        editingEntry = null;
        render();
        showToast('Colheita movida para a Lixeira');
      } catch (error) {
        console.error(error);
        showToast('Não foi possível apagar a colheita.');
      }
    }
  };
}
