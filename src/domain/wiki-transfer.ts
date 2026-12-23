import { createBase } from './base';
import type { WikiPlanta } from './entities';
import { wikiPlantaSchema } from './schemas';

const CSV_COLUMNS = [
  'id', 'nomeComum', 'nomeCientifico', 'familia', 'categoria', 'ciclo', 'descricao',
  'faseLunarIdeal', 'luz', 'solo', 'ph', 'rega', 'adubacaoRecomendada', 'espacamento',
  'germinacao', 'diasAteColheita', 'companheirismo', 'pragas', 'tags', 'fontes',
  'epocaSementeira', 'epocaPlantacao', 'createdAt', 'updatedAt', 'deletedAt'
] as const;

const ARRAY_FIELDS = new Set(['pragas', 'tags', 'fontes']);
const NULLABLE_FIELDS = new Set([
  'nomeCientifico', 'familia', 'categoria', 'ciclo', 'faseLunarIdeal', 'luz', 'solo', 'ph',
  'rega', 'adubacaoRecomendada', 'espacamento', 'germinacao', 'companheirismo',
  'epocaSementeira', 'epocaPlantacao', 'deletedAt'
]);

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvValue(value: unknown): string {
  if (Array.isArray(value)) return JSON.stringify(value);
  return value === null || value === undefined ? '' : String(value);
}

export function exportWikiJson(plants: WikiPlanta[]): string {
  return JSON.stringify(plants.map(({ searchTokens: _searchTokens, ...plant }) => plant), null, 2);
}

export function exportWikiCsv(plants: WikiPlanta[]): string {
  const header = CSV_COLUMNS.join(',');
  const rows = plants.map(plant => CSV_COLUMNS.map(column => csvEscape(csvValue(plant[column as keyof WikiPlanta]))).join(','));
  return [header, ...rows].join('\r\n');
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter(cells => cells.some(cell => cell.trim().length));
}

function parseArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string' || !value.trim()) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) throw new Error('Uma lista do CSV não contém um array JSON.');
    return parsed.map(String);
  }
  return trimmed.split(';').map(item => item.trim()).filter(Boolean);
}

function normaliseRecord(record: Record<string, unknown>): WikiPlanta {
  const base = createBase();
  const normalised: Record<string, unknown> = {
    ...record,
    id: typeof record.id === 'string' && record.id ? record.id : base.id,
    createdAt: typeof record.createdAt === 'string' && record.createdAt ? record.createdAt : base.createdAt,
    updatedAt: typeof record.updatedAt === 'string' && record.updatedAt ? record.updatedAt : base.updatedAt,
    deletedAt: typeof record.deletedAt === 'string' && record.deletedAt ? record.deletedAt : null,
    descricao: typeof record.descricao === 'string' ? record.descricao : '',
    tags: parseArray(record.tags),
    fontes: parseArray(record.fontes),
    pragas: parseArray(record.pragas)
  };
  delete normalised.searchTokens;
  ARRAY_FIELDS.forEach(field => { normalised[field] = parseArray(record[field]); });
  NULLABLE_FIELDS.forEach(field => {
    if (normalised[field] === '') normalised[field] = null;
  });
  if (normalised.diasAteColheita === '' || normalised.diasAteColheita === undefined) normalised.diasAteColheita = null;
  else normalised.diasAteColheita = Number(normalised.diasAteColheita);
  return wikiPlantaSchema.parse(normalised);
}

export function importWikiJson(text: string): WikiPlanta[] {
  const parsed = JSON.parse(text) as unknown;
  if (!Array.isArray(parsed)) throw new Error('O JSON de importação tem de ser uma lista de fichas.');
  return parsed.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Uma ficha do JSON é inválida.');
    return normaliseRecord(item as Record<string, unknown>);
  });
}

export function importWikiCsv(text: string): WikiPlanta[] {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!header?.length) throw new Error('O CSV está vazio.');
  return rows.map(cells => {
    const record = Object.fromEntries(header.map((column, index) => [column, cells[index] ?? '']));
    return normaliseRecord(record);
  });
}

export function uniqueWikiIds(plants: WikiPlanta[]): void {
  const ids = new Set(plants.map(plant => plant.id));
  if (ids.size !== plants.length) throw new Error('A importação contém IDs repetidos.');
}
