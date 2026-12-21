import { DB, STORES } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';
import { fetchLocalForecast, WEATHER_FORECAST_ID, WEATHER_SETTINGS_ID, weatherAdvice } from '../weather.js';

const TYPES = ['Rega', 'Sementeira', 'Transplante', 'Adubação', 'Poda', 'Pragas e doenças', 'Colheita', 'Manutenção', 'Outro'];
const PRIORITIES = ['Normal', 'Alta'];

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

function taskDueDate(task) {
  return localDateValue(task.dueDate || task.due_date || task.date || task.dueAt);
}

function taskStatus(task) {
  return ['completed', 'complete', 'done', 'concluída', 'concluido', 'concluído', 'concluida'].includes(String(task.status || '').toLocaleLowerCase('pt-PT'))
    || task.completed === true
    ? 'completed'
    : 'pending';
}

function taskTitle(task) {
  return task.title || task.nome || task.name || task.tarefa || 'Tarefa sem título';
}

function taskType(task) {
  return task.type || task.tipo || 'Outro';
}

function formatDueDate(task) {
  const dueDate = taskDueDate(task);
  if (!dueDate) return 'Sem data';
  if (dueDate < todayValue() && taskStatus(task) === 'pending') return `Atrasada · ${new Date(`${dueDate}T12:00:00`).toLocaleDateString('pt-PT')}`;
  if (dueDate === todayValue()) return 'Hoje';
  return new Date(`${dueDate}T12:00:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' });
}

function relationLabel(task, gardens, beds, plantings, wikiPlants) {
  const planting = plantings.find(item => String(item.id) === String(task.plantingId || task.planting_id));
  const bed = beds.find(item => String(item.id) === String(task.bedId || task.bed_id || planting?.bedId || planting?.bed_id));
  const garden = gardens.find(item => String(item.id) === String(task.gardenId || task.garden_id || bed?.gardenId || bed?.garden_id || planting?.gardenId || planting?.garden_id));
  const plant = wikiPlants.find(item => String(item.id) === String(planting?.wikiId || planting?.wiki_id || planting?.planta_id));
  return [garden?.nome || garden?.name, bed?.nome || bed?.name, plant?.nome || planting?.plantName || planting?.nome_planta]
    .filter(Boolean)
    .join(' · ');
}

function renderTaskForm(task, gardens, beds, plantings, wikiPlants) {
  const gardenId = task?.gardenId || task?.garden_id || '';
  const plantingId = task?.plantingId || task?.planting_id || '';
  const linkedPlanting = plantings.find(item => String(item.id) === String(plantingId));
  const bedId = task?.bedId || task?.bed_id || linkedPlanting?.bedId || linkedPlanting?.bed_id || '';
  const gardenName = item => item.nome || item.name || 'Horta sem nome';
  const bedName = item => item.nome || item.name || 'Canteiro sem nome';
  const plantingName = item => {
    const plant = wikiPlants.find(wiki => String(wiki.id) === String(item.wikiId || item.wiki_id || item.planta_id));
    const bed = beds.find(value => String(value.id) === String(item.bedId || item.bed_id));
    return `${plant?.nome || item.plantName || item.nome_planta || 'Cultivo'}${bed ? ` · ${bedName(bed)}` : ''}`;
  };
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">TAREFAS DA HORTA</p><h2>${task ? 'Editar tarefa' : 'Nova tarefa'}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <form class="task-form" data-id="${escapeHTML(task?.id || '')}">
      <label class="form-field form-field--wide"><span>O que é preciso fazer? *</span><input name="title" value="${escapeHTML(task ? taskTitle(task) : '')}" maxlength="160" required placeholder="Ex.: Regar os tomates"></label>
      <div class="wiki-form-grid">
        <label class="form-field"><span>Tipo</span><select name="type">${TYPES.map(type => `<option value="${escapeHTML(type)}"${taskType(task || {}) === type ? ' selected' : ''}>${escapeHTML(type)}</option>`).join('')}</select></label>
        <label class="form-field"><span>Data</span><input name="dueDate" type="date" value="${escapeHTML(task ? taskDueDate(task) : todayValue())}"></label>
        <label class="form-field"><span>Prioridade</span><select name="priority">${PRIORITIES.map(priority => `<option value="${priority}"${(task?.priority || 'Normal') === priority ? ' selected' : ''}>${priority === 'Alta' ? 'Alta' : 'Normal'}</option>`).join('')}</select></label>
        <label class="form-field"><span>Horta (opcional)</span><select name="gardenId"><option value="">Sem horta associada</option>${gardens.map(item => `<option value="${escapeHTML(item.id)}"${String(gardenId) === String(item.id) ? ' selected' : ''}>${escapeHTML(gardenName(item))}</option>`).join('')}</select></label>
        <label class="form-field"><span>Canteiro (opcional)</span><select name="bedId" data-selected="${escapeHTML(bedId)}"><option value="">Sem canteiro associado</option></select></label>
        <label class="form-field"><span>Cultivo (opcional)</span><select name="plantingId" data-selected="${escapeHTML(plantingId)}"><option value="">Sem cultivo associado</option></select></label>
      </div>
      <label class="form-field form-field--wide"><span>Notas</span><textarea name="description" rows="3" placeholder="Detalhes, quantidade ou observações">${escapeHTML(task?.description || task?.notes || '')}</textarea></label>
      <div class="dialog-actions">
        <button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button>
        <button class="button button-primary" type="submit">Guardar tarefa</button>
      </div>
    </form>
  `;
}

function renderTaskList(tasks, gardens, beds, plantings, wikiPlants, statusFilter, typeFilter, query) {
  const filtered = tasks.filter(task => {
    if (statusFilter !== 'all' && taskStatus(task) !== statusFilter) return false;
    if (typeFilter && taskType(task) !== typeFilter) return false;
    if (!query) return true;
    return [taskTitle(task), taskType(task), task.description, task.notes, relationLabel(task, gardens, beds, plantings, wikiPlants)]
      .join(' ').toLocaleLowerCase('pt-PT').includes(query);
  }).sort((a, b) => {
    const stateDiff = Number(taskStatus(a) === 'completed') - Number(taskStatus(b) === 'completed');
    if (stateDiff) return stateDiff;
    return (taskDueDate(a) || '9999-12-31').localeCompare(taskDueDate(b) || '9999-12-31');
  });

  if (!filtered.length) {
    const hasTasks = tasks.length > 0;
    return `<div class="empty-state card"><div><span class="empty-state__icon">✓</span><strong>${hasTasks ? 'Não encontrei tarefas com estes filtros.' : 'Ainda não tens tarefas.'}</strong><p class="muted">${hasTasks ? 'Experimenta outra pesquisa ou filtro.' : 'Cria uma tarefa para organizar os cuidados da horta.'}</p></div></div>`;
  }

  return `<div class="task-list">${filtered.map(task => {
    const status = taskStatus(task);
    const dueDate = taskDueDate(task);
    const overdue = status === 'pending' && dueDate && dueDate < todayValue();
    const relation = relationLabel(task, gardens, beds, plantings, wikiPlants);
    return `
      <article class="task-card card${status === 'completed' ? ' task-card--completed' : ''}">
        <div class="task-card__status"><span class="task-type-icon" aria-hidden="true">${status === 'completed' ? '✓' : '○'}</span></div>
        <div class="task-card__body">
          <div class="task-card__heading"><h3>${escapeHTML(taskTitle(task))}</h3><span class="task-priority${task.priority === 'Alta' ? ' task-priority--high' : ''}">${task.priority === 'Alta' ? 'Alta' : 'Normal'}</span></div>
          <p class="task-card__meta"><span>${escapeHTML(taskType(task))}</span><span class="${overdue ? 'task-due--overdue' : ''}">${escapeHTML(formatDueDate(task))}</span>${relation ? `<span>${escapeHTML(relation)}</span>` : ''}</p>
          ${task.description || task.notes ? `<p class="task-card__description">${escapeHTML(task.description || task.notes)}</p>` : ''}
        </div>
        <div class="task-card__actions">
          <button class="button button-quiet" type="button" data-action="toggle-complete" data-id="${escapeHTML(task.id)}">${status === 'completed' ? 'Reabrir' : 'Concluir'}</button>
          <button class="button button-quiet" type="button" data-action="edit-task" data-id="${escapeHTML(task.id)}">Editar</button>
          <button class="button button-quiet button-danger" type="button" data-action="delete-task" data-id="${escapeHTML(task.id)}">Apagar</button>
        </div>
      </article>
    `;
  }).join('')}</div>`;
}

function updateTaskBadge(tasks) {
  const badge = document.querySelector('#task-badge');
  if (!badge) return;
  const count = tasks.filter(task => taskStatus(task) === 'pending').length;
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

function forecastDayForToday(forecast) {
  const today = todayValue();
  return (forecast?.daily || []).find(day => day.date === today) || null;
}

function renderWeatherForecast(forecast, tasks) {
  if (!forecast?.daily?.length) return '';
  const today = forecastDayForToday(forecast);
  const advice = today ? weatherAdvice(today) : null;
  const wateringTasks = today
    ? tasks.filter(task => taskStatus(task) === 'pending'
      && taskType(task).toLocaleLowerCase('pt-PT') === 'rega'
      && taskDueDate(task) === todayValue())
    : [];
  const action = advice?.kind === 'rain' && wateringTasks.length
    ? `<button class="button button-secondary" type="button" data-action="postpone-weather-watering">Adiar ${wateringTasks.length} rega(s) de hoje para amanhã</button>`
    : advice?.kind === 'heat'
      ? '<button class="button button-secondary" type="button" data-action="create-weather-check">Criar tarefa para verificar a humidade do solo</button>'
      : '';
  const visibleDays = forecast.daily.filter(day => day.date >= todayValue());
  if (!visibleDays.length) return '';
  return `
    ${advice ? `<div class="weather-advice weather-advice--${advice.kind}">
      <div><strong>${escapeHTML(advice.title)}</strong><p>${escapeHTML(advice.message)}</p></div>
      ${action}
    </div>` : ''}
    <div class="weather-days">${visibleDays.map(day => `
      <div class="weather-day">
        <strong>${escapeHTML(new Date(`${day.date}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric' }))}</strong>
        <span>${Math.round(day.maxTemperatureC)} °C</span>
        <small>${day.precipitationMm.toFixed(1)} mm · ${Math.round(day.precipitationProbability)}% prob.</small>
      </div>
    `).join('')}</div>
  `;
}

async function loadTaskContext() {
  const [tasks, gardens, beds, plantings, wikiPlants] = await Promise.all([
    DB.getAll(STORES.TASKS),
    DB.getAll(STORES.GARDENS),
    DB.getAll(STORES.BEDS),
    DB.getAll(STORES.PLANTINGS),
    DB.getAll(STORES.WIKI)
  ]);
  return { tasks, gardens, beds, plantings, wikiPlants };
}

export async function renderToday(root) {
  const { tasks, gardens, beds, plantings, wikiPlants } = await loadTaskContext();
  updateTaskBadge(tasks);
  const today = todayValue();
  const due = tasks.filter(task => taskStatus(task) === 'pending' && taskDueDate(task) && taskDueDate(task) <= today)
    .sort((a, b) => (taskDueDate(a) || '0000-00-00').localeCompare(taskDueDate(b) || '0000-00-00'));
  root.innerHTML = `
    <section class="today-view">
      <div class="view-heading">
        <div><p class="eyebrow">A TUA HORTA, AO TEU RITMO</p><h2>Hoje</h2><p class="muted">${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
        <button class="button button-primary" type="button" data-action="new-task">＋ Nova tarefa</button>
      </div>
      <div class="task-summary card"><span class="task-summary__icon" aria-hidden="true">☀️</span><div><strong>${due.length ? `${due.length} tarefa(s) para tratar` : 'Tudo em dia por agora'}</strong><p class="muted">${due.length ? 'Tarefas atrasadas e previstas para hoje.' : 'Podes registar uma tarefa ou aproveitar para planear.'}</p></div></div>
      <div class="task-list">${due.length ? due.slice(0, 6).map(task => `
        <article class="task-card card">
          <div class="task-card__status"><span class="task-type-icon" aria-hidden="true">○</span></div>
          <div class="task-card__body"><div class="task-card__heading"><h3>${escapeHTML(taskTitle(task))}</h3><span class="task-priority${task.priority === 'Alta' ? ' task-priority--high' : ''}">${task.priority === 'Alta' ? 'Alta' : 'Normal'}</span></div><p class="task-card__meta"><span>${escapeHTML(taskType(task))}</span><span class="${taskDueDate(task) < today ? 'task-due--overdue' : ''}">${escapeHTML(formatDueDate(task))}</span>${relationLabel(task, gardens, beds, plantings, wikiPlants) ? `<span>${escapeHTML(relationLabel(task, gardens, beds, plantings, wikiPlants))}</span>` : ''}</p></div>
          <button class="button button-quiet" type="button" data-action="complete-today-task" data-id="${escapeHTML(task.id)}">Concluir</button>
        </article>`).join('') : '<div class="empty-state card"><div><span class="empty-state__icon">🌱</span><strong>Nenhuma tarefa pendente por agora.</strong><p class="muted">O teu espaço está pronto para o próximo cuidado.</p></div></div>'}</div>
      ${due.length > 6 ? `<p class="muted">E mais ${due.length - 6} tarefa(s) na aba Tarefas.</p>` : ''}
      <button class="button button-secondary" type="button" data-action="open-tasks">Ver todas as tarefas</button>
      <dialog class="app-dialog" id="task-dialog"><div class="dialog-content" id="task-dialog-content"></div></dialog>
    </section>
  `;
  const dialog = root.querySelector('#task-dialog');
  const content = root.querySelector('#task-dialog-content');
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'open-tasks') {
      document.querySelector('[data-nav="tarefas"]')?.click();
      return;
    }
    if (button.dataset.action === 'new-task') {
      content.innerHTML = renderTaskForm(null, gardens, beds, plantings, wikiPlants);
      prepareRelationFields(content.querySelector('.task-form'), beds, plantings, wikiPlants);
      dialog.showModal();
      return;
    }
    if (button.dataset.action === 'complete-today-task') {
      const task = tasks.find(item => String(item.id) === button.dataset.id);
      if (!task) return;
      try {
        await DB.put(STORES.TASKS, { ...task, status: 'completed', completedAt: Date.now(), updatedAt: Date.now() });
        showToast('Tarefa concluída');
        await renderToday(root);
      } catch (error) {
        console.error(error);
        showToast('Não foi possível concluir a tarefa.');
      }
    }
  };
  root.onchange = event => {
    if (event.target.matches('.task-form select[name="gardenId"], .task-form select[name="bedId"]')) {
      const form = event.target.form;
      prepareRelationFields(form, beds, plantings, wikiPlants);
    }
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('.task-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const previous = tasks.find(task => String(task.id) === form.dataset.id);
    const now = Date.now();
    const task = {
      ...(previous || {}),
      id: previous?.id || crypto.randomUUID(),
      title: values.title.trim(),
      type: values.type,
      dueDate: values.dueDate,
      priority: values.priority,
      description: values.description.trim(),
      gardenId: values.gardenId || '',
      bedId: values.bedId || '',
      plantingId: values.plantingId || '',
      status: previous ? taskStatus(previous) : 'pending',
      createdAt: previous?.createdAt || now,
      updatedAt: now
    };
    try {
      await DB.put(STORES.TASKS, task);
      showToast(previous ? 'Tarefa atualizada' : 'Tarefa guardada');
      dialog.close();
      await renderToday(root);
    } catch (error) {
      console.error(error);
      showToast('Não foi possível guardar a tarefa.');
    }
  };
}

function prepareRelationFields(form, beds, plantings, wikiPlants) {
  if (!form) return;
  const gardenId = form.elements.gardenId.value;
  const selectedBedId = form.elements.bedId.dataset.selected || form.elements.bedId.value;
  const selectedPlantingId = form.elements.plantingId.dataset.selected || form.elements.plantingId.value;
  const availableBeds = beds.filter(bed => !gardenId || String(bed.gardenId || bed.garden_id) === String(gardenId));
  form.elements.bedId.innerHTML = '<option value="">Sem canteiro associado</option>' + availableBeds.map(bed => `<option value="${escapeHTML(bed.id)}">${escapeHTML(bed.nome || bed.name || 'Canteiro sem nome')}</option>`).join('');
  if (availableBeds.some(bed => String(bed.id) === String(selectedBedId))) form.elements.bedId.value = selectedBedId;
  else form.elements.bedId.value = '';
  const currentBedId = form.elements.bedId.value;
  const availablePlantings = plantings.filter(planting => {
    const plantingBed = beds.find(bed => String(bed.id) === String(planting.bedId || planting.bed_id));
    if (currentBedId) return String(planting.bedId || planting.bed_id) === String(currentBedId);
    if (gardenId) return String(planting.gardenId || planting.garden_id || plantingBed?.gardenId || plantingBed?.garden_id) === String(gardenId);
    return true;
  });
  form.elements.plantingId.innerHTML = '<option value="">Sem cultivo associado</option>' + availablePlantings.map(planting => {
    const plant = wikiPlants.find(item => String(item.id) === String(planting.wikiId || planting.wiki_id || planting.planta_id));
    const bed = beds.find(item => String(item.id) === String(planting.bedId || planting.bed_id));
    return `<option value="${escapeHTML(planting.id)}">${escapeHTML(plant?.nome || planting.plantName || planting.nome_planta || 'Cultivo')}${bed ? ` · ${escapeHTML(bed.nome || bed.name || '')}` : ''}</option>`;
  }).join('');
  if (availablePlantings.some(planting => String(planting.id) === String(selectedPlantingId))) form.elements.plantingId.value = selectedPlantingId;
  delete form.elements.bedId.dataset.selected;
  delete form.elements.plantingId.dataset.selected;
}

export async function renderTasks(root) {
  let context = await loadTaskContext();
  let { tasks, gardens, beds, plantings, wikiPlants } = context;
  let weatherSettings = await DB.get(STORES.META, WEATHER_SETTINGS_ID);
  let weatherForecast = await DB.get(STORES.META, WEATHER_FORECAST_ID);
  updateTaskBadge(tasks);
  root.innerHTML = `
    <section class="tasks-view">
      <div class="view-heading">
        <div><p class="eyebrow">CUIDADOS E PLANEAMENTO</p><h2>As minhas tarefas</h2><p class="muted">Organiza regas, sementeiras, colheitas e outros cuidados, mesmo sem ligação.</p></div>
        <button class="button button-primary" type="button" data-action="new-task">＋ Nova tarefa</button>
      </div>
      <article class="card weather-panel">
        <div class="weather-panel__heading"><div><p class="eyebrow">PLANEAMENTO LOCAL</p><h3>Previsão e regas</h3></div><span class="weather-source">Open-Meteo</span></div>
        <p class="muted">A localização só é pedida quando a ativares. As coordenadas e previsões ficam neste dispositivo; só são enviadas ao Open-Meteo quando pedes uma atualização. As sugestões não alteram tarefas sem confirmação.</p>
        <div class="weather-panel__actions">
          <button class="button button-secondary" type="button" data-action="set-weather-location">${weatherSettings ? 'Atualizar localização' : 'Ativar meteorologia local'}</button>
          <button class="button button-quiet" type="button" data-action="refresh-weather"${weatherSettings ? '' : ' disabled'}>Atualizar previsão</button>
        </div>
        <p class="weather-status muted" id="weather-status"></p>
        <div id="weather-forecast"></div>
      </article>
      <div class="task-filters card">
        <label class="filter-field"><span>Pesquisar</span><input id="task-search" type="search" placeholder="Tarefa, nota, horta ou planta"></label>
        <label class="filter-field"><span>Estado</span><select id="task-status"><option value="pending">Por fazer</option><option value="completed">Concluídas</option><option value="all">Todas</option></select></label>
        <label class="filter-field"><span>Tipo</span><select id="task-type"><option value="">Todos os tipos</option></select></label>
        <span class="wiki-count" id="task-count"></span>
      </div>
      <div id="task-list"></div>
      <dialog class="app-dialog" id="task-dialog"><div class="dialog-content" id="task-dialog-content"></div></dialog>
    </section>
  `;
  const list = root.querySelector('#task-list');
  const dialog = root.querySelector('#task-dialog');
  const dialogContent = root.querySelector('#task-dialog-content');
  const statusFilter = root.querySelector('#task-status');
  const typeFilter = root.querySelector('#task-type');
  const search = root.querySelector('#task-search');
  const weatherStatus = root.querySelector('#weather-status');
  const weatherForecastElement = root.querySelector('#weather-forecast');

  function currentWeatherForecast() {
    if (!weatherSettings || !weatherForecast
      || weatherForecast.latitude !== weatherSettings.latitude
      || weatherForecast.longitude !== weatherSettings.longitude) return null;
    return weatherForecast;
  }

  function renderWeather() {
    const forecast = currentWeatherForecast();
    weatherForecastElement.innerHTML = renderWeatherForecast(forecast, tasks);
    if (!weatherSettings) {
      weatherStatus.textContent = 'Ativa a localização para obter uma previsão. Podes continuar a usar todas as tarefas sem a ativar.';
    } else if (forecast) {
      const offlineNote = navigator.onLine === false ? 'Offline · ' : '';
      weatherStatus.textContent = `${offlineNote}Última atualização: ${new Date(forecast.fetchedAt).toLocaleString('pt-PT')}. Confirma as condições reais no canteiro.`;
    } else {
      weatherStatus.textContent = navigator.onLine === false
        ? 'Offline. Não há previsão guardada; podes continuar a usar as tarefas locais.'
        : 'Localização guardada neste dispositivo. Atualiza para descarregar a previsão.';
    }
  }

  async function refreshWeather() {
    if (!weatherSettings) {
      weatherStatus.textContent = 'Ativa primeiro a localização para obter a previsão.';
      return;
    }
    if (navigator.onLine === false) {
      const cached = currentWeatherForecast();
      weatherStatus.textContent = cached
        ? `Offline. A mostrar a previsão guardada de ${new Date(cached.fetchedAt).toLocaleString('pt-PT')}.`
        : 'Sem ligação de rede. A previsão exige internet; as tarefas continuam disponíveis offline.';
      return;
    }
    const button = root.querySelector('[data-action="refresh-weather"]');
    button.disabled = true;
    weatherStatus.textContent = 'A obter a previsão…';
    try {
      weatherForecast = {
        id: WEATHER_FORECAST_ID,
        latitude: weatherSettings.latitude,
        longitude: weatherSettings.longitude,
        ...await fetchLocalForecast(weatherSettings)
      };
      await DB.put(STORES.META, weatherForecast);
      renderWeather();
    } catch (error) {
      console.error(error);
      const cached = currentWeatherForecast();
      weatherStatus.textContent = cached
        ? `Não foi possível atualizar (${error instanceof Error ? error.message : 'erro desconhecido'}). A mostrar a previsão guardada de ${new Date(cached.fetchedAt).toLocaleString('pt-PT')}.`
        : error instanceof Error ? error.message : 'Não foi possível obter a previsão meteorológica.';
    } finally {
      button.disabled = false;
    }
  }

  function populateTypes() {
    const currentType = typeFilter.value;
    const types = [...new Set([...TYPES, ...tasks.map(taskType)])].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    typeFilter.innerHTML = '<option value="">Todos os tipos</option>' + types.map(type => `<option value="${escapeHTML(type)}">${escapeHTML(type)}</option>`).join('');
    typeFilter.value = currentType;
  }

  function refreshList() {
    list.innerHTML = renderTaskList(tasks, gardens, beds, plantings, wikiPlants, statusFilter.value, typeFilter.value, search.value.trim().toLocaleLowerCase('pt-PT'));
    const visibleCount = list.querySelectorAll('.task-card').length;
    root.querySelector('#task-count').textContent = `${visibleCount} tarefa(s)`;
  }

  function openEditor(task = null) {
    dialogContent.innerHTML = renderTaskForm(task, gardens, beds, plantings, wikiPlants);
    prepareRelationFields(dialogContent.querySelector('.task-form'), beds, plantings, wikiPlants);
    dialog.showModal();
  }

  root.oninput = event => {
    if (event.target === search) refreshList();
  };
  root.onchange = event => {
    if (event.target === statusFilter || event.target === typeFilter) refreshList();
    if (event.target.matches('.task-form select[name="gardenId"], .task-form select[name="bedId"]')) {
      prepareRelationFields(event.target.form, beds, plantings, wikiPlants);
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    const task = tasks.find(item => String(item.id) === button.dataset.id);
    switch (button.dataset.action) {
      case 'set-weather-location': {
        if (!navigator.geolocation) {
          weatherStatus.textContent = 'Este navegador não disponibiliza localização.';
          break;
        }
        button.disabled = true;
        weatherStatus.textContent = 'A aguardar autorização e localização…';
        try {
          const position = await new Promise((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: false,
              maximumAge: 86400000,
              timeout: 15000
            });
          });
          weatherSettings = {
            id: WEATHER_SETTINGS_ID,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            updatedAt: Date.now()
          };
          await DB.put(STORES.META, weatherSettings);
          const refreshButton = root.querySelector('[data-action="refresh-weather"]');
          refreshButton.disabled = false;
          button.textContent = 'Atualizar localização';
          await refreshWeather();
        } catch (error) {
          console.error(error);
          weatherStatus.textContent = error?.code === 1
            ? 'A localização não foi autorizada. Podes permiti-la nas definições do navegador e tentar novamente.'
            : error?.code === 2
              ? 'Não foi possível determinar a localização deste dispositivo.'
              : error?.code === 3
                ? 'A localização demorou demasiado. Tenta novamente.'
                : error instanceof Error ? error.message : 'Não foi possível guardar a localização.';
        } finally {
          button.disabled = false;
        }
        break;
      }
      case 'refresh-weather':
        await refreshWeather();
        break;
      case 'postpone-weather-watering': {
        const dueToday = tasks.filter(item => taskStatus(item) === 'pending'
          && taskType(item).toLocaleLowerCase('pt-PT') === 'rega'
          && taskDueDate(item) === todayValue());
        if (!dueToday.length || !confirm(`A previsão indica chuva. Adiar ${dueToday.length} rega(s) de hoje para amanhã? Confirma a chuva e a humidade do solo antes de prosseguir.`)) break;
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowValue = localDateValue(tomorrow);
        const changedAt = Date.now();
        try {
          await DB.writeBatch({
            puts: dueToday.map(item => ({
              store: STORES.TASKS,
              value: { ...item, dueDate: tomorrowValue, weatherAdjustedAt: changedAt }
            }))
          });
          tasks = await DB.getAll(STORES.TASKS);
          updateTaskBadge(tasks);
          refreshList();
          renderWeather();
          showToast(`${dueToday.length} rega(s) adiadas para amanhã`);
        } catch (error) {
          console.error(error);
          showToast('Não foi possível ajustar as tarefas de rega.');
        }
        break;
      }
      case 'create-weather-check': {
        const todayForecast = forecastDayForToday(currentWeatherForecast());
        if (!todayForecast) break;
        try {
          const now = Date.now();
          await DB.put(STORES.TASKS, {
            id: crypto.randomUUID(),
            title: 'Verificar a humidade do solo após calor previsto',
            type: 'Rega',
            dueDate: todayValue(),
            priority: 'Normal',
            description: `Máxima prevista de ${Math.round(todayForecast.maxTemperatureC)} °C e ${todayForecast.precipitationMm.toFixed(1)} mm de precipitação. Verificar o solo antes de regar.`,
            status: 'pending',
            createdAt: now,
            updatedAt: now
          });
          tasks = await DB.getAll(STORES.TASKS);
          updateTaskBadge(tasks);
          populateTypes();
          refreshList();
          renderWeather();
          showToast('Tarefa de verificação criada');
        } catch (error) {
          console.error(error);
          showToast('Não foi possível criar a tarefa de verificação.');
        }
        break;
      }
      case 'new-task':
        openEditor();
        break;
      case 'edit-task':
        if (task) openEditor(task);
        break;
      case 'close-dialog':
        dialog.close();
        break;
      case 'toggle-complete':
        if (!task) break;
        try {
          const completed = taskStatus(task) !== 'completed';
          await DB.put(STORES.TASKS, {
            ...task,
            status: completed ? 'completed' : 'pending',
            completedAt: completed ? Date.now() : null,
            updatedAt: Date.now()
          });
          tasks = await DB.getAll(STORES.TASKS);
          updateTaskBadge(tasks);
          refreshList();
          showToast(completed ? 'Tarefa concluída' : 'Tarefa reaberta');
        } catch (error) {
          console.error(error);
          showToast('Não foi possível atualizar o estado da tarefa.');
        }
        break;
      case 'delete-task':
        if (!task || !confirm(`Apagar a tarefa “${taskTitle(task)}”? Poderá ser recuperada pela Lixeira durante 30 dias.`)) break;
        try {
          await DB.delete(STORES.TASKS, task.id);
          tasks = tasks.filter(item => item.id !== task.id);
          updateTaskBadge(tasks);
          populateTypes();
          refreshList();
          showToast('Tarefa apagada');
        } catch (error) {
          console.error(error);
          showToast('Não foi possível apagar a tarefa.');
        }
        break;
    }
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('.task-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const previous = tasks.find(task => String(task.id) === form.dataset.id);
    const now = Date.now();
    const task = {
      ...(previous || {}),
      id: previous?.id || crypto.randomUUID(),
      title: values.title.trim(),
      type: values.type,
      dueDate: values.dueDate,
      priority: values.priority,
      description: values.description.trim(),
      gardenId: values.gardenId || '',
      bedId: values.bedId || '',
      plantingId: values.plantingId || '',
      status: previous ? taskStatus(previous) : 'pending',
      createdAt: previous?.createdAt || now,
      updatedAt: now
    };
    try {
      await DB.put(STORES.TASKS, task);
      tasks = await DB.getAll(STORES.TASKS);
      updateTaskBadge(tasks);
      populateTypes();
      refreshList();
      dialog.close();
      showToast(previous ? 'Tarefa atualizada' : 'Tarefa guardada');
    } catch (error) {
      console.error(error);
      showToast('Não foi possível guardar a tarefa.');
    }
  };

  populateTypes();
  refreshList();
  renderWeather();
}
