import { initDB, DB, STORES } from './db.js';
import { ensureWikiSeed } from './seed.js';
import { escapeHTML, showToast } from './utils.js';

const CHANNELS = {
  hoje: { title: 'Hoje', subtitle: 'A tua fila rápida de trabalho', icon: '☀️', description: 'Nenhuma tarefa pendente por agora.' },
  hortas: { title: 'Hortas', subtitle: 'Zonas e canteiros', icon: '🌿', description: 'Ainda não existem hortas configuradas.' },
  tarefas: { title: 'Tarefas', subtitle: 'Rega, adubo e intervenções', icon: '✓', description: 'Nenhuma tarefa registada.' },
  historico: { title: 'Histórico', subtitle: 'Atividades da tua horta', icon: '🕘', description: 'O histórico aparecerá depois da primeira intervenção.' },
  wiki: { title: 'Wiki', subtitle: 'Biblioteca botânica', icon: '📖', description: '' },
  backup: { title: 'Backup', subtitle: 'Exportar e restaurar dados', icon: '💾', description: 'A infraestrutura de backup está preparada para o próximo passo.' }
};

const app = document.querySelector('#app');
const drawer = document.querySelector('#app-drawer');
const channelTitle = document.querySelector('#channel-title');
const channelSubtitle = document.querySelector('#channel-subtitle');

function renderEmpty(channel) {
  return `
    <div class="card">
      <div class="empty-state">
        <div>
          <span class="empty-state__icon">${channel.icon}</span>
          <strong>${escapeHTML(channel.description)}</strong>
        </div>
      </div>
    </div>
  `;
}

async function renderWiki() {
  const plants = await DB.getAll(STORES.WIKI);
  const cards = plants.map(plant => `
    <article class="card">
      <h2>${escapeHTML(plant.nome)}</h2>
      <p class="muted"><em>${escapeHTML(plant.nomeCientifico)}</em></p>
      <p class="muted">${escapeHTML(plant.categoria)} · ${escapeHTML(plant.ciclo)}</p>
    </article>
  `).join('');

  return `
    <div class="status-row" aria-label="Resumo da Wiki">
      <div class="status-chip"><strong>${plants.length}</strong><span>plantas</span></div>
      <div class="status-chip"><strong>PT</strong><span>clima Ibérico</span></div>
      <div class="status-chip"><strong>1.0</strong><span>seed inicial</span></div>
    </div>
    ${cards}
  `;
}

async function navigate(channelName) {
  const channel = CHANNELS[channelName] || CHANNELS.hoje;
  channelTitle.textContent = channel.title;
  channelSubtitle.textContent = channel.subtitle;

  document.querySelectorAll('[data-nav]').forEach(button => {
    button.classList.toggle('active', button.dataset.nav === channelName);
  });

  app.innerHTML = channelName === 'wiki' ? await renderWiki() : renderEmpty(channel);
  localStorage.setItem('raizdigital.channel', channelName);
  closeDrawer();
}

function openDrawer() {
  drawer.classList.add('open');
  document.querySelector('#channel-menu')?.setAttribute('aria-expanded', 'true');
}

function closeDrawer() {
  drawer.classList.remove('open');
  document.querySelector('#channel-menu')?.setAttribute('aria-expanded', 'false');
}

async function init() {
  try {
    await initDB();
    const seeded = await ensureWikiSeed();
    if (seeded) showToast('Wiki inicial preparada');

    document.querySelectorAll('[data-nav]').forEach(button => {
      button.addEventListener('click', () => navigate(button.dataset.nav));
    });

    document.querySelector('#channel-menu').addEventListener('click', openDrawer);
    document.querySelector('#drawer-close').addEventListener('click', closeDrawer);

    const channel = localStorage.getItem('raizdigital.channel') || 'hoje';
    await navigate(CHANNELS[channel] ? channel : 'hoje');

    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.register('./sw.js');
    }
  } catch (error) {
    console.error(error);
    app.innerHTML = `
      <div class="card">
        <h2>Não foi possível iniciar a aplicação</h2>
        <p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p>
      </div>
    `;
  }
}

init();
