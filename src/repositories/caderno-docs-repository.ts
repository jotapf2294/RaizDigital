import type { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { CadernoDoc } from '@/domain/entities';
import { ValidationError } from '@/domain/errors';
import { cadernoDocSchema } from '@/domain/schemas';
import { searchTokens as buildSearchTokens, tokenize } from '@/domain/search';
import { nowIso } from '@/domain/time';
import { BaseRepository } from './base-repository';
import { enqueueOutbox } from './outbox-writer';
import { searchIdsByPrefixes } from './token-search';

function sortDocs(left: CadernoDoc, right: CadernoDoc): number {
  return Number(right.fixado) - Number(left.fixado)
    || Number(right.favorito) - Number(left.favorito)
    || right.updatedAt.localeCompare(left.updatedAt);
}

export class CadernoDocsRepository extends BaseRepository<CadernoDoc> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.cadernoDocs, 'caderno_doc', cadernoDocSchema);
  }

  protected override prepareForWrite(entity: CadernoDoc): CadernoDoc {
    return {
      ...entity,
      searchTokens: buildSearchTokens([entity.titulo, entity.conteudoMd, entity.tags])
    };
  }

  async search(query: string, limit = 50): Promise<CadernoDoc[]> {
    const tokens = tokenize(query);
    if (!query.trim()) return this.listActive(limit);
    if (!tokens.length) return [];
    const ids = await searchIdsByPrefixes(this.table, tokens);
    if (!ids.length) return [];
    const records = await this.table.bulkGet(ids);
    return records
      .filter((record): record is CadernoDoc => Boolean(record && !record.deletedAt))
      .sort(sortDocs)
      .slice(0, limit);
  }

  async listByPasta(pastaId: string | null): Promise<CadernoDoc[]> {
    const records = pastaId
      ? await this.db.cadernoDocs.where('pastaId').equals(pastaId).toArray()
      : await this.db.cadernoDocs.toArray();
    return records
      .filter(item => !item.deletedAt && (pastaId !== null || item.pastaId === null))
      .sort(sortDocs);
  }

  async listFavorites(limit = 50): Promise<CadernoDoc[]> {
    const records = await this.table.filter(item => !item.deletedAt && item.favorito).toArray();
    return records.sort(sortDocs).slice(0, limit);
  }

  async toggleFavorito(id: string): Promise<CadernoDoc> {
    const doc = await this.findById(id);
    if (!doc) throw new ValidationError(`Documento ${id} não encontrado.`);
    return this.update({ ...doc, favorito: !doc.favorito });
  }

  async toggleFixado(id: string): Promise<CadernoDoc> {
    const doc = await this.findById(id);
    if (!doc) throw new ValidationError(`Documento ${id} não encontrado.`);
    return this.update({ ...doc, fixado: !doc.fixado });
  }

  async saveWithRevision(entity: CadernoDoc, autor: string | null = null, motivo: string | null = null): Promise<CadernoDoc> {
    if (entity.deletedAt) throw new ValidationError('Não é possível editar um documento apagado.');
    const prepared = this.validate(this.prepareForWrite(entity));
    return this.db.transaction('rw', [this.table, this.db.outbox, this.db.cadernoRevisoes], async () => {
      const current = await this.table.get(prepared.id);
      const eventType = current ? 'updated' : 'created';
      const now = nowIso();
      const saved: CadernoDoc = { ...prepared, updatedAt: now };
      await this.table.put(saved);
      const versao = (await this.db.cadernoRevisoes.where('cadernoDocId').equals(saved.id).count()) + 1;
      await this.db.cadernoRevisoes.add({
        ...createBase(now),
        cadernoDocId: saved.id,
        versao,
        snapshotJson: JSON.stringify(saved),
        autor,
        motivo
      });
      await enqueueOutbox(this.db.outbox, {
        aggregateType: this.aggregateType,
        aggregateId: saved.id,
        eventType,
        payload: saved,
        now
      });
      return saved;
    });
  }

  async reindexAll(): Promise<number> {
    const records = await this.table.toArray();
    await this.db.transaction('rw', this.table, async () => {
      for (const record of records) await this.table.put(this.prepareForWrite(record));
    });
    return records.length;
  }
}
