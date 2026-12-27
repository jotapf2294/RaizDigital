import type Dexie from 'dexie';
import type { Transaction } from 'dexie';
import { searchTokens } from '@/domain/search';
import { DEXIE_SCHEMA } from './schema';

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function wikiSearchTokens(record: Record<string, unknown>): string[] {
  return searchTokens([
    text(record.nomeComum), text(record.nomeCientifico), text(record.familia), text(record.categoria),
    text(record.ciclo), text(record.descricao), text(record.epocaSementeira), text(record.epocaPlantacao),
    text(record.espacamento), text(record.luz), text(record.rega), text(record.solo), text(record.ph),
    text(record.faseLunarIdeal), text(record.faseLunarSementeira), text(record.faseLunarPoda),
    text(record.faseLunarColheita), text(record.adubacaoRecomendada), text(record.germinacao),
    record.diasAteColheita === null || record.diasAteColheita === undefined ? null : String(record.diasAteColheita),
    text(record.companheirismo), list(record.pragas), list(record.tags), list(record.fontes)
  ]);
}

const SEARCH_SCHEMA: Record<string, string> = {
  ...DEXIE_SCHEMA,
  meta: 'key',
  wiki_plantas: 'id, deletedAt, updatedAt, nomeComum, familia, categoria, ciclo, *tags, *searchTokens',
  caderno_docs: 'id, pastaId, deletedAt, updatedAt, favorito, fixado, *tags, *searchTokens, [pastaId+updatedAt]'
};

export interface DexieMigration {
  version: number;
  schema: Record<string, string>;
  upgrade?: (tx: Transaction) => Promise<void>;
}

export const MIGRATIONS: readonly DexieMigration[] = [
  {
    version: 1,
    schema: DEXIE_SCHEMA
  },
  {
    version: 2,
    schema: { ...DEXIE_SCHEMA, meta: 'key' }
  },
  {
    version: 3,
    schema: SEARCH_SCHEMA,
    upgrade: async transaction => {
      await transaction.table('wiki_plantas').toCollection().modify((record: Record<string, unknown>) => {
        record.faseLunarIdeal ??= null;
        record.adubacaoRecomendada ??= null;
        record.germinacao ??= null;
        record.diasAteColheita ??= null;
        record.companheirismo ??= null;
        record.pragas ??= [];
        record.tags ??= [];
        record.fontes ??= [];
        record.searchTokens = wikiSearchTokens(record);
      });
      await transaction.table('caderno_docs').toCollection().modify((record: Record<string, unknown>) => {
        record.favorito ??= false;
        record.fixado ??= false;
        record.tags ??= [];
        record.searchTokens = searchTokens([text(record.titulo), text(record.conteudoMd), list(record.tags)]);
      });
    }
  },
  {
    version: 4,
    schema: SEARCH_SCHEMA,
    upgrade: async transaction => {
      await transaction.table('wiki_plantas').toCollection().modify((record: Record<string, unknown>) => {
        record.faseLunarSementeira ??= record.faseLunarIdeal ?? null;
        record.faseLunarPoda ??= 'Lua minguante';
        record.faseLunarColheita ??= 'Lua cheia';
        record.editedManually ??= true;
        record.searchTokens = wikiSearchTokens(record);
      });
    }
  },
  {
    version: 5,
    schema: {
      ...SEARCH_SCHEMA,
      planos_adubacao: 'id, hortaId, canteiroId, plantaInstanciaId, ativo, nextDueAt, deletedAt, updatedAt, [hortaId+ativo], [canteiroId+ativo], [plantaInstanciaId+ativo]'
    }
  },
  {
    version: 6,
    schema: {
      ...SEARCH_SCHEMA,
      planos_adubacao: 'id, hortaId, canteiroId, plantaInstanciaId, ativo, nextDueAt, deletedAt, updatedAt, [hortaId+ativo], [canteiroId+ativo], [plantaInstanciaId+ativo]',
      rotation_mutes: 'id, canteiroId, wikiPlantaId, epoca, deletedAt, updatedAt, [canteiroId+epoca]'
    }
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
