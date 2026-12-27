import { useEffect, useState } from 'react';

/**
 * Devolve o valor apenas depois de ele se manter estável durante `delayMs`.
 * Usado para não disparar uma pesquisa completa à base de dados em cada tecla.
 */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
