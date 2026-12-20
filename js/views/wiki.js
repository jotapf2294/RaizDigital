import { DB, STORES } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const CATEGORIES = ['Hortícolas', 'Aromáticas', 'Fruteiras', 'Leguminosas', 'Cereais', 'Outras'];
const fields = [
  ['nome', 'Nome comum', true],
  ['nomeCientifico', 'Nome científico'],
  ['familia', 'Família botânica'],
  ['categoria', 'Categoria'],
  ['tags', 'Tags (separadas por vírgulas)'],
  ['ciclo', 'Ciclo de vida'],
  ['diasColheita', 'Dias até à colheita (ou intervalo)'],
  ['epocaSemear', 'Época de sementeira'],
  ['epocaPlantacao', 'Época de plantação/transplante'],
  ['espacamento', 'Espaçamento'],
  ['luz', 'Exposição solar'],
  ['rega', 'Necessidades de água e rega'],
  ['solo', 'Solo ideal'],
  ['ph', 'pH'],
  ['amigos', 'Consociações amigas (separadas por vírgulas)'],
  ['inimigos', 'Consociações a evitar (separadas por vírgulas)'],
  ['pragas', 'Pragas e doenças comuns (separadas por vírgulas)'],
  ['notas', 'Notas práticas'],
  ['fontes', 'Fontes (uma por linha)']
];

const valueOf = (plant, camel, legacy) => plant[camel] ?? plant[legacy] ?? '';

function normalisePlant(plant) {
  const category = valueOf(plant, 'categoria', 'categoria') || 'Outras';
  return {
    ...plant,
    nome: plant.nome || '',
    nomeCientifico: valueOf(plant, 'nomeCientifico', 'nome_cientifico'),
    categoria: category,
    familia: plant.familia || '',
    tags: Array.isArray(plant.tags) ? plant.tags : [category, plant.familia].filter(Boolean),
    ciclo: plant.ciclo || '',
    diasColheita: plant.diasColheita ?? plant.dias_colheita ?? '',
    epocaSemear: valueOf(plant, 'epocaSemear', 'epoca_sementeira'),
    epocaPlantacao: valueOf(plant, 'epocaPlantacao', 'epoca_plantio'),
    espacamento: plant.espacamento || '',
    luz: plant.luz || plant.sol || '',
    rega: plant.rega || '',
    solo: plant.solo || '',
    ph: plant.ph || '',
    amigos: normaliseList(plant.amigos),
    inimigos: normaliseList(plant.inimigos),
    pragas: normaliseList(plant.pragas || plant.pragas_comuns),
    notas: plant.notas || '',
    fontes: normaliseList(plant.fontes)
  };
}

function parseList(value) {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function normaliseList(value) {
  if (Array.isArray(value)) return value;
  return typeof value === 'string' ? parseList(value) : [];
}

function renderField(field, plant = {}) {
  const [name, label, required] = field;
  const current = ['tags', 'amigos', 'inimigos', 'pragas', 'fontes'].includes(name)
    ? (Array.isArray(plant[name]) ? plant[name].join(name === 'fontes' ? '\n' : ', ') : plant[name] || '')
    : plant[name] || '';
  const escaped = escapeHTML(current);

  if (name === 'categoria') {
    return `<label class="form-field"><span>${label}</span><input name="${name}" list="wiki-categories" value="${escaped}" required><datalist id="wiki-categories">${CATEGORIES.map(category => `<option value="${category}"></option>`).join('')}</datalist></label>`;
  }

  const multiline = ['notas', 'fontes'].includes(name);
  return `<label class="form-field"><span>${label}</span>${multiline
    ? `<textarea name="${name}" rows="${name === 'notas' ? 3 : 2}" ${required ? 'required' : ''}>${escaped}</textarea>`
    : `<input name="${name}" value="${escaped}" ${required ? 'required' : ''}>`}</label>`;
}

function renderEditor(plant = null) {
  const current = plant || {};
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">WIKI BOTÂNICA</p><h2>${plant ? 'Editar ficha' : 'Nova planta'}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <form class="wiki-form" data-id="${escapeHTML(plant?.id || '')}">
      <div class="wiki-form-grid">
        ${fields.map(field => renderField(field, current)).join('')}
      </div>
      <p class="form-help">Usa fontes concretas para confirmar valores que variam por cultivar e região.</p>
      <div class="dialog-actions">
        <button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button>
        <button class="button button-primary" type="submit">Guardar ficha</button>
      </div>
    </form>
  `;
}

function renderDetails(plant) {
  const list = items => Array.isArray(items) && items.length ? items.map(escapeHTML).join(', ') : 'Não indicado';
  const detail = (label, value) => `<div class="wiki-detail"><span>${label}</span><strong>${escapeHTML(value || 'Não indicado')}</strong></div>`;
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">${escapeHTML(plant.categoria)} · ${escapeHTML(plant.familia || 'Família não indicada')}</p><h2>${escapeHTML(plant.nome)}</h2><p class="muted"><em>${escapeHTML(plant.nomeCientifico || 'Nome científico não indicado')}</em></p></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <div class="tag-list">${plant.tags.map(tag => `<span class="tag">${escapeHTML(tag)}</span>`).join('')}</div>
    <div class="wiki-details-grid">
      ${detail('Ciclo', plant.ciclo)}
      ${detail('Dias até à colheita', plant.diasColheita)}
      ${detail('Sementeira', plant.epocaSemear)}
      ${detail('Plantação / transplante', plant.epocaPlantacao)}
      ${detail('Espaçamento', plant.espacamento)}
      ${detail('Luz', plant.luz)}
      ${detail('Rega', plant.rega)}
      ${detail('Solo', plant.solo)}
      ${detail('pH', plant.ph)}
      ${detail('Consociações amigas', list(plant.amigos))}
      ${detail('Consociações a evitar', list(plant.inimigos))}
      ${detail('Pragas e doenças', list(plant.pragas))}
      ${detail('Notas práticas', plant.notas)}
      ${detail('Fontes', list(plant.fontes))}
    </div>
    <div class="dialog-actions">
      <button class="button button-danger" type="button" data-action="delete-plant" data-id="${escapeHTML(plant.id)}">Apagar ficha</button>
      <button class="button button-primary" type="button" data-action="edit-plant" data-id="${escapeHTML(plant.id)}">Editar ficha</button>
    </div>
  `;
}

function getPlantTags(plant) {
  return normalisePlant(plant).tags;
}

function renderPlantList(plants, category, tag, query) {
  const filtered = plants.map(normalisePlant).filter(plant => {
    if (category && plant.categoria !== category) return false;
    if (tag && !getPlantTags(plant).includes(tag)) return false;
    if (!query) return true;
    const text = [
      plant.nome, plant.nomeCientifico, plant.familia, plant.categoria,
      ...getPlantTags(plant), ...(Array.isArray(plant.pragas) ? plant.pragas : [plant.pragas])
    ].join(' ').toLocaleLowerCase('pt-PT');
    return text.includes(query);
  });

  if (!filtered.length) return '<div class="empty-state card"><div><span class="empty-state__icon">🔎</span><strong>Não há plantas para estes filtros.</strong></div></div>';

  const groups = new Map();
  filtered.forEach(plant => {
    if (!groups.has(plant.categoria)) groups.set(plant.categoria, []);
    groups.get(plant.categoria).push(plant);
  });

  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-PT')).map(([name, group]) => `
    <section class="wiki-category">
      <header class="wiki-category__heading"><h2>${escapeHTML(name)}</h2><span class="badge">${group.length}</span></header>
      <div class="wiki-grid">${group.map(plant => `
        <article class="wiki-card card">
          <div class="wiki-card__copy">
            <h3>${escapeHTML(plant.nome)}</h3>
            <p class="muted"><em>${escapeHTML(plant.nomeCientifico || 'Nome científico não indicado')}</em></p>
            <p class="wiki-card__meta">${escapeHTML(plant.familia || 'Família não indicada')} · ${escapeHTML(plant.ciclo || 'Ciclo não indicado')}</p>
            <div class="tag-list">${getPlantTags(plant).map(item => `<button class="tag tag-button" type="button" data-action="filter-tag" data-tag="${escapeHTML(item)}">${escapeHTML(item)}</button>`).join('')}</div>
          </div>
          <div class="wiki-card__actions">
            <button class="button button-secondary" type="button" data-action="show-plant" data-id="${escapeHTML(plant.id)}">Detalhes</button>
            <button class="button button-quiet" type="button" data-action="edit-plant" data-id="${escapeHTML(plant.id)}">Editar</button>
            <button class="button button-quiet button-danger" type="button" data-action="delete-plant" data-id="${escapeHTML(plant.id)}">Apagar</button>
          </div>
        </article>
      `).join('')}</div>
    </section>
  `).join('');
}

export async function renderWiki(root) {
  let plants = await DB.getAll(STORES.WIKI);
  root.innerHTML = `
    <section class="wiki-view">
      <div class="view-heading">
        <div><p class="eyebrow">REFERÊNCIA DE CULTIVO</p><h2>Biblioteca botânica</h2><p class="muted">Consulta, organiza e mantém as fichas das tuas culturas.</p></div>
        <button class="button button-primary" type="button" data-action="new-plant">＋ Nova planta</button>
      </div>
      <div class="wiki-filters card">
        <label class="filter-field"><span>Pesquisar</span><input id="wiki-search" type="search" placeholder="Nome, família, praga ou tag"></label>
        <label class="filter-field"><span>Categoria</span><select id="wiki-category"><option value="">Todas</option></select></label>
        <label class="filter-field"><span>Tag</span><select id="wiki-tag"><option value="">Todas</option></select></label>
        <span class="wiki-count" id="wiki-count"></span>
      </div>
      <div id="wiki-list"></div>
      <dialog class="app-dialog" id="wiki-dialog"><div class="dialog-content" id="wiki-dialog-content"></div></dialog>
    </section>
  `;

  const list = root.querySelector('#wiki-list');
  const dialog = root.querySelector('#wiki-dialog');
  const dialogContent = root.querySelector('#wiki-dialog-content');
  const categoryFilter = root.querySelector('#wiki-category');
  const tagFilter = root.querySelector('#wiki-tag');
  const search = root.querySelector('#wiki-search');

  function populateFilters() {
    const categories = [...new Set(plants.map(plant => normalisePlant(plant).categoria))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    const tags = [...new Set(plants.flatMap(getPlantTags))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    categoryFilter.innerHTML = '<option value="">Todas</option>' + categories.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
    tagFilter.innerHTML = '<option value="">Todas</option>' + tags.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
  }

  function refreshList() {
    list.innerHTML = renderPlantList(plants, categoryFilter.value, tagFilter.value, search.value.trim().toLocaleLowerCase('pt-PT'));
    root.querySelector('#wiki-count').textContent = `${plants.length} fichas`;
  }

  function openEditor(plant = null) {
    dialogContent.innerHTML = renderEditor(plant ? normalisePlant(plant) : null);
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
    const plant = plants.find(item => String(item.id) === button.dataset.id);
    switch (button.dataset.action) {
      case 'new-plant':
        openEditor();
        break;
      case 'show-plant':
        if (plant) {
          dialogContent.innerHTML = renderDetails(normalisePlant(plant));
          dialog.showModal();
        }
        break;
      case 'edit-plant':
        if (plant) openEditor(plant);
        break;
      case 'delete-plant':
        if (plant && confirm(`Apagar a ficha de “${plant.nome}”? Poderá ser recuperada pela Lixeira durante 30 dias.`)) {
          try {
            const plantings = await DB.getAll(STORES.PLANTINGS);
            const linked = plantings.filter(item => String(item.wikiId || item.wiki_id || item.planta_id) === String(plant.id));
            if (linked.length) {
              showToast(`Esta planta está associada a ${linked.length} cultivo(s). Remove primeiro os cultivos.`);
              break;
            }
            await DB.delete(STORES.WIKI, plant.id);
            plants = plants.filter(item => item.id !== plant.id);
            populateFilters();
            refreshList();
            if (dialog.open) dialog.close();
            showToast('Ficha apagada');
          } catch (error) {
            console.error(error);
            showToast('Não foi possível apagar a ficha.');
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
    if (!event.target.matches('.wiki-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target).entries());
    const id = event.target.dataset.id || crypto.randomUUID();
    const previous = plants.find(plant => String(plant.id) === id);
    const now = Date.now();
    const plant = {
      ...(previous || {}),
      id,
      nome: values.nome.trim(),
      nomeCientifico: values.nomeCientifico.trim(),
      familia: values.familia.trim(),
      categoria: values.categoria.trim() || 'Outras',
      tags: parseList(values.tags),
      ciclo: values.ciclo.trim(),
      diasColheita: values.diasColheita.trim(),
      epocaSemear: values.epocaSemear.trim(),
      epocaPlantacao: values.epocaPlantacao.trim(),
      espacamento: values.espacamento.trim(),
      luz: values.luz.trim(),
      rega: values.rega.trim(),
      solo: values.solo.trim(),
      ph: values.ph.trim(),
      amigos: parseList(values.amigos),
      inimigos: parseList(values.inimigos),
      pragas: parseList(values.pragas),
      notas: values.notas.trim(),
      fontes: parseList(values.fontes),
      updatedAt: now,
      createdAt: previous?.createdAt || now
    };

    try {
      await DB.put(STORES.WIKI, plant);
      plants = await DB.getAll(STORES.WIKI);
      populateFilters();
      refreshList();
      dialog.close();
      showToast(previous ? 'Ficha atualizada' : 'Planta adicionada à Wiki');
    } catch (error) {
      console.error(error);
      showToast('Não foi possível guardar a ficha.');
    }
  };

  populateFilters();
  refreshList();
}
