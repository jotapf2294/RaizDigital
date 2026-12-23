import { z } from 'zod';
import { isoDateTimeSchema } from '@/domain/schemas';

export const BACKUP_FORMAT = 'raiz-digital-backup';
export const BACKUP_VERSION = 2;
export const BACKUP_MANIFEST_FILE = 'backup.json';
export const BACKUP_MEDIA_DIR = 'media/';

export interface MediaManifestEntry {
  path: string;
  mime: string;
  size: number;
  sha256: string;
  table: 'anexos_media';
  recordId: string;
  field: 'blob' | 'thumbnail';
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: string;
  recordCounts: Record<string, number>;
  tables: Record<string, unknown[]>;
  mediaFiles: MediaManifestEntry[];
  tableChecksums: Record<string, string>;
  checksum: string;
}

export interface BackupPreview {
  fileName: string;
  archiveSize: number;
  legacy?: boolean;
  manifest: BackupManifest;
  tables: Record<string, unknown[]>;
  media: Map<string, Uint8Array>;
}

export type RestoreMode = 'replace' | 'merge';

export interface RestoreConflict {
  table: string;
  id: string;
  reason: string;
}

export interface RestoreResult {
  mode: RestoreMode;
  restored: number;
  merged: number;
  skipped: number;
  conflicts: RestoreConflict[];
}

function canonicalise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .filter(key => record[key] !== undefined)
        .map(key => [key, canonicalise(record[key])])
    );
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalise(value));
}

const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/i, 'Checksum SHA-256 inválido.');

export const mediaManifestEntrySchema = z.object({
  path: z.string().startsWith(BACKUP_MEDIA_DIR),
  mime: z.string().min(1),
  size: z.number().int().nonnegative(),
  sha256: sha256Schema,
  table: z.literal('anexos_media'),
  recordId: z.string().min(1),
  field: z.enum(['blob', 'thumbnail'])
});

export const backupManifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  schemaVersion: z.number().int().positive(),
  exportedAt: isoDateTimeSchema,
  recordCounts: z.record(z.string(), z.number().int().nonnegative()),
  tables: z.record(z.string(), z.array(z.unknown())),
  mediaFiles: z.array(mediaManifestEntrySchema),
  tableChecksums: z.record(z.string(), sha256Schema),
  checksum: sha256Schema
});
