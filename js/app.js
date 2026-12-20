import { initDB } from './db.js';
import { ensureWikiSeed } from './seed.js';
import { escapeHTML, showToast } from './utils.js';
import { renderWiki } from './views/wiki.js';
import { renderGardens } from './views/gardens.js';
import { renderLunarCalendar } from './views/lunar.js';
import { renderLibrary } from './views/library.js';
import { renderTasks, renderToday } from './views/tasks.js';
import { renderBackup } from './views/backup.js';

const CHANNELS = {
  hoje: { title: 'Hoje', subtitle: 'A tua fila rápida de trabalho', icon: '☀️', description: 'Nenhuma tarefa pendente por agora.' },
  lua: { title: 'Calendário lunar', subtitle: 'Fases lunares e épocas de cultivo da Wiki', icon: '🌙', description: '' },
  hortas: { title: 'Hortas', subtitle: 'Zonas e canteiros', icon: '🌿', description: 'Ainda não existem hortas configuradas.' },
  tarefas: { title: 'Tarefas', subtitle: 'Rega, adubo e intervenções', icon: '✓', description: 'Nenhuma tarefa registada.' },
  historico: { title: 'Histórico', subtitle: 'Atividades da tua horta', icon: '🕘', description: 'O histórico aparecerá depois da primeira intervenção.' },
  caderno: { title: 'Caderno', subtitle: 'A tua biblioteca pessoal de informação', icon: '📚', description: '' },
  wiki: { title: 'Wiki', subtitle: 'Biblioteca botânica', icon: '📖', description: '' },
  backup: { title: 'Backup', subtitle: 'Exportar e restaurar os teus dados', icon: '💾', description: '' }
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

async function navigate(channelName) {
  const channel = CHANNELS[channelName] || CHANNELS.hoje;
  channelTitle.textContent = channel.title;
  channelSubtitle.textContent = channel.subtitle;

  document.querySelectorAll('[data-nav]').forEach(button => {
    button.classList.toggle('active', button.dataset.nav === channelName);
  });

  if (channelName === 'wiki') {
    await renderWiki(app);
  } else if (channelName === 'hortas') {
    await renderGardens(app);
  } else if (channelName === 'lua') {
    await renderLunarCalendar(app);
  } else if (channelName === 'caderno') {
    await renderLibrary(app);
  } else if (channelName === 'tarefas') {
    await renderTasks(app);
  } else if (channelName === 'hoje') {
    await renderToday(app);
  } else if (channelName === 'backup') {
    await renderBackup(app);
  } else {
    app.innerHTML = renderEmpty(channel);
  }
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

    document.addEventListener('click', event => {
      const button = event.target.closest?.('[data-nav]');
      if (button) navigate(button.dataset.nav);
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
