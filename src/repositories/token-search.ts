import type { Table } from 'dexie';

export interface SearchableRecord {
  id: string;
  searchTokens?: string[];
}

export async function searchIdsByPrefixes<T extends SearchableRecord>(table: Table<T, string>, tokens: readonly string[]): Promise<string[]> {
  if (!tokens.length) return [];
  const sets = await Promise.all(tokens.map(async token => {
    const keys = await table.where('searchTokens').startsWith(token).primaryKeys();
    return new Set(keys.map(String));
  }));
  const [first, ...rest] = sets;
  return [...first].filter(id => rest.every(set => set.has(id)));
}
