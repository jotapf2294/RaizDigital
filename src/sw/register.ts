import { Capacitor } from '@capacitor/core';

let registration: ServiceWorkerRegistration | null = null;
let reloadOnControllerChange = false;
let registered = false;

function dispatch(name: string): void {
  window.dispatchEvent(new CustomEvent(name));
}

function watchInstallation(worker: ServiceWorker | null): void {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state !== 'installed') return;
    if (navigator.serviceWorker.controller) dispatch('raizdigital:update-available');
    else dispatch('raizdigital:offline-ready');
  });
}

export async function registerServiceWorker(): Promise<void> {
  if (Capacitor.isNativePlatform()) return;
  if (registered || !('serviceWorker' in navigator)) return;
  registered = true;
  try {
    registration = await navigator.serviceWorker.register(new URL('service-worker.js', document.baseURI).toString(), {
      scope: './',
      type: 'classic'
    });
    if (registration.waiting) dispatch('raizdigital:update-available');
    watchInstallation(registration.installing);
    registration.addEventListener('updatefound', () => watchInstallation(registration?.installing ?? null));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadOnControllerChange) window.location.reload();
    });
  } catch (error) {
    registered = false;
    console.error('Não foi possível registar o Service Worker.', error);
  }
}

export async function applyServiceWorkerUpdate(): Promise<void> {
  const current = registration ?? await navigator.serviceWorker.getRegistration();
  if (!current?.waiting) return;
  reloadOnControllerChange = true;
  current.waiting.postMessage({ type: 'SKIP_WAITING' });
}
