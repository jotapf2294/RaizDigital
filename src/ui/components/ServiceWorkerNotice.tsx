import { useEffect, useState } from 'react';
import { applyServiceWorkerUpdate, registerServiceWorker } from '@/sw/register';

type Notice = 'offline' | 'update' | null;

export function ServiceWorkerNotice() {
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    let timer: number | undefined;
    const offline = () => {
      setNotice('offline');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNotice(current => current === 'offline' ? null : current), 4500);
    };
    const update = () => setNotice('update');
    window.addEventListener('raizdigital:offline-ready', offline);
    window.addEventListener('raizdigital:update-available', update);
    registerServiceWorker();
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('raizdigital:offline-ready', offline);
      window.removeEventListener('raizdigital:update-available', update);
    };
  }, []);

  if (!notice) return null;
  return (
    <aside className="fixed inset-x-3 top-3 z-[70] flex items-start gap-3 rounded-xl border border-white/10 bg-rd-card/95 px-3 py-2 text-sm shadow-2xl shadow-black/40 backdrop-blur md:left-auto md:w-96">
      <span className="mt-0.5 text-lg" aria-hidden="true">{notice === 'update' ? '🔄' : '✓'}</span>
      <div className="min-w-0 flex-1">
        <strong className="block text-sm">{notice === 'update' ? 'Nova versão disponível' : 'App pronta para uso offline'}</strong>
        <p className="mt-0.5 text-xs leading-5 text-rd-muted">
          {notice === 'update' ? 'Atualiza para carregar os recursos mais recentes.' : 'O App Shell já está guardado neste dispositivo.'}
        </p>
      </div>
      {notice === 'update' ? (
        <button type="button" onClick={() => applyServiceWorkerUpdate()} className="shrink-0 rounded-lg bg-rd-primary px-2.5 py-1.5 text-xs font-bold text-white">Atualizar</button>
      ) : null}
      <button type="button" onClick={() => setNotice(null)} aria-label="Fechar aviso" className="shrink-0 rounded-lg px-1.5 text-lg text-rd-muted hover:bg-white/5 hover:text-rd-text">×</button>
    </aside>
  );
}
