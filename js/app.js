import { DB, initDB, TRASH_RETENTION_DAYS } from './db.js';
import { ensureWikiSeed } from './seed.js';
import { escapeHTML, showToast } from './utils.js';
import { checkBackupReminder } from './backup-reminders.js';
import { renderWiki } from './views/wiki.js';
import { renderGardens } from './views/gardens.js';
import { renderLunarCalendar } from './views/lunar.js';
import { renderLibrary } from './views/library.js';
import { renderTasks, renderToday } from './views/tasks.js';
import { renderBackup } from './views/backup.js';
import { renderTrash } from './views/trash.js';
import { renderPestJournal } from './views/pests.js';
import { renderHarvests } from './views/harvests.js';
import { renderInventory } from './views/inventory.js';
import { renderTimeline } from './views/timeline.js';
import { renderWaterDiary } from './views/water.js';
import { renderEconomics } from './views/economics.js';

const CHANNELS = {
  hoje: { title: 'Hoje', subtitle: 'A tua fila rápida de trabalho', icon: '☀️', description: 'Nenhuma tarefa pendente por agora.' },
  lua: { title: 'Calendário lunar', subtitle: 'Fases lunares e épocas de cultivo da Wiki', icon: '🌙', description: '' },
  hortas: { title: 'Hortas', subtitle: 'Zonas e canteiros', icon: '🌿', description: 'Ainda não existem hortas configuradas.' },
  tarefas: { title: 'Tarefas', subtitle: 'Rega, adubo e intervenções', icon: '✓', description: 'Nenhuma tarefa registada.' },
  agua: { title: 'Diário de água', subtitle: 'Registos de rega e chuva', icon: '💧', description: '' },
  colheitas: { title: 'Colheitas', subtitle: 'Registos e produtividade', icon: '🧺', description: '' },
  rendimento: { title: 'Rendimento', subtitle: 'Custos e valor das colheitas', icon: '🪙', description: '' },
  inventario: { title: 'Inventário', subtitle: 'Sementes e materiais', icon: '📦', description: '' },
  historico: { title: 'Diário da horta', subtitle: 'Cronologia de atividades e cuidados', icon: '🕘', description: '' },
  caderno: { title: 'Caderno', subtitle: 'A tua biblioteca pessoal de informação', icon: '📚', description: '' },
  wiki: { title: 'Wiki', subtitle: 'Biblioteca botânica', icon: '📖', description: '' },
  backup: { title: 'Backup', subtitle: 'Exportar e restaurar os teus dados', icon: '💾', description: '' },
  lixeira: { title: 'Lixeira', subtitle: 'Recuperar itens apagados', icon: '🗑️', description: '' },
  pragas: { title: 'Pragas e doenças', subtitle: 'Diário de observações e fotografias', icon: '🐛', description: '' }
};

const app = document.querySelector('#app');
const drawer = document.querySelector('#app-drawer');
const drawerBackdrop = document.querySelector('#drawer-backdrop');
const channelTitle = document.querySelector('#channel-title');
const channelSubtitle = document.querySelector('#channel-subtitle');
const connectionStatus = document.querySelector('#connection-status');

function updateConnectionStatus() {
  if (!connectionStatus) return;
  const offline = navigator.onLine === false;
  connectionStatus.hidden = !offline;
  connectionStatus.dataset.state = offline ? 'offline' : 'online';
}

window.addEventListener('online', updateConnectionStatus);
window.addEventListener('offline', updateConnectionStatus);
updateConnectionStatus();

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
  } else if (channelName === 'agua') {
    await renderWaterDiary(app);
  } else if (channelName === 'hoje') {
    await renderToday(app);
  } else if (channelName === 'backup') {
    await renderBackup(app);
  } else if (channelName === 'lixeira') {
    await renderTrash(app);
  } else if (channelName === 'pragas') {
    await renderPestJournal(app);
  } else if (channelName === 'colheitas') {
    await renderHarvests(app);
  } else if (channelName === 'rendimento') {
    await renderEconomics(app);
  } else if (channelName === 'inventario') {
    await renderInventory(app);
  } else if (channelName === 'historico') {
    await renderTimeline(app);
  } else {
    app.innerHTML = renderEmpty(channel);
  }
  localStorage.setItem('raizdigital.channel', channelName);
  closeDrawer();
}

function openDrawer() {
  drawer.inert = false;
  drawer.setAttribute('aria-hidden', 'false');
  drawer.classList.add('open');
  document.querySelector('#channel-menu')?.setAttribute('aria-expanded', 'true');
  drawerBackdrop.hidden = false;
  drawer.querySelector('[data-nav]')?.focus();
}

function closeDrawer(returnFocus = false) {
  const wasOpen = drawer.classList.contains('open');
  const shouldReturnFocus = returnFocus || drawer.contains(document.activeElement);
  drawer.classList.remove('open');
  drawer.inert = true;
  drawer.setAttribute('aria-hidden', 'true');
  document.querySelector('#channel-menu')?.setAttribute('aria-expanded', 'false');
  drawerBackdrop.hidden = true;
  if (shouldReturnFocus && wasOpen) document.querySelector('#channel-menu')?.focus();
}

async function init() {
  try {
    await initDB();
    const expiredItems = await DB.purgeExpiredTrash();
    if (expiredItems) showToast(`${expiredItems} item(ns) com mais de ${TRASH_RETENTION_DAYS} dias foram removidos da lixeira`);
    const seeded = await ensureWikiSeed();
    if (seeded) showToast('Wiki inicial preparada');

    document.addEventListener('click', event => {
      const button = event.target.closest?.('[data-nav]');
      if (button) navigate(button.dataset.nav);
    });

    document.querySelector('#channel-menu').addEventListener('click', openDrawer);
    drawerBackdrop.addEventListener('click', () => closeDrawer(true));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drawer.classList.contains('open')) closeDrawer(true);
    });

    const channel = localStorage.getItem('raizdigital.channel') || 'hoje';
    await navigate(CHANNELS[channel] ? channel : 'hoje');

    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('./sw.js');
      } catch (error) {
        console.error('Não foi possível preparar ou atualizar a cache offline.', error);
        if (!navigator.serviceWorker.controller) {
          showToast('A app continua aberta, mas ainda não foi preparada para uso offline. Liga-te à internet e volta a abrir.');
        }
      }
    } else {
      console.warn('Este navegador não suporta a cache offline da aplicação.');
    }
    checkBackupReminder();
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
