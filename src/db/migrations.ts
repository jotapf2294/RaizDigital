import type Dexie from 'dexie';
import type { Transaction } from 'dexie';
import { DEXIE_SCHEMA } from './schema';

export interface DexieMigration {
  version: number;
  schema: Record<string, string>;
  upgrade?: (tx: Transaction) => Promise<void>;
}

export const MIGRATIONS: readonly DexieMigration[] = [
  {
    version: 1,
    schema: DEXIE_SCHEMA
  }
];

export function applyMigrations(database: Dexie, migrations: readonly DexieMigration[] = MIGRATIONS): void {
  const versions = new Set<number>();
  [...migrations]
    .sort((left, right) => left.version - right.version)
    .forEach(migration => {
      if (!Number.isInteger(migration.version) || migration.version < 1) {
        throw new Error(`Versão de migração Dexie inválida: ${migration.version}`);
      }
      if (versions.has(migration.version)) {
        throw new Error(`Migração Dexie duplicada para a versão ${migration.version}`);
      }
      versions.add(migration.version);
      let version = database.version(migration.version).stores(migration.schema);
      if (migration.upgrade) version = version.upgrade(migration.upgrade);
    });
}
