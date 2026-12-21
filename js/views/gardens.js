import { DB, STORES } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';
import { renderWaterDiary } from './water.js';
import { renderInventory } from './inventory.js';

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

function wikiPlantDetails(plant) {
  if (!plant) return null;
  const list = value => Array.isArray(value) ? value : typeof value === 'string' ? parseList(value) : [];
  return {
    nome: plant.nome || '',
    nomeCientifico: plant.nomeCientifico || plant.nome_cientifico || '',
    categoria: plant.categoria || 'Outras',
    familia: plant.familia || '',
    ciclo: plant.ciclo || '',
    epocaSemear: plant.epocaSemear || plant.epoca_sementeira || '',
    epocaPlantacao: plant.epocaPlantacao || plant.epoca_plantio || '',
    espacamento: plant.espacamento || '',
    luz: plant.luz || plant.sol || '',
    rega: plant.rega || '',
    solo: plant.solo || '',
    ph: plant.ph || '',
    pragas: list(plant.pragas || plant.pragas_comuns),
    amigos: list(plant.amigos),
    inimigos: list(plant.inimigos),
    notas: plant.notas || '',
    fontes: list(plant.fontes)
  };
}

function renderPlantInfo(source) {
  const plant = wikiPlantDetails(source);
  if (!plant) return '<p class="muted">A ficha desta planta já não está disponível na Wiki.</p>';
  const detail = (label, value) => `<div class="wiki-detail"><span>${label}</span><strong>${escapeHTML(value || 'Não indicado')}</strong></div>`;
  const join = items => items.length ? items.join(', ') : 'Não indicado';
  return `
    <div class="plant-info-heading"><p class="eyebrow">${escapeHTML(plant.categoria)} · ${escapeHTML(plant.familia)}</p><h3>${escapeHTML(plant.nome)}</h3><p class="muted"><em>${escapeHTML(plant.nomeCientifico)}</em></p></div>
    <div class="wiki-details-grid">
      ${detail('Ciclo', plant.ciclo)}
      ${detail('Sementeira', plant.epocaSemear)}
      ${detail('Plantação / transplante', plant.epocaPlantacao)}
      ${detail('Espaçamento', plant.espacamento)}
      ${detail('Exposição solar', plant.luz)}
      ${detail('Rega', plant.rega)}
      ${detail('Solo', plant.solo)}
      ${detail('pH', plant.ph)}
      ${detail('Pragas e doenças', join(plant.pragas))}
      ${detail('Consociações amigas', join(plant.amigos))}
      ${detail('Consociações a evitar', join(plant.inimigos))}
      ${detail('Notas', plant.notas)}
      ${detail('Fontes', join(plant.fontes))}
    </div>
  `;
}

function dateInputValue(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function plantingDateLabel(value) {
  if (!value) return '';
  const date = new Date(typeof value === 'number' ? value : `${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-PT');
}

function isCompletedPlanting(planting) {
  return ['completed', 'complete', 'done', 'concluido', 'concluído', 'concluída', 'colhido', 'colhida', 'terminado']
    .includes(String(planting.status || '').toLocaleLowerCase('pt-PT'));
}

function rotationAdvice(bed, plant, plantings, wikiPlants) {
  const family = String(plant?.familia || '').trim();
  if (!family) return '<p class="muted">A família botânica não está indicada na ficha; não é possível avaliar a rotação.</p>';
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 3);
  const previous = plantings.filter(planting => {
    if (String(planting.bedId || planting.bed_id) !== String(bed.id)) return false;
    const linkedPlant = wikiPlants.find(item => String(item.id) === String(planting.wikiId || planting.wiki_id || planting.planta_id));
    const previousFamily = planting.family || linkedPlant?.familia || '';
    if (String(previousFamily).trim().toLocaleLowerCase('pt-PT') !== family.toLocaleLowerCase('pt-PT')) return false;
    const dateValue = planting.plantedAt || planting.sownAt;
    const date = new Date(typeof dateValue === 'number' ? dateValue : `${dateValue || ''}T12:00:00`);
    return !isCompletedPlanting(planting) || (!Number.isNaN(date.getTime()) && date >= cutoff);
  });
  if (!previous.length) {
    return `<p>Sem registos recentes da família <strong>${escapeHTML(family)}</strong> neste canteiro. A rotação continua a depender da época e das condições locais.</p>`;
  }
  const names = [...new Set(previous.map(planting => {
    const linkedPlant = wikiPlants.find(item => String(item.id) === String(planting.wikiId || planting.wiki_id || planting.planta_id));
    return linkedPlant?.nome || planting.plantName || planting.nome_planta || 'Cultivo anterior';
  }))];
  const familyKey = family.toLocaleLowerCase('pt-PT');
  const alternatives = [...new Set(wikiPlants
    .filter(item => {
      const alternativeFamily = String(item.familia || '').trim();
      return alternativeFamily && alternativeFamily.toLocaleLowerCase('pt-PT') !== familyKey;
    })
    .map(item => item.nome)
    .filter(Boolean))].slice(0, 3);
  return `<p>⚠️ Já houve cultivo recente da família <strong>${escapeHTML(family)}</strong> neste canteiro: ${escapeHTML(names.join(', '))}. Para reduzir a repetição, avalia uma cultura de outra família${alternatives.length ? ` (na Wiki: ${escapeHTML(alternatives.join(', '))})` : ''}, respeitando a época e as necessidades do local.</p>`;
}

function renderPlantingForm(garden, bed, plants, plantings) {
  if (!plants.length) {
    return `<div class="dialog-heading"><div><p class="eyebrow">${escapeHTML(garden.nome)} · ${escapeHTML(bed.nome)}</p><h2>Associar cultivo</h2></div><button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button></div><p class="muted">Adiciona primeiro uma planta à Wiki.</p>`;
  }
  const sortedPlants = [...plants].sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-PT'));
  const selected = sortedPlants[0];
  const selectedRotationAdvice = rotationAdvice(bed, selected, plantings, plants);
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">${escapeHTML(garden.nome)} · ${escapeHTML(bed.nome)}</p><h2>Associar cultivo</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <form class="planting-form" data-garden-id="${escapeHTML(garden.id)}" data-bed-id="${escapeHTML(bed.id)}">
      <label class="form-field"><span>Planta da Wiki</span><select name="wikiId" required>${sortedPlants.map(plant => `<option value="${escapeHTML(plant.id)}">${escapeHTML(plant.nome)}${plant.nomeCientifico ? ` · ${escapeHTML(plant.nomeCientifico)}` : ''}</option>`).join('')}</select></label>
      <div class="planting-preview" id="planting-preview">${renderPlantInfo(selected)}</div>
      <div class="rotation-advice${selectedRotationAdvice.includes('⚠️') ? ' rotation-advice--warning' : ''}" id="rotation-advice" aria-live="polite">${selectedRotationAdvice}</div>
      <div class="wiki-form-grid planting-fields">
        <label class="form-field"><span>Data de sementeira (opcional)</span><input name="sownAt" type="date"></label>
        <label class="form-field"><span>Data de plantação / transplante (opcional)</span><input name="plantedAt" type="date"><small class="form-help">Indica pelo menos a sementeira ou a plantação/transplante.</small></label>
        <label class="form-field"><span>Data de germinação (opcional)</span><input name="germinatedAt" type="date"></label>
        <label class="form-field"><span>Previsão de colheita (opcional)</span><input name="expectedHarvestAt" type="date"></label>
        <label class="form-field"><span>Quantidade</span><input name="quantity" type="number" min="1" step="1" value="1" required></label>
      </div>
      <div class="dialog-actions">
        <button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button>
        <button class="button button-primary" type="submit">Guardar cultivo</button>
      </div>
    </form>
  `;
}

function renderGardenList(gardens, beds, plantings, wikiPlants, category, tag, query) {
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
              <div class="garden-actions">
                <button class="button button-quiet" type="button" data-action="open-garden-water" data-garden-id="${escapeHTML(garden.id)}">Água</button>
                <button class="button button-quiet" type="button" data-action="edit-garden" data-id="${escapeHTML(garden.id)}">Editar</button>
                <button class="button button-quiet button-danger" type="button" data-action="delete-garden" data-id="${escapeHTML(garden.id)}">Apagar</button>
              </div>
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
                  <div class="bed-row__content">
                    <strong>${escapeHTML(bed.nome)}</strong><span>${escapeHTML(bed.category)}${bed.areaM2 ? ` · ${escapeHTML(bed.areaM2)} m²` : ''}</span>
                    <div class="tag-list">${renderTags(bed.tags)}</div>
                    <div class="bed-plantings">
                      ${plantings.filter(planting => String(planting.bedId || planting.bed_id) === String(bed.id)).map(planting => {
                        const wikiPlant = wikiPlants.find(plant => String(plant.id) === String(planting.wikiId || planting.wiki_id || planting.planta_id));
                        const plantName = wikiPlant?.nome || planting.plantName || planting.nome_planta || 'Planta sem ficha';
                                        const isFinished = isCompletedPlanting(planting);
                                        const stage = planting.stage || (isFinished ? 'concluido' : 'plantado');
                        const stageLabel = { semeado: 'Semeado', germinado: 'Germinado', transplantado: 'Transplantado', plantado: 'Plantado', concluido: 'Ciclo concluído' }[stage] || stage;
                        const nextStage = stage === 'semeado' ? 'Registar germinação' : stage === 'germinado' ? 'Registar transplante' : '';
                        const stageDates = [
                          planting.sownAt ? `semeado ${plantingDateLabel(planting.sownAt)}` : '',
                          planting.germinatedAt ? `germinado ${plantingDateLabel(planting.germinatedAt)}` : '',
                          planting.transplantedAt ? `transplantado ${plantingDateLabel(planting.transplantedAt)}` : '',
                          planting.expectedHarvestAt ? `colheita prevista ${plantingDateLabel(planting.expectedHarvestAt)}` : '',
                          planting.endedAt ? `concluído ${plantingDateLabel(planting.endedAt)}` : ''
                        ].filter(Boolean);
                        return `<div class="bed-planting">
                          <div><strong>${escapeHTML(plantName)}</strong><span>${escapeHTML(stageLabel)}${planting.plantedAt ? ` · plantado ${escapeHTML(plantingDateLabel(planting.plantedAt))}` : ''}${planting.quantity ? ` · qtd. ${escapeHTML(planting.quantity)}` : ''}</span>${stageDates.length ? `<small class="planting-dates">${stageDates.map(escapeHTML).join(' · ')}</small>` : ''}</div>
                          <div class="bed-row__actions">
                            ${nextStage && !isFinished ? `<button class="button button-quiet" type="button" data-action="advance-planting" data-id="${escapeHTML(planting.id)}">${nextStage}</button>` : ''}
                            ${!isFinished ? `<button class="button button-quiet" type="button" data-action="complete-planting" data-id="${escapeHTML(planting.id)}">Encerrar ciclo</button>` : ''}
                            <button class="button button-quiet" type="button" data-action="show-wiki-plant" data-wiki-id="${escapeHTML(planting.wikiId || planting.wiki_id || planting.planta_id || '')}">Ficha Wiki</button>
                            <button class="button button-quiet button-danger" type="button" data-action="delete-planting" data-id="${escapeHTML(planting.id)}">Remover</button>
                          </div>
                        </div>`;
                      }).join('')}
                    </div>
                  </div>
                  <div class="bed-row__actions">
                    <button class="button button-secondary" type="button" data-action="add-plant" data-bed-id="${escapeHTML(bed.id)}" data-garden-id="${escapeHTML(garden.id)}">＋ Planta</button>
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
  let plantings = await DB.getAll(STORES.PLANTINGS);
  let wikiPlants = await DB.getAll(STORES.WIKI);
  const activePlantingCount = plantings.filter(item => !isCompletedPlanting(item)).length;
  root.innerHTML = `
    <section class="gardens-view">
      <div class="view-heading">
        <div><p class="eyebrow">ESPAÇOS DE CULTIVO</p><h2>As minhas hortas</h2><p class="muted">Organiza hortas, canteiros e cultivos; a água e a chuva ficam registadas no mesmo sítio.</p></div>
        <div class="view-heading__actions">
          <button class="button button-secondary" type="button" data-action="open-water">💧 Água</button>
          <button class="button button-secondary" type="button" data-action="open-inventory">📦 Inventário</button>
          <button class="button button-primary" type="button" data-action="new-garden">＋ Nova horta</button>
        </div>
      </div>
      <div class="status-row">
        <div class="status-chip"><strong>${gardens.length}</strong><span>Hortas</span></div>
        <div class="status-chip"><strong>${beds.length}</strong><span>Canteiros</span></div>
        <div class="status-chip"><strong>${activePlantingCount}</strong><span>Cultivos ativos</span></div>
      </div>
      <div class="wiki-filters card">
        <label class="filter-field"><span>Pesquisar</span><input id="garden-search" type="search" placeholder="Nome, solo, exposição ou tag"></label>
        <label class="filter-field"><span>Categoria</span><select id="garden-category"><option value="">Todas</option></select></label>
        <label class="filter-field"><span>Tag</span><select id="garden-tag"><option value="">Todas</option></select></label>
        <span class="wiki-count" id="garden-count"></span>
      </div>
      <div id="garden-list"></div>
      <dialog class="app-dialog" id="garden-dialog"><div class="dialog-content" id="garden-dialog-content"></div></dialog>
      <dialog class="app-dialog" id="water-dialog">
        <div class="dialog-content">
          <div class="dialog-heading">
            <div><p class="eyebrow">REGA E PRECIPITAÇÃO</p><h2>Diário de água</h2><p class="muted">Água aplicada e chuva observada, ligadas às tuas hortas e canteiros.</p></div>
            <button class="icon-button" type="button" data-action="close-water-dialog" aria-label="Fechar">×</button>
          </div>
          <div id="water-dialog-panel"></div>
        </div>
      </dialog>
      <dialog class="app-dialog" id="inventory-dialog">
        <div class="dialog-content">
          <div class="dialog-heading">
            <div><p class="eyebrow">SEMENTES E MATERIAIS</p><h2>Inventário</h2><p class="muted">Stock, validades e alertas guardados neste dispositivo.</p></div>
            <button class="icon-button" type="button" data-action="close-inventory-dialog" aria-label="Fechar">×</button>
          </div>
          <div id="inventory-dialog-panel"></div>
        </div>
      </dialog>
    </section>
  `;

  const list = root.querySelector('#garden-list');
  const dialog = root.querySelector('#garden-dialog');
  const dialogContent = root.querySelector('#garden-dialog-content');
  const waterDialog = root.querySelector('#water-dialog');
  const waterDialogPanel = root.querySelector('#water-dialog-panel');
  const inventoryDialog = root.querySelector('#inventory-dialog');
  const inventoryDialogPanel = root.querySelector('#inventory-dialog-panel');
  const categoryFilter = root.querySelector('#garden-category');
  const tagFilter = root.querySelector('#garden-tag');
  const search = root.querySelector('#garden-search');

  function populateFilters() {
    const categories = [...new Set(gardens.map(garden => normaliseGarden(garden).category))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    const tags = [...new Set([
      ...gardens.flatMap(garden => normaliseGarden(garden).tags),
      ...beds.flatMap(bed => normaliseBed(bed).tags)
    ])].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    categoryFilter.innerHTML = '<option value="">Todas</option>' + categories.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
    tagFilter.innerHTML = '<option value="">Todas</option>' + tags.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
  }

  function refreshList() {
    list.innerHTML = renderGardenList(gardens, beds, plantings, wikiPlants, categoryFilter.value, tagFilter.value, search.value.trim().toLocaleLowerCase('pt-PT'));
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

  function openPlantingEditor(garden, bed) {
    dialogContent.innerHTML = renderPlantingForm(normaliseGarden(garden), normaliseBed(bed), wikiPlants, plantings);
    if (!dialog.open) dialog.showModal();
  }

  async function openWaterDiary(gardenId = '') {
    waterDialogPanel.innerHTML = '<p class="muted">A carregar o diário de água…</p>';
    if (!waterDialog.open) waterDialog.showModal();
    try {
      await renderWaterDiary(waterDialogPanel, { initialGardenId: gardenId, embedded: true });
    } catch (error) {
      console.error(error);
      waterDialogPanel.innerHTML = `<article class="card"><h2>Não foi possível abrir o diário de água</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    }
  }

  async function openInventory() {
    inventoryDialogPanel.innerHTML = '<p class="muted">A carregar o inventário…</p>';
    if (!inventoryDialog.open) inventoryDialog.showModal();
    try {
      await renderInventory(inventoryDialogPanel, { embedded: true });
    } catch (error) {
      console.error(error);
      inventoryDialogPanel.innerHTML = `<article class="card"><h2>Não foi possível abrir o inventário</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    }
  }

  function relatedToBeds(record, bedIds, gardenId, plantingIds, includeGarden) {
    const recordGardenId = record.gardenId || record.garden_id;
    const recordBedId = record.bedId || record.bed_id;
    const recordPlantingId = record.plantingId || record.planting_id;
    return (includeGarden && recordGardenId && String(recordGardenId) === String(gardenId))
      || (recordBedId && bedIds.has(String(recordBedId)))
      || (recordPlantingId && plantingIds.has(String(recordPlantingId)));
  }

  async function deleteGardenBranch(garden, branchBeds, includeGarden) {
    const bedIds = new Set(branchBeds.map(bed => String(bed.id)));
    const linkedPlantings = plantings.filter(item => {
      const itemGardenId = item.gardenId || item.garden_id;
      const itemBedId = item.bedId || item.bed_id;
      return (includeGarden && itemGardenId && String(itemGardenId) === String(garden.id))
        || (itemBedId && bedIds.has(String(itemBedId)));
    });
    const plantingIds = new Set(linkedPlantings.map(item => String(item.id)));
    const [tasks, interventions, history, costs, waterLogs, harvests] = await Promise.all([
      DB.getAll(STORES.TASKS),
      DB.getAll(STORES.INTERVENTIONS),
      DB.getAll(STORES.HISTORY),
      DB.getAll(STORES.COSTS),
      DB.getAll(STORES.WATER_LOGS),
      DB.getAll(STORES.HARVESTS)
    ]);
    const relatedTasks = tasks.filter(item => relatedToBeds(item, bedIds, garden.id, plantingIds, includeGarden));
    const relatedInterventions = interventions.filter(item => relatedToBeds(item, bedIds, garden.id, plantingIds, includeGarden));
    const relatedHistory = history.filter(item => relatedToBeds(item, bedIds, garden.id, plantingIds, includeGarden));
    const relatedCosts = costs.filter(item => relatedToBeds(item, bedIds, garden.id, plantingIds, includeGarden));
    const relatedWaterLogs = waterLogs.filter(item => relatedToBeds(item, bedIds, garden.id, plantingIds, includeGarden));
    const relatedHarvests = harvests.filter(item => relatedToBeds(item, bedIds, garden.id, plantingIds, includeGarden));
    const scope = includeGarden
      ? `a horta “${garden.nome}” e os seus ${branchBeds.length} canteiro(s)`
      : `o canteiro “${branchBeds[0]?.nome || ''}”`;
    const prompt = `Apagar ${scope}, ${linkedPlantings.length} cultivo(s), ${relatedTasks.length} tarefa(s), ${relatedInterventions.length + relatedHistory.length} registo(s) de atividade, ${relatedCosts.length} despesa(s), ${relatedWaterLogs.length} registo(s) de água e ${relatedHarvests.length} colheita(s)? Os itens poderão ser recuperados pela Lixeira durante 30 dias.`;
    if (!confirm(prompt)) return false;

    const records = [
      ...branchBeds.map(bed => ({ store: STORES.BEDS, id: bed.id })),
      ...linkedPlantings.map(item => ({ store: STORES.PLANTINGS, id: item.id })),
      ...relatedTasks.map(item => ({ store: STORES.TASKS, id: item.id })),
      ...relatedInterventions.map(item => ({ store: STORES.INTERVENTIONS, id: item.id })),
      ...relatedHistory.map(item => ({ store: STORES.HISTORY, id: item.id })),
      ...relatedCosts.map(item => ({ store: STORES.COSTS, id: item.id })),
      ...relatedWaterLogs.map(item => ({ store: STORES.WATER_LOGS, id: item.id })),
      ...relatedHarvests.map(item => ({ store: STORES.HARVESTS, id: item.id }))
    ];
    if (includeGarden) records.push({ store: STORES.GARDENS, id: garden.id });

    await DB.deleteBatch(records);
    gardens = await DB.getAll(STORES.GARDENS);
    beds = await DB.getAll(STORES.BEDS);
    plantings = await DB.getAll(STORES.PLANTINGS);
    populateFilters();
    refreshList();
    showToast(includeGarden ? 'Horta e dados associados apagados' : 'Canteiro e dados associados apagados');
    return true;
  }

  root.oninput = event => {
    if (event.target === search) refreshList();
  };
  root.onchange = async event => {
    if (event.target === categoryFilter || event.target === tagFilter) refreshList();
    if (event.target.matches('.planting-form select[name="wikiId"]')) {
      const preview = root.querySelector('#planting-preview');
      preview.innerHTML = '<p class="muted">A carregar ficha da Wiki…</p>';
      try {
        const plant = await DB.get(STORES.WIKI, event.target.value);
        if (!plant) {
          preview.innerHTML = '<p class="muted">A planta já não existe na Wiki.</p>';
          return;
        }
        wikiPlants = wikiPlants.filter(item => item.id !== plant.id).concat(plant);
        preview.innerHTML = renderPlantInfo(plant);
        const rotation = root.querySelector('#rotation-advice');
        if (rotation) {
          const advice = rotationAdvice({ id: event.target.form.dataset.bedId }, plant, plantings, wikiPlants);
          rotation.innerHTML = advice;
          rotation.classList.toggle('rotation-advice--warning', advice.includes('⚠️'));
        }
      } catch (error) {
        console.error(error);
        preview.innerHTML = '<p class="muted">Não foi possível carregar a ficha da Wiki.</p>';
      }
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    const garden = gardens.find(item => String(item.id) === button.dataset.id);
    const bed = beds.find(item => String(item.id) === button.dataset.id);
    if (button.dataset.action === 'advance-planting' || button.dataset.action === 'complete-planting') {
      const planting = plantings.find(item => String(item.id) === button.dataset.id);
      if (!planting) return;
      if (button.dataset.action === 'complete-planting' && !confirm('Encerrar este ciclo de cultivo? O registo fica no histórico para apoiar a rotação.')) return;
      const now = Date.now();
      const today = dateInputValue();
      const updated = button.dataset.action === 'complete-planting'
        ? { ...planting, status: 'concluido', stage: 'concluido', endedAt: today, updatedAt: now }
        : planting.stage === 'semeado'
          ? { ...planting, stage: 'germinado', germinatedAt: today, updatedAt: now }
          : { ...planting, stage: 'transplantado', transplantedAt: today, plantedAt: planting.plantedAt || now, updatedAt: now };
      try {
        await DB.put(STORES.PLANTINGS, updated);
        plantings = plantings.map(item => String(item.id) === String(updated.id) ? updated : item);
        refreshList();
        showToast(button.dataset.action === 'complete-planting' ? 'Ciclo de cultivo encerrado' : 'Fase de cultivo atualizada');
      } catch (error) {
        console.error(error);
        showToast('Não foi possível atualizar o ciclo de cultivo.');
      }
      return;
    }
    switch (button.dataset.action) {
      case 'open-water':
        await openWaterDiary();
        break;
      case 'open-garden-water':
        await openWaterDiary(button.dataset.gardenId || '');
        break;
      case 'open-inventory':
        await openInventory();
        break;
      case 'close-water-dialog':
        waterDialog.close();
        break;
      case 'close-inventory-dialog':
        inventoryDialog.close();
        break;
      case 'new-garden':
        openGardenEditor();
        break;
      case 'edit-garden':
        if (garden) openGardenEditor(garden);
        break;
      case 'delete-garden':
        if (garden) {
          try {
            const gardenBeds = beds.filter(item => String(item.gardenId || item.garden_id) === String(garden.id));
            await deleteGardenBranch(normaliseGarden(garden), gardenBeds, true);
            if (dialog.open) dialog.close();
          } catch (error) {
            console.error(error);
            showToast('Não foi possível apagar a horta e os seus dados.');
          }
        }
        break;
      case 'new-bed': {
        const parent = gardens.find(item => String(item.id) === button.dataset.gardenId);
        if (parent) openBedEditor(parent);
        break;
      }
      case 'add-plant': {
        const parent = gardens.find(item => String(item.id) === button.dataset.gardenId);
        const targetBed = beds.find(item => String(item.id) === button.dataset.bedId);
        if (parent && targetBed) openPlantingEditor(parent, targetBed);
        break;
      }
      case 'edit-bed': {
        const parent = gardens.find(item => String(item.id) === String(bed?.gardenId || bed?.garden_id));
        if (bed && parent) openBedEditor(parent, bed);
        break;
      }
      case 'delete-bed':
        if (bed) {
          try {
            const parent = gardens.find(item => String(item.id) === String(bed.gardenId || bed.garden_id));
            if (parent) await deleteGardenBranch(normaliseGarden(parent), [normaliseBed(bed)], false);
          } catch (error) {
            console.error(error);
            showToast('Não foi possível apagar o canteiro e os seus dados.');
          }
        }
        break;
      case 'delete-planting': {
        const planting = plantings.find(item => String(item.id) === button.dataset.id);
        if (planting) {
          try {
            const [tasks, interventions, history, costs, harvests] = await Promise.all([
              DB.getAll(STORES.TASKS),
              DB.getAll(STORES.INTERVENTIONS),
              DB.getAll(STORES.HISTORY),
              DB.getAll(STORES.COSTS),
              DB.getAll(STORES.HARVESTS)
            ]);
            const isLinked = item => String(item.plantingId || item.planting_id) === String(planting.id);
            const linkedTasks = tasks.filter(isLinked);
            const linkedInterventions = interventions.filter(isLinked);
            const linkedHistory = history.filter(isLinked);
            const linkedCosts = costs.filter(isLinked);
            const linkedHarvests = harvests.filter(isLinked);
            const message = `Remover este cultivo, ${linkedTasks.length} tarefa(s), ${linkedInterventions.length + linkedHistory.length} registo(s) de atividade, ${linkedCosts.length} despesa(s) e ${linkedHarvests.length} colheita(s)?`;
            if (!confirm(message)) break;
            await DB.deleteBatch([
              { store: STORES.PLANTINGS, id: planting.id },
              ...linkedTasks.map(item => ({ store: STORES.TASKS, id: item.id })),
              ...linkedInterventions.map(item => ({ store: STORES.INTERVENTIONS, id: item.id })),
              ...linkedHistory.map(item => ({ store: STORES.HISTORY, id: item.id })),
              ...linkedCosts.map(item => ({ store: STORES.COSTS, id: item.id })),
              ...linkedHarvests.map(item => ({ store: STORES.HARVESTS, id: item.id }))
            ]);
            plantings = plantings.filter(item => item.id !== planting.id);
            refreshList();
            showToast('Cultivo e registos associados removidos');
          } catch (error) {
            console.error(error);
            showToast('Não foi possível remover o cultivo.');
          }
        }
        break;
      }
      case 'show-wiki-plant': {
        const plant = wikiPlants.find(item => String(item.id) === button.dataset.wikiId);
        if (!plant) {
          showToast('A planta já não está disponível na Wiki.');
          break;
        }
        dialogContent.innerHTML = `
          <div class="dialog-heading">
            <div><p class="eyebrow">FICHA DA WIKI</p><h2>Informação da planta</h2></div>
            <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
          </div>
          ${renderPlantInfo(plant)}
        `;
        dialog.showModal();
        break;
      }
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
    if (!form.matches('.garden-form, .bed-form, .planting-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const now = Date.now();

    try {
      if (form.matches('.planting-form')) {
        const plant = await DB.get(STORES.WIKI, values.wikiId);
        if (!plant) throw new Error('A planta selecionada já não existe na Wiki');
        const plantedAt = new Date(`${values.plantedAt}T12:00:00`).getTime();
        const sownAt = values.sownAt || '';
        const quantity = Number(values.quantity);
        if ((!values.plantedAt && !sownAt) || (values.plantedAt && !Number.isFinite(plantedAt)) || !Number.isInteger(quantity) || quantity < 1) {
          throw new Error('Data ou quantidade inválida');
        }
        await DB.add(STORES.PLANTINGS, {
          id: crypto.randomUUID(),
          gardenId: form.dataset.gardenId,
          bedId: form.dataset.bedId,
          wikiId: plant.id,
          plantName: plant.nome,
          family: plant.familia || '',
          sownAt,
          germinatedAt: values.germinatedAt || '',
          transplantedAt: values.plantedAt || '',
          plantedAt: values.plantedAt ? plantedAt : null,
          expectedHarvestAt: values.expectedHarvestAt || '',
          quantity,
          stage: values.plantedAt ? 'transplantado' : values.germinatedAt ? 'germinado' : 'semeado',
          status: 'ativo',
          createdAt: now,
          updatedAt: now
        });
        showToast('Cultivo associado à ficha da Wiki');
      } else if (form.matches('.garden-form')) {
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
      plantings = await DB.getAll(STORES.PLANTINGS);
      wikiPlants = await DB.getAll(STORES.WIKI);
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
