import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const COST_CATEGORIES = ['Sementes e plantas', 'Solo e substrato', 'Adubação', 'Água e energia', 'Ferramentas e materiais', 'Proteção fitossanitária', 'Outro'];

function todayValue() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function formatDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0);
}

function formatQuantity(value) {
  return new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function gardenName(garden) {
  return garden.nome || garden.name || 'Horta sem nome';
}

function bedName(bed) {
  return bed.nome || bed.name || 'Canteiro sem nome';
}

function plantingName(planting, wikiPlants) {
  const plant = wikiPlants.find(item => String(item.id) === String(planting.wikiId || planting.wiki_id));
  return plant?.nome || planting.plantName || planting.nome_planta || 'Cultivo';
}

function renderCostForm(entry, gardens, beds, plantings, wikiPlants) {
  const gardenId = entry?.gardenId || '';
  const bedId = entry?.bedId || '';
  const plantingId = entry?.plantingId || '';
  const availableBeds = beds.filter(bed => !gardenId || String(bed.gardenId || bed.garden_id) === String(gardenId));
  const availablePlantings = plantings.filter(planting => (!bedId || String(planting.bedId || planting.bed_id) === String(bedId))
    && (!gardenId || String(planting.gardenId || planting.garden_id) === String(gardenId)));
  return `
    <article class="card economics-form-card">
      <h3>${entry ? 'Editar despesa' : 'Registar despesa'}</h3>
      <form class="record-form" id="cost-form" data-id="${escapeHTML(entry?.id || '')}">
        <div class="wiki-form-grid">
          <label class="form-field form-field--wide"><span>Descrição *</span><input name="description" maxlength="160" required value="${escapeHTML(entry?.description || '')}" placeholder="Ex.: composto para os tomates"></label>
          <label class="form-field"><span>Valor (€) *</span><input name="amount" type="number" min="0.01" step="0.01" required value="${escapeHTML(entry?.amount ?? '')}" placeholder="Ex.: 8,50"></label>
          <label class="form-field"><span>Categoria</span><select name="category">${COST_CATEGORIES.map(category => `<option value="${escapeHTML(category)}"${(entry?.category || 'Outro') === category ? ' selected' : ''}>${escapeHTML(category)}</option>`).join('')}</select></label>
          <label class="form-field"><span>Data</span><input name="date" type="date" required value="${escapeHTML(entry?.date || todayValue())}"></label>
          <label class="form-field"><span>Horta (opcional)</span><select name="gardenId"><option value="">Sem horta associada</option>${gardens.map(garden => `<option value="${escapeHTML(garden.id)}"${String(gardenId) === String(garden.id) ? ' selected' : ''}>${escapeHTML(gardenName(garden))}</option>`).join('')}</select></label>
          <label class="form-field"><span>Canteiro (opcional)</span><select name="bedId" data-selected="${escapeHTML(bedId)}"><option value="">Sem canteiro associado</option>${availableBeds.map(bed => `<option value="${escapeHTML(bed.id)}"${String(bedId) === String(bed.id) ? ' selected' : ''}>${escapeHTML(bedName(bed))}</option>`).join('')}</select></label>
          <label class="form-field form-field--wide"><span>Cultivo associado (opcional)</span><select name="plantingId" data-selected="${escapeHTML(plantingId)}"><option value="">Sem cultivo associado</option>${availablePlantings.map(planting => `<option value="${escapeHTML(planting.id)}"${String(plantingId) === String(planting.id) ? ' selected' : ''}>${escapeHTML(plantingName(planting, wikiPlants))}</option>`).join('')}</select></label>
        </div>
        <div class="dialog-actions">
          ${entry ? '<button class="button button-secondary" type="button" data-action="cancel-cost-edit">Cancelar</button>' : ''}
          <button class="button button-primary" type="submit">${entry ? 'Guardar alterações' : 'Guardar despesa'}</button>
        </div>
      </form>
    </article>
  `;
}

function prepareCostRelations(form, gardens, beds, plantings, wikiPlants) {
  if (!form) return;
  const gardenId = form.elements.gardenId.value;
  const selectedBedId = form.elements.bedId.dataset.selected || form.elements.bedId.value;
  const selectedPlantingId = form.elements.plantingId.dataset.selected || form.elements.plantingId.value;
  const availableBeds = beds.filter(bed => !gardenId || String(bed.gardenId || bed.garden_id) === String(gardenId));
  form.elements.bedId.innerHTML = '<option value="">Sem canteiro associado</option>' + availableBeds.map(bed => `<option value="${escapeHTML(bed.id)}">${escapeHTML(bedName(bed))}</option>`).join('');
  if (availableBeds.some(bed => String(bed.id) === String(selectedBedId))) form.elements.bedId.value = selectedBedId;
  const bedId = form.elements.bedId.value;
  const availablePlantings = plantings.filter(planting => (!bedId || String(planting.bedId || planting.bed_id) === String(bedId))
    && (!gardenId || String(planting.gardenId || planting.garden_id) === String(gardenId)));
  form.elements.plantingId.innerHTML = '<option value="">Sem cultivo associado</option>' + availablePlantings.map(planting => `<option value="${escapeHTML(planting.id)}">${escapeHTML(plantingName(planting, wikiPlants))}</option>`).join('');
  if (availablePlantings.some(planting => String(planting.id) === String(selectedPlantingId))) form.elements.plantingId.value = selectedPlantingId;
  form.elements.bedId.dataset.selected = '';
  form.elements.plantingId.dataset.selected = '';
}

function associatedBedId(record, plantings) {
  if (record.bedId || record.bed_id) return record.bedId || record.bed_id;
  const plantingId = record.plantingId || record.planting_id;
  return plantings.find(planting => String(planting.id) === String(plantingId))?.bedId || '';
}

function associatedGardenId(record, beds, plantings) {
  if (record.gardenId || record.garden_id) return record.gardenId || record.garden_id;
  const bedId = associatedBedId(record, plantings);
  const bed = beds.find(item => String(item.id) === String(bedId));
  return bed?.gardenId || bed?.garden_id || '';
}

function locationGroup(record, beds, gardens, plantings) {
  const bedId = associatedBedId(record, plantings);
  if (bedId) {
    const bed = beds.find(item => String(item.id) === String(bedId));
    const gardenId = associatedGardenId(record, beds, plantings);
    const garden = gardens.find(item => String(item.id) === String(gardenId));
    return {
      key: `bed:${bedId}`,
      label: [garden && gardenName(garden), bed && bedName(bed)].filter(Boolean).join(' · ') || 'Canteiro sem nome'
    };
  }
  const gardenId = associatedGardenId(record, beds, plantings);
  if (gardenId) {
    const garden = gardens.find(item => String(item.id) === String(gardenId));
    return { key: `garden:${gardenId}`, label: garden ? gardenName(garden) : 'Horta' };
  }
  return { key: 'unassigned', label: 'Sem horta/canteiro associado' };
}

export async function renderEconomics(root) {
  let costs;
  let harvests;
  let gardens;
  let beds;
  let plantings;
  let wikiPlants;
  try {
    [costs, harvests, gardens, beds, plantings, wikiPlants] = await Promise.all([
      DB.getAll(STORES.COSTS),
      DB.getAll(STORES.HARVESTS),
      DB.getAll(STORES.GARDENS),
      DB.getAll(STORES.BEDS),
      DB.getAll(STORES.PLANTINGS),
      DB.getAll(STORES.WIKI)
    ]);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar custos e rendimento</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    return;
  }

  let editingCost = null;
  function render() {
    const revenue = harvests.reduce((sum, entry) => {
      const unitValue = Number(entry.unitValue);
      return sum + (Number.isFinite(unitValue) && unitValue > 0 ? (Number(entry.quantity) || 0) * unitValue : 0);
    }, 0);
    const expenses = costs.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
    const groups = new Map();
    const getGroup = record => {
      const location = locationGroup(record, beds, gardens, plantings);
      if (!groups.has(location.key)) groups.set(location.key, { ...location, costs: 0, revenue: 0, yields: new Map() });
      return groups.get(location.key);
    };
    costs.forEach(entry => {
      getGroup(entry).costs += Number(entry.amount) || 0;
    });
    harvests.forEach(entry => {
      const group = getGroup(entry);
      const crop = entry.cropName || 'Colheita sem nome';
      const unit = entry.unit || 'kg';
      const key = `${crop}\u0000${unit}`;
      group.yields.set(key, (group.yields.get(key) || 0) + (Number(entry.quantity) || 0));
      const unitValue = Number(entry.unitValue);
      if (Number.isFinite(unitValue) && unitValue > 0) group.revenue += (Number(entry.quantity) || 0) * unitValue;
    });
    const sortedGroups = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'pt-PT'));
    const sortedCosts = [...costs].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0));
    root.innerHTML = `
      <section class="economics-view">
        <div class="view-heading">
          <div><p class="eyebrow">CUSTOS E PRODUÇÃO</p><h2>Rendimento</h2><p class="muted">Acompanha despesas e valor estimado das colheitas. Só entram na receita os registos de colheita com valor por unidade definido.</p></div>
          <button class="button button-secondary" type="button" data-action="open-harvests">＋ Registar colheita</button>
        </div>
        ${renderCostForm(editingCost, gardens, beds, plantings, wikiPlants)}
        <div class="record-summary">
          <article class="card record-summary__item"><span>Receita registada</span><strong>${escapeHTML(formatCurrency(revenue))}</strong></article>
          <article class="card record-summary__item"><span>Despesas registadas</span><strong>${escapeHTML(formatCurrency(expenses))}</strong></article>
          <article class="card record-summary__item"><span>Saldo estimado</span><strong>${escapeHTML(formatCurrency(revenue - expenses))}</strong></article>
        </div>
        <p class="economics-note">O saldo é uma estimativa com base nos registos introduzidos; não inclui colheitas sem preço, trabalho ou custos não registados.</p>
        <article class="card economics-performance">
          <h3>Produção por horta e canteiro</h3>
          ${sortedGroups.length ? `<div class="economics-table-wrap"><table class="economics-table">
            <thead><tr><th>Local</th><th>Colheitas registadas</th><th>Receita</th><th>Custos</th><th>Saldo</th></tr></thead>
            <tbody>${sortedGroups.map(group => {
              const yields = [...group.yields.entries()].map(([key, amount]) => {
                const [crop, unit] = key.split('\u0000');
                return `${crop}: ${formatQuantity(amount)} ${unit}`;
              }).join(' · ');
              return `<tr><th scope="row">${escapeHTML(group.label)}</th><td>${escapeHTML(yields || '—')}</td><td>${escapeHTML(formatCurrency(group.revenue))}</td><td>${escapeHTML(formatCurrency(group.costs))}</td><td>${escapeHTML(formatCurrency(group.revenue - group.costs))}</td></tr>`;
            }).join('')}</tbody>
          </table></div>` : '<p class="muted">Ainda não há despesas nem colheitas para comparar. Associa os registos a uma horta ou canteiro para ver a análise por local.</p>'}
        </article>
        <div class="view-heading economics-expenses-heading"><div><h3>Despesas</h3><p class="muted">Registos ligados a uma horta, canteiro ou cultivo aparecem na análise por local.</p></div></div>
        <div class="record-list">
          ${sortedCosts.length ? sortedCosts.map(entry => {
            const location = locationGroup(entry, beds, gardens, plantings).label;
            const plantingId = entry.plantingId || '';
            const planting = plantings.find(item => String(item.id) === String(plantingId));
            const crop = planting ? plantingName(planting, wikiPlants) : '';
            return `<article class="card record-card">
              <div class="record-card__heading">
                <div><p class="eyebrow">${escapeHTML(formatDate(entry.date || ''))} · ${escapeHTML(entry.category || 'Outro')}</p><h3>${escapeHTML(entry.description || 'Despesa')}</h3>
                  <p class="muted">${escapeHTML(formatCurrency(entry.amount))} · ${escapeHTML(location)}${crop ? ` · ${escapeHTML(crop)}` : ''}</p></div>
                <div class="record-card__actions">
                  <button class="button button-quiet" type="button" data-action="edit-cost" data-id="${escapeHTML(entry.id)}">Editar</button>
                  <button class="button button-quiet button-danger" type="button" data-action="delete-cost" data-id="${escapeHTML(entry.id)}">Apagar</button>
                </div>
              </div>
            </article>`;
          }).join('') : '<article class="card"><div class="empty-state"><div><span class="empty-state__icon">🪙</span><strong>Ainda não há despesas registadas.</strong><p class="muted">Adiciona os custos de sementes, substrato, adubo ou materiais.</p></div></div></article>'}
        </div>
      </section>
    `;
    prepareCostRelations(root.querySelector('#cost-form'), gardens, beds, plantings, wikiPlants);
  }

  render();
  root.onchange = event => {
    if (!event.target.matches('#cost-form select[name="gardenId"], #cost-form select[name="bedId"]')) return;
    prepareCostRelations(event.target.form, gardens, beds, plantings, wikiPlants);
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('#cost-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const amount = Number(values.amount);
    if (!values.description.trim() || !values.date || !Number.isFinite(amount) || amount <= 0) {
      showToast('Indica uma descrição, data e valor válido superior a zero.');
      return;
    }
    const previous = costs.find(entry => String(entry.id) === form.dataset.id);
    const now = Date.now();
    try {
      await DB.put(STORES.COSTS, {
        ...(previous || {}),
        id: previous?.id || crypto.randomUUID(),
        description: values.description.trim(),
        category: values.category,
        amount,
        date: values.date,
        gardenId: values.gardenId,
        bedId: values.bedId,
        plantingId: values.plantingId,
        createdAt: previous?.createdAt || now,
        updatedAt: now
      });
      costs = await DB.getAll(STORES.COSTS);
      editingCost = null;
      render();
      showToast(previous ? 'Despesa atualizada' : 'Despesa registada');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar a despesa.');
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'open-harvests') {
      document.querySelector('[data-nav="colheitas"]')?.click();
      return;
    }
    if (button.dataset.action === 'cancel-cost-edit') {
      editingCost = null;
      render();
      return;
    }
    const entry = costs.find(item => String(item.id) === button.dataset.id);
    if (button.dataset.action === 'edit-cost' && entry) {
      editingCost = entry;
      render();
    } else if (button.dataset.action === 'delete-cost' && entry) {
      if (!confirm(`Apagar a despesa “${entry.description}”? Poderá ser recuperada pela Lixeira durante ${TRASH_RETENTION_DAYS} dias.`)) return;
      try {
        await DB.delete(STORES.COSTS, entry.id);
        costs = await DB.getAll(STORES.COSTS);
        editingCost = null;
        render();
        showToast('Despesa movida para a Lixeira');
      } catch (error) {
        console.error(error);
        showToast('Não foi possível apagar a despesa.');
      }
    }
  };
}
