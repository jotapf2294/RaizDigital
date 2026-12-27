export const HORTA_TIPOS = ['horta', 'estufa', 'varanda', 'interior', 'outro'] as const;
export type HortaTipo = (typeof HORTA_TIPOS)[number];

export const PLANTA_ESTADOS = ['ativa', 'colhida', 'removida'] as const;
export type PlantaEstado = (typeof PLANTA_ESTADOS)[number];

export const METODOS_REGA = ['regador', 'gota_a_gota', 'aspersao', 'mangueira', 'outro'] as const;
export type MetodoRega = (typeof METODOS_REGA)[number];

export const DIARIO_TIPOS = ['observacao', 'tratamento', 'colheita', 'poda', 'transplante', 'outro'] as const;
export type DiarioTipo = (typeof DIARIO_TIPOS)[number];

export const PLANO_ADUBACAO_TIPOS = ['organica', 'composto', 'humus', 'cha', 'npk', 'foliar'] as const;
export type PlanoAdubacaoTipo = (typeof PLANO_ADUBACAO_TIPOS)[number];

export const OUTBOX_EVENT_TYPES = ['created', 'updated', 'deleted', 'restored'] as const;
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_STATUSES = ['pending', 'processing', 'done', 'failed'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export const BACKUP_ESTADOS = ['gerado', 'restaurado', 'falhou'] as const;
export type BackupEstado = (typeof BACKUP_ESTADOS)[number];

export const EPOCA_TIPOS = ['primavera', 'verao', 'outono', 'inverno'] as const;
export type EPOCA_TIPO = (typeof EPOCA_TIPOS)[number];

export const EPOCA_LABELS: Record<EPOCA_TIPO, string> = {
  primavera: 'Primavera',
  verao: 'Verão',
  outono: 'Outono',
  inverno: 'Inverno'
};

export const HORTA_TIPO_LABELS: Record<HortaTipo, string> = {
  horta: 'Horta',
  estufa: 'Estufa',
  varanda: 'Varanda',
  interior: 'Interior',
  outro: 'Outro'
};

export const METODO_REGA_LABELS: Record<MetodoRega, string> = {
  regador: 'Regador',
  gota_a_gota: 'Gota a gota',
  aspersao: 'Aspersão',
  mangueira: 'Mangueira',
  outro: 'Outro'
};

export const PLANO_ADUBACAO_TIPO_LABELS: Record<PlanoAdubacaoTipo, string> = {
  organica: 'Orgânica',
  composto: 'Composto',
  humus: 'Húmus',
  cha: 'Chá de composto',
  npk: 'NPK',
  foliar: 'Foliar'
};

export const DIARIO_TIPO_LABELS: Record<DiarioTipo, string> = {
  observacao: 'Observação',
  tratamento: 'Tratamento',
  colheita: 'Colheita',
  poda: 'Poda',
  transplante: 'Transplante',
  outro: 'Outro'
};
