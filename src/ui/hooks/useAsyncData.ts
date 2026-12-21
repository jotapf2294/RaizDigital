import { useEffect, useState, type DependencyList } from 'react';

export interface AsyncData<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

export function useAsyncData<T>(loader: () => Promise<T>, deps: DependencyList = []): AsyncData<T> {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ data: T | undefined; loading: boolean; error: Error | null }>({
    data: undefined,
    loading: true,
    error: null
  });

  useEffect(() => {
    let cancelled = false;
    setState(previous => ({ ...previous, loading: true, error: null }));
    Promise.resolve()
      .then(loader)
      .then(data => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch(error => {
        if (!cancelled) setState({ data: undefined, loading: false, error: error instanceof Error ? error : new Error(String(error)) });
      });
    return () => {
      cancelled = true;
    };
  }, [version, ...deps]);

  return { ...state, reload: () => setVersion(value => value + 1) };
}
