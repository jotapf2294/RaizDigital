const LAST_EXPORT_KEY = 'raizdigital.backup.lastExport';
const LAST_REMINDER_KEY = 'raizdigital.backup.lastReminder';
const REMINDER_INTERVAL = 7 * 86400000;

function showReminderBanner() {
  if (document.querySelector('#backup-reminder-banner')) return;
  const banner = document.createElement('aside');
  banner.id = 'backup-reminder-banner';
  banner.className = 'backup-reminder-banner';
  banner.setAttribute('role', 'status');
  banner.innerHTML = `
    <div><strong>Está na altura de proteger os teus dados.</strong><p>Exporta um backup e guarda-o fora deste dispositivo.</p></div>
    <div class="backup-reminder-actions">
      <button class="button button-primary" type="button" data-reminder-action="backup">Exportar agora</button>
      <button class="button button-quiet" type="button" data-reminder-action="dismiss">Fechar</button>
    </div>
  `;
  banner.addEventListener('click', event => {
    const button = event.target.closest?.('[data-reminder-action]');
    if (!button) return;
    if (button.dataset.reminderAction === 'backup') {
      document.querySelector('[data-nav="backup"]')?.click();
    } else {
      localStorage.setItem(LAST_REMINDER_KEY, String(Date.now()));
    }
    banner.remove();
  });
  document.body.appendChild(banner);
}

async function showBrowserNotification() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options = {
    body: 'Exporta um backup e guarda-o fora deste dispositivo.',
    tag: 'raizdigital-weekly-backup-reminder'
  };
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.ready;
    if (registration.showNotification) {
      await registration.showNotification('Lembrete de backup · RaizDigital', options);
      return;
    }
  }
  new Notification('Lembrete de backup · RaizDigital', options);
}

export function markBackupExported() {
  localStorage.setItem(LAST_EXPORT_KEY, String(Date.now()));
  localStorage.removeItem(LAST_REMINDER_KEY);
  document.querySelector('#backup-reminder-banner')?.remove();
}

export function requestBackupNotificationPermission() {
  if (!('Notification' in window)) return Promise.resolve('unsupported');
  return Notification.requestPermission();
}

export function updateBackupReminderSettings(root) {
  const button = root.querySelector('[data-action="enable-backup-notifications"]');
  const status = root.querySelector('#backup-notification-status');
  if (!button || !status) return;
  if (!('Notification' in window)) {
    button.disabled = true;
    button.textContent = 'Notificações não suportadas';
    status.textContent = 'Este navegador não disponibiliza notificações.';
  } else if (Notification.permission === 'granted') {
    button.disabled = true;
    button.textContent = 'Notificações ativadas';
    status.textContent = 'A notificação semanal é apresentada quando abres ou regressas à aplicação; não funciona como alerta garantido com a app fechada.';
  } else if (Notification.permission === 'denied') {
    button.disabled = true;
    button.textContent = 'Permissão bloqueada no navegador';
    status.textContent = 'Altera a permissão de notificações nas definições do navegador para as ativar.';
  } else {
    button.disabled = false;
    button.textContent = 'Ativar notificações do navegador';
    status.textContent = 'O lembrete dentro da aplicação funciona sem permissão. As notificações do navegador são opcionais.';
  }
}

export function checkBackupReminder() {
  const now = Date.now();
  const lastExport = Number(localStorage.getItem(LAST_EXPORT_KEY)) || 0;
  const lastReminder = Number(localStorage.getItem(LAST_REMINDER_KEY)) || 0;
  if ((lastExport && now - lastExport < REMINDER_INTERVAL)
    || (lastReminder && now - lastReminder < REMINDER_INTERVAL)) return;
  localStorage.setItem(LAST_REMINDER_KEY, String(now));
  showReminderBanner();
  showBrowserNotification().catch(error => console.error('Não foi possível apresentar a notificação de backup.', error));
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkBackupReminder();
});
window.addEventListener('focus', checkBackupReminder);
