import { StorageQuotaError } from '@/domain/errors';

export interface StorageStatus {
  persisted: boolean;
  usage: number | null;
  quota: number | null;
}

function hasStorageManager(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.storage);
}

export async function getStorageStatus(): Promise<StorageStatus> {
  if (!hasStorageManager()) return { persisted: false, usage: null, quota: null };
  try {
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const estimate = navigator.storage.estimate ? await navigator.storage.estimate() : null;
    return {
      persisted,
      usage: typeof estimate?.usage === 'number' ? estimate.usage : null,
      quota: typeof estimate?.quota === 'number' ? estimate.quota : null
    };
  } catch {
    return { persisted: false, usage: null, quota: null };
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (!hasStorageManager() || !navigator.storage.persist) return false;
  return navigator.storage.persist();
}

export function isQuotaExceeded(error: unknown): boolean {
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) return error.name === 'QuotaExceededError';
  return error instanceof Error && /quota/i.test(error.name);
}

export async function assertStorageAvailable(additionalBytes: number): Promise<void> {
  const status = await getStorageStatus();
  if (status.usage === null || status.quota === null || status.quota <= 0) return;
  if (status.usage + additionalBytes > status.quota * 0.95) {
    throw new StorageQuotaError(
      'Não há espaço local suficiente para guardar estes dados.',
      status.usage,
      status.quota
    );
  }
}
