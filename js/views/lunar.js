import { DB, STORES } from '../db.js';
import { escapeHTML } from '../utils.js';

const DAY_MS = 86400000;
const SYNODIC_MONTH = 29.530588853;
const REFERENCE_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const PHASES = [
  { name: 'Lua nova', icon: '🌑', note: 'Na tradição lunar, é um período de planeamento e preparação do solo.' },
  { name: 'Lua crescente', icon: '🌒', note: 'Na tradição lunar, associa-se a sementeiras de culturas de folha e fruto.' },
  { name: 'Quarto crescente', icon: '🌓', note: 'Na tradição lunar, recomenda-se acompanhar o crescimento e os tutores.' },
  { name: 'Lua gibosa crescente', icon: '🌔', note: 'Na tradição lunar, associa-se ao desenvolvimento vegetativo.' },
  { name: 'Lua cheia', icon: '🌕', note: 'Na tradição lunar, é um marco para observação e registo da horta.' },
  { name: 'Lua gibosa minguante', icon: '🌖', note: 'Na tradição lunar, associa-se à manutenção e preparação de canteiros.' },
  { name: 'Quarto minguante', icon: '🌗', note: 'Na tradição lunar, associa-se a culturas de raiz e tarefas de manutenção.' },
  { name: 'Lua minguante', icon: '🌘', note: 'Na tradição lunar, associa-se a poda ligeira e controlo de infestantes.' }
];
const MAIN_PHASES = [
  { fraction: 0, name: 'Lua nova', icon: '🌑' },
  { fraction: 0.25, name: 'Quarto crescente', icon: '🌓' },
  { fraction: 0.5, name: 'Lua cheia', icon: '🌕' },
  { fraction: 0.75, name: 'Quarto minguante', icon: '🌗' }
];
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEASONS = {
  primavera: [2, 3, 4],
  verao: [5, 6, 7],
  outono: [8, 9, 10],
  inverno: [11, 0, 1]
};

function moonPhase(date) {
  const elapsedDays = (date.getTime() - REFERENCE_NEW_MOON) / DAY_MS;
  const age = ((elapsedDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const fraction = age / SYNODIC_MONTH;
  const phaseIndex = Math.floor(fraction * PHASES.length + 0.5) % PHASES.length;
  return { ...PHASES[phaseIndex], age, fraction, phaseIndex };
}

function normaliseText(value) {
  return String(value || '').toLocaleLowerCase('pt-PT').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function monthsInWindow(value) {
  const text = normaliseText(value);
  const months = new Set();
  if (/todo\s+o\s+ano|ano\s+inteiro/.test(text)) return new Set(MONTHS.map((_, index) => index));

  Object.entries(SEASONS).forEach(([season, seasonMonths]) => {
    if (new RegExp(`\\b${season}\\b`).test(text)) seasonMonths.forEach(month => months.add(month));
  });

  const monthNames = MONTHS.map(normaliseText);
  const monthPattern = monthNames.join('|');
  const monthIndex = new Map(monthNames.map((name, index) => [name, index]));
  const ranges = new RegExp(`\\b(${monthPattern})\\s+(?:a|ate|até)\\s+(${monthPattern})\\b`, 'g');
  const matchedRanges = [];
  let match;
  while ((match = ranges.exec(text))) {
    const start = monthIndex.get(match[1]);
    const end = monthIndex.get(match[2]);
    matchedRanges.push(match[0]);
    for (let month = start; ; month = (month + 1) % 12) {
      months.add(month);
      if (month === end) break;
    }
  }
  const remaining = matchedRanges.reduce((result, range) => result.replace(range, ' '), text);
  const standaloneMonth = new RegExp(`\\b(${monthPattern})\\b`, 'g');
  while ((match = standaloneMonth.exec(remaining))) months.add(monthIndex.get(match[1]));
  return months;
}

function lunarEvents(month) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1, 0).getTime();
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1, 0).getTime();
  const firstCycle = Math.floor((start - REFERENCE_NEW_MOON) / (SYNODIC_MONTH * DAY_MS)) - 1;
  const lastCycle = Math.ceil((end - REFERENCE_NEW_MOON) / (SYNODIC_MONTH * DAY_MS)) + 1;
  const events = [];
  for (let cycle = firstCycle; cycle <= lastCycle; cycle += 1) {
    MAIN_PHASES.forEach(phase => {
      const timestamp = REFERENCE_NEW_MOON + (cycle + phase.fraction) * SYNODIC_MONTH * DAY_MS;
      if (timestamp >= start && timestamp < end) events.push({ ...phase, date: new Date(timestamp) });
    });
  }
  return events.sort((a, b) => a.date - b.date);
}

function renderCalendar(month, selectedDate, today) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1, 12);
  const offset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];

  for (let blank = 0; blank < offset; blank += 1) cells.push('<span class="lunar-day lunar-day--empty" aria-hidden="true"></span>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, monthIndex, day, 12);
    const phase = moonPhase(date);
    const isToday = date.toDateString() === today.toDateString();
    const isSelected = date.toDateString() === selectedDate.toDateString();
    const isKeyPhase = [0, 2, 4, 6].includes(phase.phaseIndex);
    cells.push(`
      <button class="lunar-day${isToday ? ' lunar-day--today' : ''}${isSelected ? ' lunar-day--selected' : ''}${isKeyPhase ? ' lunar-day--key' : ''}"
        type="button" data-action="select-day" data-date="${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}"
        aria-label="${day} de ${escapeHTML(MONTHS[monthIndex])}: ${escapeHTML(phase.name)}"${isSelected ? ' aria-pressed="true"' : ' aria-pressed="false"'}>
        <span>${day}</span><span class="lunar-day__icon" aria-hidden="true">${phase.icon}</span>
      </button>
    `);
  }

  const totalCells = Math.ceil(cells.length / 7) * 7;
  while (cells.length < totalCells) cells.push('<span class="lunar-day lunar-day--empty" aria-hidden="true"></span>');
  return cells.join('');
}

function plantWindows(plants, monthIndex, field) {
  return plants.filter(plant => {
    if (field === 'epocaSemear' && /\b(plantar|plantacao|plantio|muda enxertada)\b/.test(normaliseText(plant[field]))) return false;
    return monthsInWindow(plant[field]).has(monthIndex);
  });
}

function renderPlantRecommendations(plants, monthIndex) {
  const sowing = plantWindows(plants, monthIndex, 'epocaSemear');
  const transplanting = plantWindows(plants, monthIndex, 'epocaPlantacao');
  const renderPlants = (items, action, field) => items.length
    ? `<div class="lunar-plant-grid">${items.map(plant => `
        <article class="lunar-plant-card">
          <div class="lunar-plant-card__heading"><strong>${escapeHTML(plant.nome || 'Planta sem nome')}</strong><span>${escapeHTML(plant.categoria || 'Wiki')}</span></div>
          <p>${escapeHTML(action)} · <strong>${escapeHTML(plant[field] || 'Janela não indicada')}</strong></p>
          ${plant.notas ? `<p class="muted">${escapeHTML(plant.notas)}</p>` : ''}
          ${Array.isArray(plant.fontes) && plant.fontes.length ? `<p class="lunar-plant-source">Fonte na Wiki: ${escapeHTML(plant.fontes.join('; '))}</p>` : ''}
        </article>`).join('')}</div>`
    : '<p class="muted">Sem fichas da Wiki com esta janela para o mês selecionado.</p>';

  return `
    <article class="card lunar-recommendations">
      <div class="lunar-section-heading"><div><p class="eyebrow">GUIA SAZONAL DA WIKI</p><h3>O que podes iniciar em ${escapeHTML(MONTHS[monthIndex])}</h3></div><span class="lunar-source-label">Baseado nas tuas fichas</span></div>
      <section class="lunar-recommendation-group"><h4>🌱 Semear e iniciar germinação <span class="badge">${sowing.length}</span></h4><p class="muted">As fichas indicam a época de sementeira; não especificam duração de germinação.</p>${renderPlants(sowing, 'Sementeira', 'epocaSemear')}</section>
      <section class="lunar-recommendation-group"><h4>🪴 Plantar e transplantar <span class="badge">${transplanting.length}</span></h4><p class="muted">Considera a temperatura local e o risco de geada antes de transplantar.</p>${renderPlants(transplanting, 'Plantação / transplante', 'epocaPlantacao')}</section>
    </article>
  `;
}

function renderActivePlantings(plantings, wikiPlants, beds, gardens) {
  const active = plantings.filter(planting => !['concluido', 'concluída', 'concluida', 'removido', 'removida'].includes(normaliseText(planting.status)));
  if (!active.length) return '<p class="muted">Ainda não há cultivos associados a canteiros. Podes adicioná-los em Hortas.</p>';
  return `<div class="lunar-plant-grid">${active.map(planting => {
    const plant = wikiPlants.find(item => String(item.id) === String(planting.wikiId || planting.wiki_id || planting.planta_id));
    const bed = beds.find(item => String(item.id) === String(planting.bedId || planting.bed_id));
    const garden = gardens.find(item => String(item.id) === String(planting.gardenId || planting.garden_id || bed?.gardenId || bed?.garden_id));
    return `<article class="lunar-plant-card"><div class="lunar-plant-card__heading"><strong>${escapeHTML(plant?.nome || planting.plantName || planting.nome_planta || 'Planta sem ficha')}</strong><span>${escapeHTML([garden?.nome || garden?.name, bed?.nome || bed?.name].filter(Boolean).join(' · ') || 'Canteiro')}</span></div>${plant?.rega ? `<p><strong>Rega:</strong> ${escapeHTML(plant.rega)}</p>` : ''}${plant?.notas ? `<p class="muted">${escapeHTML(plant.notas)}</p>` : ''}${!plant ? '<p class="muted">A ficha Wiki desta planta já não está disponível.</p>' : ''}</article>`;
  }).join('')}</div>`;
}

export async function renderLunarCalendar(root) {
  const [wikiPlants, plantings, beds, gardens] = await Promise.all([
    DB.getAll(STORES.WIKI),
    DB.getAll(STORES.PLANTINGS),
    DB.getAll(STORES.BEDS),
    DB.getAll(STORES.GARDENS)
  ]);
  const today = new Date();
  let visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  let selectedDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const currentPhase = moonPhase(today);
  const nextEvent = lunarEvents(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12))
    .find(event => event.date > today) || lunarEvents(new Date(today.getFullYear(), today.getMonth() + 1, 1, 12))[0];

  root.innerHTML = `
    <section class="lunar-view">
      <div class="view-heading">
        <div><p class="eyebrow">CICLOS E PLANEAMENTO</p><h2>Calendário lunar e de cultivo</h2><p class="muted">Fases aproximadas e épocas de cultivo registadas nas tuas fichas da Wiki.</p></div>
        <button class="button button-secondary" type="button" data-action="show-today">Hoje</button>
      </div>
      <article class="card lunar-current">
        <div class="lunar-current__icon" aria-hidden="true">${currentPhase.icon}</div>
        <div>
          <p class="eyebrow">FASE LUNAR DE HOJE</p><h3>${escapeHTML(currentPhase.name)}</h3>
          <p class="muted">${escapeHTML(currentPhase.note)}</p>
          <p class="lunar-age">Idade aproximada: ${currentPhase.age.toFixed(1)} dias · Próxima fase principal: ${escapeHTML(nextEvent?.name || '—')}${nextEvent ? `, ${escapeHTML(nextEvent.date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }))}` : ''}</p>
        </div>
      </article>
      <article class="card lunar-calendar">
        <header class="lunar-calendar__header">
          <button class="button button-secondary" type="button" data-action="previous-month" aria-label="Mês anterior">‹</button>
          <h3 id="lunar-month"></h3>
          <button class="button button-secondary" type="button" data-action="next-month" aria-label="Mês seguinte">›</button>
        </header>
        <div class="lunar-grid lunar-grid--weekdays">${WEEKDAYS.map(day => `<span>${day}</span>`).join('')}</div>
        <div class="lunar-grid" id="lunar-days"></div>
        <div class="lunar-legend"><span>🌑 Lua nova</span><span>🌓 Quarto crescente</span><span>🌕 Lua cheia</span><span>🌗 Quarto minguante</span></div>
      </article>
      <article class="card lunar-selected">
        <p class="eyebrow">DIA SELECIONADO</p><h3 id="lunar-selected-title"></h3>
        <p id="lunar-selected-phase"></p>
      </article>
      <article class="card lunar-events">
        <div class="lunar-section-heading"><div><p class="eyebrow">FASES PRINCIPAIS</p><h3>Momentos lunares do mês</h3></div><span class="lunar-source-label">Datas aproximadas</span></div>
        <div id="lunar-events-list"></div>
      </article>
      <div id="lunar-recommendations"></div>
      <article class="card lunar-active-cultivations">
        <div class="lunar-section-heading"><div><p class="eyebrow">OS TEUS CANTEIROS</p><h3>Cultivos a acompanhar</h3></div></div>
        ${renderActivePlantings(plantings, wikiPlants, beds, gardens)}
      </article>
      <aside class="lunar-caveat">
        <strong>Como interpretar</strong>
        <p>As épocas sazonais e mensais vêm das fichas da tua Wiki. A lista de sementeira usa a janela registada para iniciar sementes; a Wiki ainda não distingue métodos nem tempos de germinação. As associações entre fases lunares e cultivo são tradições populares, não recomendações agronómicas comprovadas. Ajusta sempre ao clima, variedade e condições locais.</p>
      </aside>
    </section>
  `;

  const monthHeading = root.querySelector('#lunar-month');
  const daysGrid = root.querySelector('#lunar-days');
  const selectedTitle = root.querySelector('#lunar-selected-title');
  const selectedPhase = root.querySelector('#lunar-selected-phase');
  const eventsList = root.querySelector('#lunar-events-list');
  const recommendations = root.querySelector('#lunar-recommendations');

  function updateCalendar() {
    monthHeading.textContent = visibleMonth.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
    daysGrid.innerHTML = renderCalendar(visibleMonth, selectedDate, today);
    const phase = moonPhase(selectedDate);
    selectedTitle.textContent = selectedDate.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    selectedPhase.textContent = `${phase.icon} ${phase.name} · ${phase.note}`;
    const events = lunarEvents(visibleMonth);
    eventsList.innerHTML = events.length
      ? `<div class="lunar-event-list">${events.map(event => `<div class="lunar-event"><span aria-hidden="true">${event.icon}</span><strong>${escapeHTML(event.name)}</strong><time datetime="${event.date.toISOString()}">${escapeHTML(event.date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }))}</time></div>`).join('')}</div>`
      : '<p class="muted">Sem fases principais neste mês.</p>';
    recommendations.innerHTML = renderPlantRecommendations(wikiPlants, visibleMonth.getMonth());
  }

  root.onclick = event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'previous-month' || button.dataset.action === 'next-month') {
      const offset = button.dataset.action === 'previous-month' ? -1 : 1;
      visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1, 12);
      selectedDate = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1, 12);
      updateCalendar();
    }
    if (button.dataset.action === 'select-day') {
      const [year, month, day] = button.dataset.date.split('-').map(Number);
      selectedDate = new Date(year, month - 1, day, 12);
      updateCalendar();
    }
    if (button.dataset.action === 'show-today') {
      visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1, 12);
      selectedDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
      updateCalendar();
    }
  };
  updateCalendar();
}
