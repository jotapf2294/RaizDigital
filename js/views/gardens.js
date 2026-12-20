import { DB, STORES } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const GARDEN_CATEGORIES = ['Horta', 'Estufa', 'Varanda', 'Interior', 'Outro'];
const BED_CATEGORIES = ['Canteiro', 'Vasos', 'Estufa', 'Viveiro', 'Outro'];

function parseList(value) {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function normaliseGarden(garden) {
  return {
    ...garden,
    nome: garden.nome || garden.name || '',
    category: garden.category || garden.tipo || 'Horta',
    areaM2: garden.areaM2 ?? garden.area_m2 ?? '',
    exposure: garden.exposure || garden.exposicao || '',
    soil: garden.soil || garden.solo || garden.substrato || '',
    notes: garden.notes || garden.notas || '',
    tags: Array.isArray(garden.tags) ? garden.tags : []
  };
}

function normaliseBed(bed) {
  return {
    ...bed,
    nome: bed.nome || bed.name || '',
    category: bed.category || bed.tipo || 'Canteiro',
    areaM2: bed.areaM2 ?? bed.area_m2 ?? '',
    exposure: bed.exposure || bed.exposicao || '',
    soil: bed.soil || bed.solo || bed.substrato || '',
    notes: bed.notes || bed.notas || '',
    tags: Array.isArray(bed.tags) ? bed.tags : []
  };
}

function renderTags(tags) {
  return tags.map(tag => `<button class="tag tag-button" type="button" data-action="filter-tag" data-tag="${escapeHTML(tag)}">${escapeHTML(tag)}</button>`).join('');
}

function renderGardenForm(garden = null) {
  const item = normaliseGarden(garden || {});
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">HORTAS</p><h2>${garden ? 'Editar horta' : 'Nova horta'}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <form class="garden-form" data-id="${escapeHTML(garden?.id || '')}">
      <div class="wiki-form-grid">
        <label class="form-field"><span>Nome *</span><input name="nome" value="${escapeHTML(item.nome)}" required></label>
        <label class="form-field"><span>Categoria</span><input name="category" list="garden-categories" value="${escapeHTML(item.category)}" required><datalist id="garden-categories">${GARDEN_CATEGORIES.map(value => `<option value="${value}"></option>`).join('')}</datalist></label>
        <label class="form-field"><span>Área total (m²)</span><input name="areaM2" type="number" min="0" step="0.1" value="${escapeHTML(item.areaM2)}"></label>
        <label class="form-field"><span>Exposição solar</span><input name="exposure" value="${escapeHTML(item.exposure)}" placeholder="Sol pleno, meia-sombra..."></label>
        <label class="form-field form-field--wide"><span>Solo / substrato</span><textarea name="soil" rows="2">${escapeHTML(item.soil)}</textarea></label>
        <label class="form-field form-field--wide"><span>Tags (separadas por vírgulas)</span><input name="tags" value="${escapeHTML(item.tags.join(', '))}" placeholder="casa, exterior, mediterrânico"></label>
        <label class="form-field form-field--wide"><span>Notas</span><textarea name="notes" rows="3">${escapeHTML(item.notes)}</textarea></label>
      </div>
      <div class="dialog-actions">
        <button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button>
        <button class="button button-primary" type="submit">Guardar horta</button>
      </div>
    </form>
  `;
}

function renderBedForm(garden, bed = null) {
  const item = normaliseBed(bed || {});
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">${escapeHTML(garden.nome)}</p><h2>${bed ? 'Editar canteiro' : 'Novo canteiro'}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <form class="bed-form" data-id="${escapeHTML(bed?.id || '')}" data-garden-id="${escapeHTML(garden.id)}">
      <div class="wiki-form-grid">
        <label class="form-field"><span>Nome *</span><input name="nome" value="${escapeHTML(item.nome)}" required></label>
        <label class="form-field"><span>Tipo</span><input name="category" list="bed-categories" value="${escapeHTML(item.category)}" required><datalist id="bed-categories">${BED_CATEGORIES.map(value => `<option value="${value}"></option>`).join('')}</datalist></label>
        <label class="form-field"><span>Área (m²)</span><input name="areaM2" type="number" min="0" step="0.1" value="${escapeHTML(item.areaM2)}"></label>
        <label class="form-field"><span>Exposição solar</span><input name="exposure" value="${escapeHTML(item.exposure)}" placeholder="Sol pleno, meia-sombra..."></label>
        <label class="form-field form-field--wide"><span>Solo / substrato</span><textarea name="soil" rows="2">${escapeHTML(item.soil)}</textarea></label>
        <label class="form-field form-field--wide"><span>Tags (separadas por vírgulas)</span><input name="tags" value="${escapeHTML(item.tags.join(', '))}" placeholder="tomates, aromáticas..."></label>
        <label class="form-field form-field--wide"><span>Notas</span><textarea name="notes" rows="3">${escapeHTML(item.notes)}</textarea></label>
      </div>
      <div class="dialog-actions">
        <button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button>
        <button class="button button-primary" type="submit">Guardar canteiro</button>
      </div>
    </form>
  `;
}

function renderGardenList(gardens, beds, category, tag, query) {
  const filtered = gardens.map(normaliseGarden).filter(garden => {
    if (category && garden.category !== category) return false;
    const gardenBeds = beds.filter(bed => String(bed.gardenId || bed.garden_id) === String(garden.id)).map(normaliseBed);
    if (tag && !garden.tags.includes(tag) && !gardenBeds.some(bed => bed.tags.includes(tag))) return false;
    if (!query) return true;
    const bedText = gardenBeds.flatMap(bed => [bed.nome, bed.category, bed.exposure, bed.soil, bed.notes, ...bed.tags]);
    return [garden.nome, garden.category, garden.exposure, garden.soil, garden.notes, ...garden.tags, ...bedText]
      .join(' ').toLocaleLowerCase('pt-PT').includes(query);
  });

  if (!filtered.length) {
    return '<div class="empty-state card"><div><span class="empty-state__icon">🌱</span><strong>Não há hortas para estes filtros.</strong></div></div>';
  }

  const groups = new Map();
  filtered.forEach(garden => {
    if (!groups.has(garden.category)) groups.set(garden.category, []);
    groups.get(garden.category).push(garden);
  });

  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-PT')).map(([name, group]) => `
    <section class="wiki-category">
      <header class="wiki-category__heading"><h2>${escapeHTML(name)}</h2><span class="badge">${group.length}</span></header>
      <div class="garden-grid">${group.map(garden => {
        const gardenBeds = beds.filter(bed => String(bed.gardenId || bed.garden_id) === String(garden.id)).map(normaliseBed);
        return `
          <article class="garden-card card">
            <header class="garden-card__heading">
              <div><h3>${escapeHTML(garden.nome)}</h3><p class="muted">${garden.areaM2 ? `${escapeHTML(garden.areaM2)} m² · ` : ''}${escapeHTML(garden.exposure || 'Exposição por definir')}</p></div>
              <button class="button button-quiet" type="button" data-action="edit-garden" data-id="${escapeHTML(garden.id)}">Editar horta</button>
            </header>
            <div class="garden-facts">
              <div><span>Solo / substrato</span><strong>${escapeHTML(garden.soil || 'Por definir')}</strong></div>
              ${garden.notes ? `<div><span>Notas</span><strong>${escapeHTML(garden.notes)}</strong></div>` : ''}
            </div>
            <div class="tag-list">${renderTags(garden.tags)}</div>
            <div class="bed-section">
              <div class="bed-section__heading"><h4>Canteiros</h4><button class="button button-secondary" type="button" data-action="new-bed" data-garden-id="${escapeHTML(garden.id)}">＋ Adicionar</button></div>
              ${gardenBeds.length ? `<div class="bed-list">${gardenBeds.map(bed => `
                <div class="bed-row">
                  <div><strong>${escapeHTML(bed.nome)}</strong><span>${escapeHTML(bed.category)}${bed.areaM2 ? ` · ${escapeHTML(bed.areaM2)} m²` : ''}</span><div class="tag-list">${renderTags(bed.tags)}</div></div>
                  <div class="bed-row__actions">
                    <button class="button button-quiet" type="button" data-action="edit-bed" data-id="${escapeHTML(bed.id)}">Editar</button>
                    <button class="button button-quiet button-danger" type="button" data-action="delete-bed" data-id="${escapeHTML(bed.id)}">Apagar</button>
                  </div>
                </div>
              `).join('')}</div>` : '<p class="muted">Ainda não há canteiros nesta horta.</p>'}
            </div>
          </article>
        `;
      }).join('')}</div>
    </section>
  `).join('');
}

export async function renderGardens(root) {
  let gardens = await DB.getAll(STORES.GARDENS);
  let beds = await DB.getAll(STORES.BEDS);
  root.innerHTML = `
    <section class="gardens-view">
      <div class="view-heading">
        <div><p class="eyebrow">ESPAÇOS DE CULTIVO</p><h2>As minhas hortas</h2><p class="muted">Organiza hortas, zonas e canteiros com os seus próprios detalhes e tags.</p></div>
        <button class="button button-primary" type="button" data-action="new-garden">＋ Nova horta</button>
      </div>
      <div class="wiki-filters card">
        <label class="filter-field"><span>Pesquisar</span><input id="garden-search" type="search" placeholder="Nome, solo, exposição ou tag"></label>
        <label class="filter-field"><span>Categoria</span><select id="garden-category"><option value="">Todas</option></select></label>
        <label class="filter-field"><span>Tag</span><select id="garden-tag"><option value="">Todas</option></select></label>
        <span class="wiki-count" id="garden-count"></span>
      </div>
      <div id="garden-list"></div>
      <dialog class="app-dialog" id="garden-dialog"><div class="dialog-content" id="garden-dialog-content"></div></dialog>
    </section>
  `;

  const list = root.querySelector('#garden-list');
  const dialog = root.querySelector('#garden-dialog');
  const dialogContent = root.querySelector('#garden-dialog-content');
  const categoryFilter = root.querySelector('#garden-category');
  const tagFilter = root.querySelector('#garden-tag');
  const search = root.querySelector('#garden-search');

  function populateFilters() {
    const categories = [...new Set(gardens.map(garden => normaliseGarden(garden).category))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    const tags = [...new Set(gardens.flatMap(garden => normaliseGarden(garden).tags))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    categoryFilter.innerHTML = '<option value="">Todas</option>' + categories.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
    tagFilter.innerHTML = '<option value="">Todas</option>' + tags.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
  }

  function refreshList() {
    list.innerHTML = renderGardenList(gardens, beds, categoryFilter.value, tagFilter.value, search.value.trim().toLocaleLowerCase('pt-PT'));
    root.querySelector('#garden-count').textContent = `${gardens.length} hortas`;
  }

  function openGardenEditor(garden = null) {
    dialogContent.innerHTML = renderGardenForm(garden);
    if (!dialog.open) dialog.showModal();
  }

  function openBedEditor(garden, bed = null) {
    dialogContent.innerHTML = renderBedForm(normaliseGarden(garden), bed);
    if (!dialog.open) dialog.showModal();
  }

  root.oninput = event => {
    if (event.target === search) refreshList();
  };
  root.onchange = event => {
    if (event.target === categoryFilter || event.target === tagFilter) refreshList();
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    const garden = gardens.find(item => String(item.id) === button.dataset.id);
    const bed = beds.find(item => String(item.id) === button.dataset.id);
    switch (button.dataset.action) {
      case 'new-garden':
        openGardenEditor();
        break;
      case 'edit-garden':
        if (garden) openGardenEditor(garden);
        break;
      case 'new-bed': {
        const parent = gardens.find(item => String(item.id) === button.dataset.gardenId);
        if (parent) openBedEditor(parent);
        break;
      }
      case 'edit-bed': {
        const parent = gardens.find(item => String(item.id) === String(bed?.gardenId || bed?.garden_id));
        if (bed && parent) openBedEditor(parent, bed);
        break;
      }
      case 'delete-bed':
        if (bed && confirm(`Apagar o canteiro “${bed.nome || bed.name}”?`)) {
          try {
            await DB.delete(STORES.BEDS, bed.id);
            beds = beds.filter(item => item.id !== bed.id);
            refreshList();
            showToast('Canteiro apagado');
          } catch (error) {
            console.error(error);
            showToast('Não foi possível apagar o canteiro.');
          }
        }
        break;
      case 'filter-tag':
        tagFilter.value = button.dataset.tag;
        refreshList();
        break;
      case 'close-dialog':
        dialog.close();
        break;
    }
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('.garden-form, .bed-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const now = Date.now();

    try {
      if (form.matches('.garden-form')) {
        const id = form.dataset.id || crypto.randomUUID();
        const previous = gardens.find(garden => String(garden.id) === id);
        await DB.put(STORES.GARDENS, {
          ...(previous || {}),
          id,
          nome: values.nome.trim(),
          category: values.category.trim() || 'Horta',
          areaM2: Number(values.areaM2) || 0,
          exposure: values.exposure.trim(),
          soil: values.soil.trim(),
          tags: parseList(values.tags),
          notes: values.notes.trim(),
          createdAt: previous?.createdAt || now,
          updatedAt: now
        });
        showToast(previous ? 'Horta atualizada' : 'Horta criada');
      } else {
        const id = form.dataset.id || crypto.randomUUID();
        const previous = beds.find(bed => String(bed.id) === id);
        await DB.put(STORES.BEDS, {
          ...(previous || {}),
          id,
          gardenId: form.dataset.gardenId,
          nome: values.nome.trim(),
          category: values.category.trim() || 'Canteiro',
          areaM2: Number(values.areaM2) || 0,
          exposure: values.exposure.trim(),
          soil: values.soil.trim(),
          tags: parseList(values.tags),
          notes: values.notes.trim(),
          createdAt: previous?.createdAt || now,
          updatedAt: now
        });
        showToast(previous ? 'Canteiro atualizado' : 'Canteiro criado');
      }

      gardens = await DB.getAll(STORES.GARDENS);
      beds = await DB.getAll(STORES.BEDS);
      populateFilters();
      refreshList();
      dialog.close();
    } catch (error) {
      console.error(error);
      showToast('Não foi possível guardar as alterações.');
    }
  };

  populateFilters();
  refreshList();
}
