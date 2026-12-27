import type { RaizDigitalDatabase } from '@/db/database';
import { SCHEMA_VERSION, TABLE_NAMES } from '@/db/schema';

// Tabelas introduzidas em cada versão do esquema. Backups de versões anteriores
// não contêm essas tabelas; ao restaurar, preenchem-se com [].
export const TABLE_INTRODUCED_IN: Record<string, number> = {
  planos_adubacao: 5
};
import { getStorageStatus, isQuotaExceeded } from '@/db/storage';
import { createBase } from '@/domain/base';
import { bytesToArrayBuffer } from '@/domain/blob';
import type { AnexoMedia, BackupLog } from '@/domain/entities';
import { StorageQuotaError, ValidationError } from '@/domain/errors';
import { sha256Hex } from '@/domain/hash';
import { TABLE_SCHEMAS } from '@/domain/schemas';
import { nowIso } from '@/domain/time';
import type { BackupsLogRepository } from '@/repositories/backups-repository';
import {
  BACKUP_FORMAT,
  BACKUP_MANIFEST_FILE,
  BACKUP_MEDIA_DIR,
  BACKUP_VERSION,
  backupManifestSchema,
  canonicalJson,
  type BackupManifest,
  type BackupPreview,
  type MediaManifestEntry,
  type RestoreConflict,
  type RestoreMode,
  type RestoreResult
} from './backup-format';
import { previewLegacyJson } from './legacy-json';
import { readTextFile, unzipFiles, zipFiles, strToU8, type ZipFunction } from './zip';

export interface BackupArtifact {
  fileName: string;
  bytes: Uint8Array;
  size: number;
  checksum: string;
  recordCounts: Record<string, number>;
  mediaFiles: number;
}

export interface BackupServiceOptions {
  zip?: ZipFunction;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function extensionForMime(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'application/pdf': 'pdf'
  };
  return map[mime] ?? 'bin';
}

function logRecord(fileName: string, size: number, hash: string, estado: BackupLog['estado'], erro: string | null = null): BackupLog {
  const now = nowIso();
  return {
    ...createBase(now),
    ficheiroNome: fileName,
    tamanhoBytes: size,
    hashSha256: hash,
    estado,
    concluidoEm: estado === 'falhou' ? null : now,
    erro
  };
}

function primaryKeyOf(tableName: string, record: unknown): string {
  if (!isRecord(record)) throw new ValidationError(`Registo inválido em ${tableName}.`);
  const key = tableName === 'meta' ? record.key : record.id;
  if (typeof key !== 'string' || !key) throw new ValidationError(`Registo sem chave em ${tableName}.`);
  return key;
}

function compareUpdatedAt(left: unknown, right: unknown): number {
  const leftTime = typeof left === 'string' ? Date.parse(left) : Number.NaN;
  const rightTime = typeof right === 'string' ? Date.parse(right) : Number.NaN;
  if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) {
    return leftTime === rightTime ? 0 : leftTime > rightTime ? 1 : -1;
  }
  const leftText = typeof left === 'string' ? left : '';
  const rightText = typeof right === 'string' ? right : '';
  return leftText === rightText ? 0 : leftText > rightText ? 1 : -1;
}

function comparableRecord(tableName: string, record: unknown): unknown {
  if (tableName !== 'anexos_media' || !isRecord(record)) return record;
  const anexo = record as unknown as AnexoMedia;
  return {
    ...anexo,
    blob: { type: anexo.blob.type, size: anexo.blob.size, hash: anexo.hashSha256 },
    thumbnail: anexo.thumbnail ? { type: anexo.thumbnail.type, size: anexo.thumbnail.size } : null
  };
}

function recordsEqual(tableName: string, left: unknown, right: unknown): boolean {
  return canonicalJson(comparableRecord(tableName, left)) === canonicalJson(comparableRecord(tableName, right));
}

function validateTableRows(tableName: string, rows: unknown[]): void {
  const schema = TABLE_SCHEMAS[tableName];
  if (!schema) throw new ValidationError(`Tabela desconhecida no backup: ${tableName}.`);
  rows.forEach((row, index) => {
    const result = schema.safeParse(row);
    if (!result.success) {
      throw new ValidationError(`Registo ${index} inválido em ${tableName}: ${result.error.issues[0]?.message ?? 'erro de validação'}.`);
    }
  });
}

export class BackupService {
  private readonly zip: ZipFunction;

  constructor(
    private readonly db: RaizDigitalDatabase,
    private readonly backups: BackupsLogRepository,
    options: BackupServiceOptions = {}
  ) {
    this.zip = options.zip ?? zipFiles;
  }

  private async addMedia(
    files: Record<string, Uint8Array>,
    entries: MediaManifestEntry[],
    anexo: AnexoMedia,
    field: 'blob' | 'thumbnail'
  ): Promise<string> {
    const blob = field === 'blob' ? anexo.blob : anexo.thumbnail;
    if (!blob) throw new ValidationError(`O anexo ${anexo.id} não tem ${field}.`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = await sha256Hex(bytes);
    const path = `${BACKUP_MEDIA_DIR}${anexo.id}-${field}.${extensionForMime(blob.type)}`;
    files[path] = bytes;
    entries.push({
      path,
      mime: blob.type || 'application/octet-stream',
      size: bytes.byteLength,
      sha256: hash,
      table: 'anexos_media',
      recordId: anexo.id,
      field
    });
    return path;
  }

  async exportToZip(): Promise<BackupArtifact> {
    const snapshot = await this.db.transaction('r', this.db.tables, async () => {
      const tables: Record<string, unknown[]> = {};
      for (const table of this.db.tables) tables[table.name] = await table.toArray();
      return tables;
    });

    for (const [tableName, rows] of Object.entries(snapshot)) validateTableRows(tableName, rows);

    const zipContents: Record<string, Uint8Array> = {};
    const mediaFiles: MediaManifestEntry[] = [];
    const tables: Record<string, unknown[]> = {};
    for (const [tableName, rows] of Object.entries(snapshot)) {
      if (tableName !== 'anexos_media') {
        tables[tableName] = rows;
        continue;
      }
      const normalised: unknown[] = [];
      for (const row of rows) {
        const anexo = row as AnexoMedia;
        const record: Record<string, unknown> = { ...anexo };
        delete record.blob;
        delete record.thumbnail;
        record.blobPath = await this.addMedia(zipContents, mediaFiles, anexo, 'blob');
        record.thumbnailPath = anexo.thumbnail ? await this.addMedia(zipContents, mediaFiles, anexo, 'thumbnail') : null;
        normalised.push(record);
      }
      tables[tableName] = normalised;
    }

    const recordCounts = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length]));
    const tableChecksums = Object.fromEntries(await Promise.all(
      Object.entries(tables).map(async ([name, rows]) => [name, await sha256Hex(canonicalJson(rows))] as const)
    ));
    const exportedAt = nowIso();
    const base: Omit<BackupManifest, 'checksum'> = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      exportedAt,
      recordCounts,
      tables,
      mediaFiles,
      tableChecksums
    };
    const checksum = await sha256Hex(canonicalJson(base));
    const manifest: BackupManifest = { ...base, checksum };
    zipContents[BACKUP_MANIFEST_FILE] = strToU8(JSON.stringify(manifest));

    const bytes = await this.zip(zipContents);
    const fileName = `raiz-digital-backup-${exportedAt.replace(/[:.]/g, '-')}.zip`;
    await this.backups.create(logRecord(fileName, bytes.byteLength, checksum, 'gerado'));
    return { fileName, bytes, size: bytes.byteLength, checksum, recordCounts, mediaFiles: mediaFiles.length };
  }

  async previewBackup(input: Uint8Array | ArrayBuffer, fileName = 'raiz-digital-backup.zip'): Promise<BackupPreview> {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const isZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!isZip) return previewLegacyJson(bytes, fileName);
    let files: Record<string, Uint8Array>;
    try {
      files = unzipFiles(bytes);
    } catch {
      throw new ValidationError('O ficheiro não é um ZIP válido.');
    }

    let manifest: BackupManifest;
    try {
      manifest = backupManifestSchema.parse(JSON.parse(readTextFile(files, BACKUP_MANIFEST_FILE))) as BackupManifest;
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      throw new ValidationError(`O ${BACKUP_MANIFEST_FILE} é inválido: ${error instanceof Error ? error.message : 'erro desconhecido'}.`);
    }
    if (manifest.schemaVersion > SCHEMA_VERSION) {
      throw new ValidationError(`O backup usa o esquema ${manifest.schemaVersion}; esta app suporta até ${SCHEMA_VERSION}.`);
    }
    const { checksum, ...base } = manifest;
    if (await sha256Hex(canonicalJson(base)) !== checksum) {
      throw new ValidationError('A assinatura global do backup falhou.');
    }

    const knownTables = new Set(TABLE_NAMES);
    for (const tableName of Object.keys(manifest.tables)) {
      if (!knownTables.has(tableName)) throw new ValidationError(`Tabela desconhecida no backup: ${tableName}.`);
    }
    for (const tableName of TABLE_NAMES) {
      let rows = manifest.tables[tableName];
      const introducedIn = TABLE_INTRODUCED_IN[tableName];
      if (!Array.isArray(rows)) {
        if (introducedIn && introducedIn > manifest.schemaVersion) {
          rows = [];
          manifest.tables[tableName] = rows;
          manifest.recordCounts[tableName] = 0;
          manifest.tableChecksums[tableName] = await sha256Hex(canonicalJson([]));
        } else {
          throw new ValidationError(`O backup não contém a tabela ${tableName}.`);
        }
      }
      if (manifest.recordCounts[tableName] !== rows.length) throw new ValidationError(`Contagem inválida para ${tableName}.`);
      if (manifest.tableChecksums[tableName] !== await sha256Hex(canonicalJson(rows))) {
        throw new ValidationError(`Checksum inválido para ${tableName}.`);
      }
    }

    const mediaEntries = new Map(manifest.mediaFiles.map(entry => [entry.path, entry]));
    const media = new Map<string, Uint8Array>();
    for (const path of Object.keys(files)) {
      if (path !== BACKUP_MANIFEST_FILE && !mediaEntries.has(path)) {
        throw new ValidationError(`O ZIP contém um ficheiro não declarado: ${path}.`);
      }
    }
    for (const entry of manifest.mediaFiles) {
      const data = files[entry.path];
      if (!data) throw new ValidationError(`Falta o ficheiro de media ${entry.path}.`);
      if (data.byteLength !== entry.size) throw new ValidationError(`Tamanho inválido para ${entry.path}.`);
      if (await sha256Hex(data) !== entry.sha256) throw new ValidationError(`Checksum inválido para ${entry.path}.`);
      media.set(entry.path, data);
    }

    const tables: Record<string, unknown[]> = {};
    const referencedMedia = new Set<string>();
    for (const [tableName, rows] of Object.entries(manifest.tables)) {
      if (tableName !== 'anexos_media') {
        tables[tableName] = rows;
        continue;
      }
      tables[tableName] = rows.map(row => {
        if (!isRecord(row) || typeof row.blobPath !== 'string') throw new ValidationError('Anexo normalizado inválido.');
        const blobEntry = mediaEntries.get(row.blobPath);
        const blobBytes = media.get(row.blobPath);
        if (!blobEntry || !blobBytes || blobEntry.field !== 'blob') throw new ValidationError(`Media em falta para ${row.blobPath}.`);
        referencedMedia.add(row.blobPath);
        let thumbnail: Blob | null = null;
        if (row.thumbnailPath !== null && row.thumbnailPath !== undefined) {
          if (typeof row.thumbnailPath !== 'string') throw new ValidationError('Caminho de thumbnail inválido.');
          const thumbnailEntry = mediaEntries.get(row.thumbnailPath);
          const thumbnailBytes = media.get(row.thumbnailPath);
          if (!thumbnailEntry || !thumbnailBytes || thumbnailEntry.field !== 'thumbnail') throw new ValidationError(`Thumbnail em falta para ${row.thumbnailPath}.`);
          referencedMedia.add(row.thumbnailPath);
          thumbnail = new Blob([bytesToArrayBuffer(thumbnailBytes)], { type: thumbnailEntry.mime });
        }
        const record: Record<string, unknown> = {
          ...row,
          blob: new Blob([bytesToArrayBuffer(blobBytes)], { type: blobEntry.mime }),
          thumbnail
        };
        delete record.blobPath;
        delete record.thumbnailPath;
        return record;
      });
    }

    for (const path of mediaEntries.keys()) {
      if (!referencedMedia.has(path)) throw new ValidationError(`O ficheiro de media ${path} não está referenciado por nenhum anexo.`);
    }
    for (const [tableName, rows] of Object.entries(tables)) validateTableRows(tableName, rows);
    return { fileName, archiveSize: bytes.byteLength, manifest, tables, media };
  }

  async restore(preview: BackupPreview, mode: RestoreMode): Promise<RestoreResult> {
    const conflicts: RestoreConflict[] = [];
    let restored = 0;
    let merged = 0;
    let skipped = 0;

    try {
      await this.db.transaction('rw', this.db.tables, async () => {
        for (const table of this.db.tables) {
          const tableName = table.name;
          const incoming = (preview.tables[tableName] ?? []) as unknown[];
          if (mode === 'replace') {
            await table.clear();
            if (incoming.length) await table.bulkPut(incoming);
            restored += incoming.length;
            continue;
          }

          for (const record of incoming) {
            const key = primaryKeyOf(tableName, record);
            const existing = await table.get(key);
            if (!existing) {
              await table.put(record);
              restored += 1;
              continue;
            }
            const incomingRecord = record as Record<string, unknown>;
            const existingRecord = existing as Record<string, unknown>;
            const comparison = compareUpdatedAt(incomingRecord.updatedAt, existingRecord.updatedAt);
            if (comparison > 0) {
              await table.put(record);
              merged += 1;
            } else if (comparison < 0) {
              skipped += 1;
            } else if (recordsEqual(tableName, existing, record)) {
              skipped += 1;
            } else {
              conflicts.push({ table: tableName, id: key, reason: 'Mesmo updatedAt com conteúdo diferente' });
              skipped += 1;
            }
          }
        }
        await this.db.backupsLog.add(
          logRecord(preview.fileName, preview.archiveSize, preview.manifest.checksum, 'restaurado',
            conflicts.length ? `${conflicts.length} conflito(s) mantidos` : null)
        );
      });
    } catch (error) {
      if (isQuotaExceeded(error)) {
        const status = await getStorageStatus();
        throw new StorageQuotaError('Não há espaço local suficiente para restaurar este backup.', status.usage, status.quota);
      }
      throw error;
    }

    return { mode, restored, merged, skipped, conflicts };
  }
}
