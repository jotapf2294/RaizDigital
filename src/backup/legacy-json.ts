import { SCHEMA_VERSION, TABLE_NAMES } from '@/db/schema';
import { base64ToBlob } from '@/domain/blob';
import { ValidationError } from '@/domain/errors';
import { sha256Hex } from '@/domain/hash';
import { TABLE_SCHEMAS } from '@/domain/schemas';
import { searchTokens } from '@/domain/search';
import { BACKUP_FORMAT, BACKUP_VERSION, canonicalJson, type BackupManifest, type BackupPreview } from './backup-format';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function decodeBlob(value: unknown): Blob {
  if (value instanceof Blob) return value;
  if (isRecord(value) && (value.__blob === true || value.__raizdigitalBackupType === 'blob') && typeof value.base64 === 'string') {
    return base64ToBlob(value.base64, text(value.type) || 'application/octet-stream');
  }
  throw new ValidationError('O backup JSON antigo contém um Blob malformado.');
}

function normaliseTables(source: Record<string, unknown[]>, schemaVersion: number): Record<string, unknown[]> {
  const tables: Record<string, unknown[]> = Object.fromEntries(TABLE_NAMES.map(name => [name, []]));
  for (const [tableName, rows] of Object.entries(source)) {
    if (!TABLE_NAMES.includes(tableName)) throw new ValidationError(`Tabela desconhecida no backup antigo: ${tableName}.`);
    if (!Array.isArray(rows)) throw new ValidationError(`A tabela ${tableName} do backup antigo é inválida.`);
    tables[tableName] = rows;
  }

  tables.anexos_media = tables.anexos_media.map(raw => {
    if (!isRecord(raw)) throw new ValidationError('Anexo inválido no backup antigo.');
    return {
      ...raw,
      blob: decodeBlob(raw.blob),
      thumbnail: raw.thumbnail ? decodeBlob(raw.thumbnail) : null
    };
  });

  if (schemaVersion < 3) {
    tables.wiki_plantas = tables.wiki_plantas.map(raw => {
      const record: Record<string, unknown> = {
        ...(isRecord(raw) ? raw : {}),
        faseLunarIdeal: isRecord(raw) ? raw.faseLunarIdeal ?? null : null,
        adubacaoRecomendada: isRecord(raw) ? raw.adubacaoRecomendada ?? null : null,
        germinacao: isRecord(raw) ? raw.germinacao ?? null : null,
        diasAteColheita: isRecord(raw) ? raw.diasAteColheita ?? null : null,
        companheirismo: isRecord(raw) ? raw.companheirismo ?? null : null,
        pragas: isRecord(raw) ? list(raw.pragas) : [],
        tags: isRecord(raw) ? list(raw.tags) : [],
        fontes: isRecord(raw) ? list(raw.fontes) : []
      };
      record.searchTokens = searchTokens([
        text(record.nomeComum), text(record.nomeCientifico), text(record.familia), text(record.categoria),
        text(record.ciclo), text(record.descricao), text(record.epocaSementeira), text(record.epocaPlantacao),
        text(record.espacamento), text(record.luz), text(record.rega), text(record.solo), text(record.ph),
        text(record.faseLunarIdeal), text(record.adubacaoRecomendada), text(record.germinacao),
        record.diasAteColheita === null ? null : String(record.diasAteColheita), text(record.companheirismo),
        list(record.pragas), list(record.tags), list(record.fontes)
      ]);
      return record;
    });
    tables.caderno_docs = tables.caderno_docs.map(raw => {
      const record: Record<string, unknown> = {
        ...(isRecord(raw) ? raw : {}),
        favorito: isRecord(raw) ? raw.favorito ?? false : false,
        fixado: isRecord(raw) ? raw.fixado ?? false : false,
        tags: isRecord(raw) ? list(raw.tags) : []
      };
      record.searchTokens = searchTokens([text(record.titulo), text(record.conteudoMd), list(record.tags)]);
      return record;
    });
  }

  tables.wiki_plantas = tables.wiki_plantas.map(raw => {
    const record: Record<string, unknown> = isRecord(raw) ? { ...raw } : {};
    record.faseLunarSementeira ??= record.faseLunarIdeal ?? null;
    record.faseLunarPoda ??= 'Lua minguante';
    record.faseLunarColheita ??= 'Lua cheia';
    record.editedManually ??= true;
    record.searchTokens = searchTokens([
      text(record.nomeComum), text(record.nomeCientifico), text(record.familia), text(record.categoria),
      text(record.ciclo), text(record.descricao), text(record.epocaSementeira), text(record.epocaPlantacao),
      text(record.espacamento), text(record.luz), text(record.rega), text(record.solo), text(record.ph),
      text(record.faseLunarIdeal), text(record.faseLunarSementeira), text(record.faseLunarPoda),
      text(record.faseLunarColheita), text(record.adubacaoRecomendada), text(record.germinacao),
      record.diasAteColheita === null ? null : String(record.diasAteColheita), text(record.companheirismo),
      list(record.pragas), list(record.tags), list(record.fontes)
    ]);
    return record;
  });

  for (const tableName of TABLE_NAMES) {
    const schema = TABLE_SCHEMAS[tableName];
    tables[tableName].forEach((row, index) => {
      const result = schema.safeParse(row);
      if (!result.success) throw new ValidationError(`Registo ${index} inválido em ${tableName} no backup antigo: ${result.error.issues[0]?.message ?? 'erro'}.`);
    });
  }
  return tables;
}

export async function previewLegacyJson(bytes: Uint8Array, fileName: string): Promise<BackupPreview> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes).replace(/^\uFEFF/, ''));
  } catch {
    throw new ValidationError('O ficheiro não é um ZIP nem um JSON válido.');
  }
  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT || parsed.version !== 1) {
    throw new ValidationError('Formato de backup JSON antigo não reconhecido.');
  }
  if (!Number.isInteger(parsed.schemaVersion) || Number(parsed.schemaVersion) < 1 || Number(parsed.schemaVersion) > SCHEMA_VERSION) {
    throw new ValidationError(`Versão de esquema antiga não suportada: ${String(parsed.schemaVersion)}.`);
  }
  if (typeof parsed.exportedAt !== 'string' || !Number.isFinite(Date.parse(parsed.exportedAt))) {
    throw new ValidationError('O backup antigo tem uma data inválida.');
  }
  if (!isRecord(parsed.tables) || typeof parsed.checksum !== 'string' || !/^[a-f0-9]{64}$/i.test(parsed.checksum)) {
    throw new ValidationError('O backup antigo não tem uma assinatura válida.');
  }

  const payload = {
    format: BACKUP_FORMAT,
    version: 1,
    schemaVersion: parsed.schemaVersion,
    exportedAt: parsed.exportedAt,
    tables: parsed.tables
  };
  if (await sha256Hex(canonicalJson(payload)) !== parsed.checksum.toLowerCase()) {
    throw new ValidationError('A assinatura do backup JSON antigo não confere.');
  }

  const tables = normaliseTables(parsed.tables as Record<string, unknown[]>, Number(parsed.schemaVersion));
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: Number(parsed.schemaVersion),
    exportedAt: parsed.exportedAt,
    recordCounts: Object.fromEntries(TABLE_NAMES.map(name => [name, tables[name].length])),
    tables,
    mediaFiles: [],
    tableChecksums: Object.fromEntries(await Promise.all(TABLE_NAMES.map(async name => [name, await sha256Hex(canonicalJson(tables[name]))] as const))),
    checksum: parsed.checksum.toLowerCase()
  };
  return { fileName, archiveSize: bytes.byteLength, legacy: true, manifest, tables, media: new Map() };
}
