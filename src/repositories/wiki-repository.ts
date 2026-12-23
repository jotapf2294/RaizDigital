import type { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { WikiPlanta } from '@/domain/entities';
import { NotFoundError, ValidationError } from '@/domain/errors';
import { wikiPlantaSchema } from '@/domain/schemas';
import { searchTokens as buildSearchTokens, tokenize } from '@/domain/search';
import { nowIso } from '@/domain/time';
import { BaseRepository } from './base-repository';
import { enqueueOutbox } from './outbox-writer';
import { searchIdsByPrefixes } from './token-search';

export interface WikiFilters {
  query?: string;
  categorias?: string[];
  familias?: string[];
  ciclos?: string[];
  tags?: string[];
  luz?: string[];
  fasesLunares?: string[];
}

export interface WikiFacets {
  categorias: string[];
  familias: string[];
  ciclos: string[];
  tags: string[];
  luz: string[];
  fasesLunares: string[];
}

function valuesOf(records: WikiPlanta[], selector: (record: WikiPlanta) => string | null | undefined): string[] {
  return [...new Set(records.map(selector).filter((value): value is string => Boolean(value)))].sort((left, right) => left.localeCompare(right, 'pt-PT'));
}

export class WikiRepository extends BaseRepository<WikiPlanta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.wikiPlantas, 'wiki_planta', wikiPlantaSchema);
  }

  override async update(entity: WikiPlanta): Promise<WikiPlanta> {
    return super.update({ ...entity, editedManually: true });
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
        entity.faseLunarIdeal,
        entity.faseLunarSementeira,
        entity.faseLunarPoda,
        entity.faseLunarColheita,
        entity.adubacaoRecomendada,
        entity.germinacao,
        entity.diasAteColheita === null ? null : String(entity.diasAteColheita),
        entity.companheirismo,
        entity.pragas,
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

  async listFiltered(filters: WikiFilters, limit = 200): Promise<WikiPlanta[]> {
    const base = filters.query?.trim()
      ? await this.search(filters.query, 1000)
      : await this.listActive(1000);
    const categorias = filters.categorias ?? [];
    const familias = filters.familias ?? [];
    const ciclos = filters.ciclos ?? [];
    const tags = filters.tags ?? [];
    const luz = filters.luz ?? [];
    const fasesLunares = filters.fasesLunares ?? [];
    return base.filter(plant => {
      if (categorias.length && !categorias.includes(plant.categoria ?? '')) return false;
      if (familias.length && !familias.includes(plant.familia ?? '')) return false;
      if (ciclos.length && !ciclos.includes(plant.ciclo ?? '')) return false;
      if (luz.length && !luz.includes(plant.luz ?? '')) return false;
      if (fasesLunares.length && !fasesLunares.some(fase => [
        plant.faseLunarIdeal,
        plant.faseLunarSementeira,
        plant.faseLunarPoda,
        plant.faseLunarColheita
      ].includes(fase))) return false;
      if (tags.length && !tags.every(tag => plant.tags.includes(tag))) return false;
      return true;
    }).slice(0, limit);
  }

  async facets(): Promise<WikiFacets> {
    const records = await this.listActive(5000);
    return {
      categorias: valuesOf(records, record => record.categoria),
      familias: valuesOf(records, record => record.familia),
      ciclos: valuesOf(records, record => record.ciclo),
      tags: [...new Set(records.flatMap(record => record.tags))].sort((left, right) => left.localeCompare(right, 'pt-PT')),
      luz: valuesOf(records, record => record.luz),
      fasesLunares: [...new Set(records.flatMap(record => [
        record.faseLunarIdeal,
        record.faseLunarSementeira,
        record.faseLunarPoda,
        record.faseLunarColheita
      ].filter((value): value is string => Boolean(value))))].sort((left, right) => left.localeCompare(right, 'pt-PT'))
    };
  }

  async duplicate(id: string): Promise<WikiPlanta> {
    const original = await this.findById(id);
    if (!original) throw new NotFoundError(`Ficha ${id} não encontrada.`);
    const now = nowIso();
    const copy: WikiPlanta = {
      ...original,
      ...createBase(now),
      nomeComum: `${original.nomeComum} (cópia)`
    };
    return this.saveWithRevision(copy, 'local', `Duplicação de ${original.nomeComum}`);
  }

  private async persistWithRevision(prepared: WikiPlanta, autor: string | null, motivo: string | null): Promise<WikiPlanta> {
    const validated = this.validate(prepared);
    const current = await this.table.get(validated.id);
    const eventType = current ? 'updated' : 'created';
    const now = nowIso();
    const saved: WikiPlanta = { ...validated, editedManually: autor !== 'seed', updatedAt: now };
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
  }

  async saveWithRevision(entity: WikiPlanta, autor: string | null = null, motivo: string | null = null): Promise<WikiPlanta> {
    if (entity.deletedAt) throw new ValidationError('Não é possível editar uma ficha apagada.');
    const prepared = this.prepareForWrite(entity);
    return this.db.transaction('rw', [this.table, this.db.outbox, this.db.wikiRevisoes], () => this.persistWithRevision(prepared, autor, motivo));
  }

  async importMany(entries: WikiPlanta[], autor = 'import'): Promise<number> {
    if (!entries.length) return 0;
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
      throw new ValidationError('A importação contém IDs repetidos.');
    }
    return this.db.transaction('rw', [this.table, this.db.outbox, this.db.wikiRevisoes], async () => {
      for (const entry of entries) await this.persistWithRevision(this.prepareForWrite(entry), autor, 'Importação parcial');
      return entries.length;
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
