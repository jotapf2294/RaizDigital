import { createBase } from '@/domain/base';
import type { WikiPlanta } from '@/domain/entities';
import { nowIso } from '@/domain/time';
import type { Repositories } from '@/repositories';
import type { RaizDigitalDatabase } from './database';
import rawBatch1 from './data/wiki-iberia-batch1.json';
import rawBatch2 from './data/wiki-iberia-batch2.json';
import rawBatch3 from './data/wiki-iberia-batch3.json';
import rawBatch4 from './data/wiki-iberia-batch4.json';
import rawBatch5 from './data/wiki-iberia-batch5.json';
import { seedWikiId } from './seed-utils';

type IberiaCiclo = 'anual' | 'bienal' | 'perene';
type IberiaLuz = 'Sol direto' | 'Meia-sombra' | 'Sombra';
type IberiaNecessidade = 'baixa' | 'média' | 'alta';

export interface IberiaWikiRecord {
  id: string;
  nomeComum: string;
  nomeCientifico: string;
  familia: string;
  categoria: string;
  ciclo: IberiaCiclo;
  climaIberico: string;
  epocaSementeiraPlantacao: { arLivre: string; protegido: string };
  epocaColheita: string;
  faseLunarIdeal: { sementeira: string; transplante: string; poda: string; colheita: string };
  luz: IberiaLuz;
  soloPh: { textura: string; ph: string };
  regaBase: { frequencia: string; necessidade: IberiaNecessidade; dica: string };
  adubacaoRecomendada: { organica: string; mineral: string };
  espacamentoCm: { entrePlantas: number; entreLinhas: number };
  diasGerminacao: string;
  diasAteColheita: string;
  companheirismo: { boas: string[]; mas: string[] };
  pragasEDoencasComuns: Array<{ nome: string; prevencao: string }>;
  tags: string[];
  fonteReferencia: string;
  updatedAt: string;
  editedManually: boolean;
}

export interface SeedIberiaResult {
  created: number;
  updated: number;
  skipped: number;
  total: number;
}

export const IBERIA_BATCH1_MARKER = 'seed.iberia.batch1';
export const IBERIA_BATCH1_RAW_MARKER = 'seed.iberia.batch1.raw';
export const IBERIA_BATCH1_VERSION = 1;
export const IBERIA_BATCH2_MARKER = 'seed.iberia.batch2';
export const IBERIA_BATCH2_RAW_MARKER = 'seed.iberia.batch2.raw';
export const IBERIA_BATCH2_VERSION = 1;
export const IBERIA_BATCH3_MARKER = 'seed.iberia.batch3';
export const IBERIA_BATCH3_RAW_MARKER = 'seed.iberia.batch3.raw';
export const IBERIA_BATCH3_VERSION = 1;
export const IBERIA_BATCH4_MARKER = 'seed.iberia.batch4';
export const IBERIA_BATCH4_RAW_MARKER = 'seed.iberia.batch4.raw';
export const IBERIA_BATCH4_VERSION = 1;
export const IBERIA_BATCH5_MARKER = 'seed.iberia.batch5';
export const IBERIA_BATCH5_RAW_MARKER = 'seed.iberia.batch5.raw';
export const IBERIA_BATCH5_VERSION = 1;

export const IBERIA_BATCH_1 = rawBatch1 as IberiaWikiRecord[];
export const IBERIA_BATCH_2 = rawBatch2 as IberiaWikiRecord[];
export const IBERIA_BATCH_3 = rawBatch3 as IberiaWikiRecord[];
export const IBERIA_BATCH_4 = rawBatch4 as IberiaWikiRecord[];
export const IBERIA_BATCH_5 = rawBatch5 as IberiaWikiRecord[];

interface IberiaBatch {
  id: number;
  marker: string;
  rawMarker: string;
  version: number;
  records: IberiaWikiRecord[];
}

const IBERIA_BATCHES: Record<number, IberiaBatch> = {
  1: { id: 1, marker: IBERIA_BATCH1_MARKER, rawMarker: IBERIA_BATCH1_RAW_MARKER, version: IBERIA_BATCH1_VERSION, records: IBERIA_BATCH_1 },
  2: { id: 2, marker: IBERIA_BATCH2_MARKER, rawMarker: IBERIA_BATCH2_RAW_MARKER, version: IBERIA_BATCH2_VERSION, records: IBERIA_BATCH_2 },
  3: { id: 3, marker: IBERIA_BATCH3_MARKER, rawMarker: IBERIA_BATCH3_RAW_MARKER, version: IBERIA_BATCH3_VERSION, records: IBERIA_BATCH_3 },
  4: { id: 4, marker: IBERIA_BATCH4_MARKER, rawMarker: IBERIA_BATCH4_RAW_MARKER, version: IBERIA_BATCH4_VERSION, records: IBERIA_BATCH_4 },
  5: { id: 5, marker: IBERIA_BATCH5_MARKER, rawMarker: IBERIA_BATCH5_RAW_MARKER, version: IBERIA_BATCH5_VERSION, records: IBERIA_BATCH_5 }
};

const SLUG_ALIASES: Record<string, string> = {
  tomateiro: 'tomate'
};

function canonicalSlug(slug: string): string {
  return SLUG_ALIASES[slug] ?? slug;
}

function firstInteger(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : null;
}

function toWikiPlanta(record: IberiaWikiRecord, now: string): WikiPlanta {
  return {
    ...createBase(now),
    id: seedWikiId(canonicalSlug(record.id)),
    nomeComum: record.nomeComum,
    nomeCientifico: record.nomeCientifico,
    familia: record.familia,
    categoria: record.categoria,
    ciclo: record.ciclo,
    descricao: `${record.climaIberico} Colheita: ${record.epocaColheita}.`,
    epocaSementeira: record.epocaSementeiraPlantacao.protegido,
    epocaPlantacao: record.epocaSementeiraPlantacao.arLivre,
    espacamento: `${record.espacamentoCm.entrePlantas} cm entre plantas × ${record.espacamentoCm.entreLinhas} cm entre linhas`,
    luz: record.luz,
    rega: `${record.regaBase.frequencia}; necessidade ${record.regaBase.necessidade}. ${record.regaBase.dica}`,
    solo: `${record.soloPh.textura}; pH ${record.soloPh.ph}`,
    ph: record.soloPh.ph,
    faseLunarIdeal: record.faseLunarIdeal.sementeira,
    faseLunarSementeira: record.faseLunarIdeal.sementeira,
    faseLunarPoda: record.faseLunarIdeal.poda,
    faseLunarColheita: record.faseLunarIdeal.colheita,
    adubacaoRecomendada: `Orgânica: ${record.adubacaoRecomendada.organica} Mineral: ${record.adubacaoRecomendada.mineral}`,
    germinacao: record.diasGerminacao,
    diasAteColheita: firstInteger(record.diasAteColheita),
    companheirismo: `Boas: ${record.companheirismo.boas.join(', ')} · Evitar: ${record.companheirismo.mas.join(', ')}`,
    pragas: record.pragasEDoencasComuns.map(praga => `${praga.nome}: ${praga.prevencao}`),
    tags: record.tags,
    fontes: [record.fonteReferencia],
    editedManually: false
  };
}

async function seedIberianBatch(
  db: RaizDigitalDatabase,
  repos: Repositories,
  batchId: number,
  { force = false, now = nowIso() }: { force?: boolean; now?: string } = {}
): Promise<SeedIberiaResult> {
  const batch = IBERIA_BATCHES[batchId];
  if (!batch) throw new Error(`Lote ibérico desconhecido: ${batchId}`);
  const marker = await db.meta.get(batch.marker);
  if (marker && !force) return { created: 0, updated: 0, skipped: batch.records.length, total: batch.records.length };

  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const record of batch.records) {
    const plant = toWikiPlanta(record, now);
    const existing = await db.wikiPlantas.get(plant.id);
    if (existing?.deletedAt) {
      skipped += 1;
      continue;
    }
    if (existing && !force && existing.editedManually !== false) {
      skipped += 1;
      continue;
    }
    await repos.wiki.saveWithRevision(
      existing ? { ...plant, createdAt: existing.createdAt } : plant,
      'seed',
      `Pack ibérico ${batchId}: ${record.nomeComum}`
    );
    if (existing) updated += 1;
    else created += 1;
  }

  await db.meta.put({
    key: batch.marker,
    value: { version: batch.version, seededAt: now, total: batch.records.length },
    updatedAt: now
  });
  await db.meta.put({ key: batch.rawMarker, value: batch.records, updatedAt: now });
  return { created, updated, skipped, total: batch.records.length };
}

export function seedIberianBatch1(db: RaizDigitalDatabase, repos: Repositories, options: { force?: boolean; now?: string } = {}): Promise<SeedIberiaResult> {
  return seedIberianBatch(db, repos, 1, options);
}

export function seedIberianBatch2(db: RaizDigitalDatabase, repos: Repositories, options: { force?: boolean; now?: string } = {}): Promise<SeedIberiaResult> {
  return seedIberianBatch(db, repos, 2, options);
}

export function seedIberianBatch3(db: RaizDigitalDatabase, repos: Repositories, options: { force?: boolean; now?: string } = {}): Promise<SeedIberiaResult> {
  return seedIberianBatch(db, repos, 3, options);
}

export function seedIberianBatch4(db: RaizDigitalDatabase, repos: Repositories, options: { force?: boolean; now?: string } = {}): Promise<SeedIberiaResult> {
  return seedIberianBatch(db, repos, 4, options);
}

export function seedIberianBatch5(db: RaizDigitalDatabase, repos: Repositories, options: { force?: boolean; now?: string } = {}): Promise<SeedIberiaResult> {
  return seedIberianBatch(db, repos, 5, options);
}
