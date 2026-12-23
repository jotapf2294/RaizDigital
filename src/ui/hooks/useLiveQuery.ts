import { liveQuery } from 'dexie';
import { useEffect, useState, type DependencyList } from 'react';

export function useLiveQuery<T>(querier: () => Promise<T> | T, deps: DependencyList = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);

  useEffect(() => {
    const subscription = liveQuery(querier).subscribe({
      next: nextValue => setValue(nextValue),
      error: error => console.error('Live query falhou.', error)
    });
    return () => subscription.unsubscribe();
  }, deps);

  return value;
}
