import { z } from 'zod';
import {
  BACKUP_ESTADOS,
  DIARIO_TIPOS,
  EPOCA_TIPOS,
  HORTA_TIPOS,
  METODOS_REGA,
  OUTBOX_EVENT_TYPES,
  OUTBOX_STATUSES,
  PLANTA_ESTADOS,
  PLANO_ADUBACAO_TIPOS
} from './codes';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isoDateTimeSchema = z.string().refine(
  value => value.includes('T') && Number.isFinite(Date.parse(value)),
  { message: 'Timestamp ISO-8601 inválido.' }
);

export const uuidSchema = z.string().regex(UUID_PATTERN, 'UUID inválido.');
export const nullableStringSchema = z.string().nullable();
export const nonNegativeNumberSchema = z.number().nonnegative();

const baseEntitySchema = z.object({
  id: uuidSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  deletedAt: isoDateTimeSchema.nullable()
});

export const hortaSchema = baseEntitySchema.extend({
  nome: z.string().trim().min(1),
  descricao: nullableStringSchema,
  localizacao: nullableStringSchema,
  areaM2: nonNegativeNumberSchema.nullable(),
  tipo: z.enum(HORTA_TIPOS)
});

export const canteiroSchema = baseEntitySchema.extend({
  hortaId: uuidSchema,
  nome: z.string().trim().min(1),
  codigo: nullableStringSchema,
  comprimentoM: nonNegativeNumberSchema.nullable(),
  larguraM: nonNegativeNumberSchema.nullable(),
  areaM2: nonNegativeNumberSchema.nullable(),
  orientacao: nullableStringSchema,
  tipoSolo: nullableStringSchema,
  notas: nullableStringSchema
});

export const plantaInstanciaSchema = baseEntitySchema.extend({
  canteiroId: uuidSchema,
  wikiPlantaId: uuidSchema.nullable(),
  nomeComum: z.string().trim().min(1),
  nomeCientifico: nullableStringSchema,
  variedade: nullableStringSchema,
  dataSementeira: nullableStringSchema,
  dataPlantacao: nullableStringSchema,
  dataPrevistaColheita: nullableStringSchema,
  estado: z.enum(PLANTA_ESTADOS),
  quantidade: z.number().int().positive(),
  notas: nullableStringSchema
});

export const eventoRegaSchema = baseEntitySchema.extend({
  hortaId: uuidSchema,
  canteiroId: uuidSchema.nullable(),
  plantaInstanciaId: uuidSchema.nullable(),
  dataEvento: isoDateTimeSchema,
  litros: nonNegativeNumberSchema,
  metodo: z.enum(METODOS_REGA),
  duracaoMin: nonNegativeNumberSchema.nullable(),
  notas: nullableStringSchema
});

export const eventoAdubacaoSchema = baseEntitySchema.extend({
  hortaId: uuidSchema,
  canteiroId: uuidSchema.nullable(),
  plantaInstanciaId: uuidSchema.nullable(),
  dataEvento: isoDateTimeSchema,
  produto: z.string().trim().min(1),
  quantidade: nonNegativeNumberSchema,
  unidade: z.string().trim().min(1),
  metodo: nullableStringSchema,
  notas: nullableStringSchema,
  planoId: uuidSchema.nullable().optional()
});

export const planoAdubacaoSchema = baseEntitySchema.extend({
  hortaId: uuidSchema,
  canteiroId: uuidSchema.nullable(),
  plantaInstanciaId: uuidSchema.nullable(),
  tipo: z.enum(PLANO_ADUBACAO_TIPOS),
  produto: z.string().trim().min(1),
  dose: z.number().positive(),
  unidade: z.string().trim().min(1),
  intervalDays: z.number().int().positive(),
  nextDueAt: isoDateTimeSchema,
  lastAppliedAt: isoDateTimeSchema.nullable(),
  ativo: z.boolean(),
  notas: nullableStringSchema
});

export const diarioCampoSchema = baseEntitySchema.extend({
  hortaId: uuidSchema,
  canteiroId: uuidSchema.nullable(),
  plantaInstanciaId: uuidSchema.nullable(),
  dataEvento: isoDateTimeSchema,
  tipo: z.enum(DIARIO_TIPOS),
  titulo: z.string().trim().min(1),
  conteudo: z.string(),
  climaJson: nullableStringSchema
});

export const wikiPlantaSchema = baseEntitySchema.extend({
  nomeComum: z.string().trim().min(1),
  nomeCientifico: nullableStringSchema,
  familia: nullableStringSchema,
  categoria: nullableStringSchema,
  ciclo: nullableStringSchema,
  descricao: z.string(),
  epocaSementeira: nullableStringSchema,
  epocaPlantacao: nullableStringSchema,
  espacamento: nullableStringSchema,
  luz: nullableStringSchema,
  rega: nullableStringSchema,
  solo: nullableStringSchema,
  ph: nullableStringSchema,
  faseLunarIdeal: nullableStringSchema,
  faseLunarSementeira: nullableStringSchema.optional(),
  faseLunarPoda: nullableStringSchema.optional(),
  faseLunarColheita: nullableStringSchema.optional(),
  editedManually: z.boolean().optional(),
  adubacaoRecomendada: nullableStringSchema,
  germinacao: nullableStringSchema,
  diasAteColheita: z.number().int().nonnegative().nullable(),
  companheirismo: nullableStringSchema,
  pragas: z.array(z.string()),
  tags: z.array(z.string()),
  fontes: z.array(z.string()),
  searchTokens: z.array(z.string()).optional()
});

export const wikiRevisaoSchema = baseEntitySchema.extend({
  wikiPlantaId: uuidSchema,
  versao: z.number().int().positive(),
  snapshotJson: z.string(),
  autor: nullableStringSchema,
  motivo: nullableStringSchema
});

export const cadernoPastaSchema = baseEntitySchema.extend({
  nome: z.string().trim().min(1),
  pastaPaiId: uuidSchema.nullable(),
  ordem: z.number(),
  icone: z.string().trim().max(16).nullable().optional()
});

export const cadernoDocSchema = baseEntitySchema.extend({
  pastaId: uuidSchema.nullable(),
  titulo: z.string().trim().min(1),
  conteudoMd: z.string(),
  tags: z.array(z.string()),
  favorito: z.boolean(),
  fixado: z.boolean(),
  searchTokens: z.array(z.string()).optional()
});

export const cadernoRevisaoSchema = baseEntitySchema.extend({
  cadernoDocId: uuidSchema,
  versao: z.number().int().positive(),
  snapshotJson: z.string(),
  autor: nullableStringSchema,
  motivo: nullableStringSchema
});

export const anexoMediaSchema = baseEntitySchema.extend({
  entidadeTipo: z.string().trim().min(1),
  entidadeId: uuidSchema,
  tipoMime: z.string().trim().min(1),
  nomeOriginal: z.string().trim().min(1),
  tamanhoBytes: z.number().int().nonnegative(),
  hashSha256: z.string().length(64),
  largura: z.number().int().positive().nullable(),
  altura: z.number().int().positive().nullable(),
  blob: z.instanceof(Blob),
  thumbnail: z.instanceof(Blob).nullable()
});

export const outboxItemSchema = baseEntitySchema.extend({
  aggregateType: z.string().trim().min(1),
  aggregateId: uuidSchema,
  eventType: z.enum(OUTBOX_EVENT_TYPES),
  payloadJson: z.string().min(2),
  status: z.enum(OUTBOX_STATUSES),
  attempts: z.number().int().nonnegative(),
  availableAt: isoDateTimeSchema,
  processedAt: isoDateTimeSchema.nullable(),
  lastError: nullableStringSchema
});

export const backupLogSchema = baseEntitySchema.extend({
  ficheiroNome: z.string().trim().min(1),
  tamanhoBytes: z.number().int().nonnegative(),
  hashSha256: z.string().length(64),
  estado: z.enum(BACKUP_ESTADOS),
  concluidoEm: isoDateTimeSchema.nullable(),
  erro: nullableStringSchema
});

export const rotationMuteSchema = baseEntitySchema.extend({
  canteiroId: uuidSchema.nullable(),
  wikiPlantaId: uuidSchema.nullable(),
  epoca: z.enum(EPOCA_TIPOS).nullable(),
  motivo: nullableStringSchema,
  ate: isoDateTimeSchema.nullable()
});

export const appMetaSchema = z.object({
  key: z.string().trim().min(1),
  value: z.unknown(),
  updatedAt: isoDateTimeSchema
});

export const TABLE_SCHEMAS: Record<string, z.ZodType> = {
  hortas: hortaSchema,
  canteiros: canteiroSchema,
  plantas_instancias: plantaInstanciaSchema,
  eventos_rega: eventoRegaSchema,
  eventos_adubacao: eventoAdubacaoSchema,
  planos_adubacao: planoAdubacaoSchema,
  diarios_campo: diarioCampoSchema,
  wiki_plantas: wikiPlantaSchema,
  wiki_revisoes: wikiRevisaoSchema,
  caderno_pastas: cadernoPastaSchema,
  caderno_docs: cadernoDocSchema,
  caderno_revisoes: cadernoRevisaoSchema,
  anexos_media: anexoMediaSchema,
  outbox: outboxItemSchema,
  backups_log: backupLogSchema,
  rotation_mutes: rotationMuteSchema,
  meta: appMetaSchema
};
