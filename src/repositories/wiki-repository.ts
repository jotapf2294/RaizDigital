import type { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { WikiPlanta } from '@/domain/entities';
import { ValidationError } from '@/domain/errors';
import { searchTokens as buildSearchTokens, tokenize } from '@/domain/search';
import { nowIso } from '@/domain/time';
import { BaseRepository } from './base-repository';
import { enqueueOutbox } from './outbox-writer';
import { searchIdsByPrefixes } from './token-search';

export class WikiRepository extends BaseRepository<WikiPlanta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.wikiPlantas, 'wiki_planta');
  }

  protected override prepareForWrite(entity: WikiPlanta): WikiPlanta {
    return {
      ...entity,
      searchTokens: buildSearchTokens([
        entity.nomeComum,
        entity.nomeCientifico,
        entity.familia,
        entity.categoria,
        entity.ciclo,
        entity.descricao,
        entity.epocaSementeira,
        entity.epocaPlantacao,
        entity.espacamento,
        entity.luz,
        entity.rega,
        entity.solo,
        entity.ph,
        entity.tags,
        entity.fontes
      ])
    };
  }

  async search(query: string, limit = 50): Promise<WikiPlanta[]> {
    const tokens = tokenize(query);
    if (!query.trim()) return this.listActive(limit);
    if (!tokens.length) return [];
    const ids = await searchIdsByPrefixes(this.table, tokens);
    if (!ids.length) return [];
    const records = await this.table.bulkGet(ids);
    return records
      .filter((record): record is WikiPlanta => Boolean(record && !record.deletedAt))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, limit);
  }

  async saveWithRevision(entity: WikiPlanta, autor: string | null = null, motivo: string | null = null): Promise<WikiPlanta> {
    if (entity.deletedAt) throw new ValidationError('Não é possível editar uma ficha apagada.');
    const prepared = this.prepareForWrite(entity);
    return this.db.transaction('rw', [this.table, this.db.outbox, this.db.wikiRevisoes], async () => {
      const current = await this.table.get(prepared.id);
      const eventType = current ? 'updated' : 'created';
      const now = nowIso();
      const saved: WikiPlanta = { ...prepared, updatedAt: now };
      await this.table.put(saved);
      const versao = (await this.db.wikiRevisoes.where('wikiPlantaId').equals(saved.id).count()) + 1;
      await this.db.wikiRevisoes.add({
        ...createBase(now),
        wikiPlantaId: saved.id,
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
