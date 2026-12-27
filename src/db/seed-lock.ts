/**
 * Lock de exclusão mútua para o seed de dados de demonstração.
 *
 * Problema: o DatabaseProvider executa useEffect duas vezes em React StrictMode,
 * e utilizadores podem abrir várias abas. Sem um lock, seedLocalData() pode correr
 * em paralelo, duplicando revisões, eventos da outbox e marcadores em meta.
 *
 * Estratégia:
 *  1. navigator.locks.request (quando disponível) — serializa entre abas/origens.
 *  2. Fila de promises module-level — serializa chamadas concorrentes na mesma aba.
 *
 * Ambas são usadas em conjunto: a fila garante ordem dentro da aba; o lock de
 * navegador garante exclusão entre abas.
 */

type ReleaseLock = () => void;

const queue: Array<{ resolve: (release: ReleaseLock) => void; reject: (reason: unknown) => void }> = [];
let locked = false;

function dequeue(): void {
  if (locked || queue.length === 0) return;
  locked = true;
  const next = queue.shift()!;
  next.resolve(releaseLock);
}

function releaseLock(): void {
  locked = false;
  dequeue();
}

function queueLock(): Promise<ReleaseLock> {
  return new Promise((resolve, reject) => {
    queue.push({ resolve, reject });
    dequeue();
  });
}

/**
 * Adquire um lock nomeado (cross-tab) com fallback para fila module-level.
 * Deve ser usado com `async using` ou try/finally chamando `release()`.
 */
export async function withSeedLock<T>(work: () => Promise<T>): Promise<T> {
  const release = await acquireSeedLock();
  try {
    return await work();
  } finally {
    release();
  }
}

export async function acquireSeedLock(): Promise<ReleaseLock> {
  if (typeof navigator !== 'undefined' && 'locks' in navigator) {
    try {
      const lock = await (navigator.locks as any).request('raizdigital-seed', {});
      if (lock) return () => lock.release();
    } catch {
      // Fallback para a fila module-level abaixo.
    }
  }
  return queueLock();
}

/**
 * Força a libertação de qualquer lock pendente (útil em testes).
 */
export function resetSeedLockForTests(): void {
  locked = false;
  while (queue.length) {
    const item = queue.shift()!;
    item.reject(new Error('seed lock resetado para testes'));
  }
}
