export const SCHEMA_VERSION = 6;
export const META_TABLE = 'meta';
export const PLANOS_ADUBACAO_TABLE = 'planos_adubacao';

export const DEXIE_SCHEMA: Record<string, string> = {
  hortas: 'id, deletedAt, updatedAt, nome, tipo',
  canteiros: 'id, hortaId, deletedAt, updatedAt, [hortaId+deletedAt], codigo',
  plantas_instancias: 'id, canteiroId, wikiPlantaId, deletedAt, updatedAt, [canteiroId+deletedAt], estado',
  rotation_mutes: 'id, canteiroId, wikiPlantaId, epoca, deletedAt, updatedAt, [canteiroId+epoca]',
  eventos_rega: 'id, hortaId, canteiroId, plantaInstanciaId, deletedAt, updatedAt, dataEvento, [hortaId+dataEvento], [canteiroId+dataEvento]',
  eventos_adubacao: 'id, hortaId, canteiroId, plantaInstanciaId, deletedAt, updatedAt, dataEvento, [hortaId+dataEvento], [canteiroId+dataEvento]',
  diarios_campo: 'id, hortaId, canteiroId, plantaInstanciaId, deletedAt, updatedAt, dataEvento, tipo, [hortaId+dataEvento]',
  wiki_plantas: 'id, deletedAt, updatedAt, nomeComum, familia, *searchTokens',
  wiki_revisoes: 'id, wikiPlantaId, versao, [wikiPlantaId+versao], deletedAt, createdAt, updatedAt',
  caderno_pastas: 'id, pastaPaiId, deletedAt, updatedAt, ordem, [pastaPaiId+ordem]',
  caderno_docs: 'id, pastaId, deletedAt, updatedAt, *searchTokens, [pastaId+updatedAt]',
  caderno_revisoes: 'id, cadernoDocId, versao, [cadernoDocId+versao], deletedAt, createdAt, updatedAt',
  anexos_media: 'id, entidadeTipo, entidadeId, [entidadeTipo+entidadeId], deletedAt, updatedAt, hashSha256',
  outbox: 'id, status, availableAt, createdAt, updatedAt, [status+availableAt], aggregateType, aggregateId, eventType',
  backups_log: 'id, createdAt, updatedAt, estado'
};

export const TABLE_NAMES = Object.freeze([...Object.keys(DEXIE_SCHEMA), META_TABLE, PLANOS_ADUBACAO_TABLE]);
