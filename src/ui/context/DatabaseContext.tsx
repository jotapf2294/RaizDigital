import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getDatabase, getStorageStatus, requestPersistentStorage, type RaizDigitalDatabase, type StorageStatus } from '@/db';
import { seedLocalData } from '@/db/seed';
import { createRepositories, type Repositories } from '@/repositories';

export interface DatabaseContextValue {
  db: RaizDigitalDatabase;
  repos: Repositories;
  storage: StorageStatus;
  refreshStorage: () => Promise<void>;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<DatabaseContextValue, 'refreshStorage'> | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const db = await getDatabase();
        const repos = createRepositories(db);
        await seedLocalData(db, repos).catch(error => console.warn('Não foi possível preparar os dados de demonstração.', error));
        await requestPersistentStorage().catch(() => false);
        const storage = await getStorageStatus();
        if (!cancelled) setState({ db, repos, storage });
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason : new Error(String(reason)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshStorage = useCallback(async (): Promise<void> => {
    const storage = await getStorageStatus();
    setState(current => current ? { ...current, storage } : current);
  }, []);

  if (error) {
    return (
      <div className="grid h-full place-items-center bg-rd-bg p-6 text-rd-text">
        <div className="max-w-lg rounded-2xl border border-rd-danger/30 bg-rd-card p-6">
          <h1 className="text-lg font-bold">Não foi possível abrir a base de dados local</h1>
          <p className="mt-2 text-sm leading-6 text-rd-muted">{error.message}</p>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="grid h-full place-items-center bg-rd-bg text-rd-muted">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-rd-primary border-t-transparent" />
          <p className="text-sm font-semibold">A abrir a base de dados local…</p>
        </div>
      </div>
    );
  }

  return (
    <DatabaseContext.Provider value={{ ...state, refreshStorage }}>
      {children}
    </DatabaseContext.Provider>
  );
}

export function useDatabase(): DatabaseContextValue {
  const value = useContext(DatabaseContext);
  if (!value) throw new Error('useDatabase tem de ser usado dentro de DatabaseProvider.');
  return value;
}
