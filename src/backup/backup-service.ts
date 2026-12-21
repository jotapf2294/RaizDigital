import type { RaizDigitalDatabase } from '@/db/database';
import { SCHEMA_VERSION, TABLE_NAMES } from '@/db/schema';
import { getStorageStatus, isQuotaExceeded } from '@/db/storage';
import { createBase } from '@/domain/base';
import { base64ToBlob, blobToBase64 } from '@/domain/blob';
import type { AnexoMedia, BackupLog } from '@/domain/entities';
import { StorageQuotaError, ValidationError } from '@/domain/errors';
import { sha256Hex } from '@/domain/hash';
import { nowIso } from '@/domain/time';
import type { BackupsLogRepository } from '@/repositories/backups-repository';
import { BACKUP_FORMAT, BACKUP_VERSION, canonicalJson, type BackupDocument } from './backup-format';

const RESTORABLE_TABLES = TABLE_NAMES.filter(name => name !== 'backups_log');

interface EncodedBlob {
  __blob: true;
  type: string;
  base64: string;
}

interface BackupPayload {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function fileNameFor(date: string): string {
  return `raiz-digital-${date.replace(/[:.]/g, '-')}.json`;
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

function assertRow(tableName: string, row: unknown): asserts row is Record<string, unknown> & { id: string } {
  if (!isRecord(row) || typeof row.id !== 'string' || !row.id) {
    throw new ValidationError(`O backup contém um registo inválido na tabela ${tableName}.`);
  }
  if (tableName === 'anexos_media' && !(row.blob instanceof Blob)) {
    throw new ValidationError('O backup contém um anexo sem dados binários válidos.');
  }
}

export class BackupService {
  constructor(
    private readonly db: RaizDigitalDatabase,
    private readonly backups: BackupsLogRepository
  ) {}

  private async encodeRow(tableName: string, row: unknown): Promise<unknown> {
    assertRow(tableName, row);
    if (tableName !== 'anexos_media') return row;
    const anexo = row as unknown as AnexoMedia;
    const encoded: EncodedBlob = {
      __blob: true,
      type: anexo.blob.type,
      base64: await blobToBase64(anexo.blob)
    };
    return { ...anexo, blob: encoded };
  }

  private decodeRow(tableName: string, row: unknown): unknown {
    if (tableName !== 'anexos_media') {
      assertRow(tableName, row);
      return row;
    }
    if (!isRecord(row) || !isRecord(row.blob) || row.blob.__blob !== true
      || typeof row.blob.base64 !== 'string' || typeof row.blob.type !== 'string') {
      throw new ValidationError('O backup contém um anexo malformado.');
    }
    const decoded = { ...row, blob: base64ToBlob(row.blob.base64, row.blob.type) };
    assertRow(tableName, decoded);
    return decoded;
  }

  async exportToJson(): Promise<{ fileName: string; json: string; size: number; checksum: string }> {
    const tables: Record<string, unknown[]> = {};
    for (const tableName of RESTORABLE_TABLES) {
      const rows = await this.db.table(tableName).toArray();
      tables[tableName] = await Promise.all(rows.map(row => this.encodeRow(tableName, row)));
    }
    const exportedAt = nowIso();
    const payload: BackupPayload = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      exportedAt,
      tables
    };
    const checksum = await sha256Hex(canonicalJson(payload));
    const document: BackupDocument = { ...payload, checksum };
    const json = JSON.stringify(document);
    const fileName = fileNameFor(exportedAt);
    const size = new TextEncoder().encode(json).byteLength;
    await this.backups.create(logRecord(fileName, size, checksum, 'gerado'));
    return { fileName, json, size, checksum };
  }

  async importFromJson(json: string, fileName = 'raiz-digital-backup.json'): Promise<{ restored: number }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new ValidationError('O ficheiro não contém JSON válido.');
    }
    if (!isRecord(parsed)) throw new ValidationError('A estrutura do backup é inválida.');
    if (parsed.format !== BACKUP_FORMAT || parsed.version !== BACKUP_VERSION) {
      throw new ValidationError('Formato ou versão de backup não suportados.');
    }
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      throw new ValidationError(`O backup usa o esquema ${String(parsed.schemaVersion)}; esta app usa ${SCHEMA_VERSION}.`);
    }
    if (typeof parsed.exportedAt !== 'string' || !Number.isFinite(Date.parse(parsed.exportedAt))) {
      throw new ValidationError('O backup tem uma data de exportação inválida.');
    }
    if (!isRecord(parsed.tables) || typeof parsed.checksum !== 'string' || !/^[a-f0-9]{64}$/i.test(parsed.checksum)) {
      throw new ValidationError('O backup não contém uma assinatura de integridade válida.');
    }

    const payload: BackupPayload = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: parsed.exportedAt,
      tables: parsed.tables as Record<string, unknown[]>
    };
    const checksum = await sha256Hex(canonicalJson(payload));
    if (checksum !== parsed.checksum.toLowerCase()) {
      throw new ValidationError('A verificação de integridade falhou; nenhum dado foi importado.');
    }

    const incomingTables = Object.keys(parsed.tables);
    const unknownTables = incomingTables.filter(name => !RESTORABLE_TABLES.includes(name));
    if (unknownTables.length) throw new ValidationError(`O backup contém tabelas desconhecidas: ${unknownTables.join(', ')}.`);
    for (const tableName of RESTORABLE_TABLES) {
      if (!Array.isArray(parsed.tables[tableName])) {
        throw new ValidationError(`O backup não contém a tabela ${tableName}.`);
      }
    }

    const decoded: Record<string, unknown[]> = {};
    for (const tableName of RESTORABLE_TABLES) {
      const rows = parsed.tables[tableName] as unknown[];
      const decodedRows = rows.map(row => this.decodeRow(tableName, row));
      const ids = new Set(decodedRows.map(row => String((row as { id: string }).id)));
      if (ids.size !== decodedRows.length) throw new ValidationError(`O backup contém IDs repetidos em ${tableName}.`);
      decoded[tableName] = decodedRows;
    }

    const size = new TextEncoder().encode(json).byteLength;
    let restored = 0;
    try {
      await this.db.transaction('rw', this.db.tables, async () => {
        for (const tableName of RESTORABLE_TABLES) {
          const table = this.db.table(tableName);
          await table.clear();
          const rows = decoded[tableName];
          if (rows.length) await table.bulkPut(rows);
          restored += rows.length;
        }
        await this.db.backupsLog.add(logRecord(fileName, size, checksum, 'restaurado'));
      });
    } catch (error) {
      if (isQuotaExceeded(error)) {
        const status = await getStorageStatus();
        throw new StorageQuotaError(
          'Não há espaço local suficiente para restaurar este backup.',
          status.usage,
          status.quota
        );
      }
      throw error;
    }
    return { restored };
  }
}
