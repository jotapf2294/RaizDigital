import type { RaizDigitalDatabase } from '@/db/database';
import type { Canteiro } from '@/domain/entities';
import { canteiroSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class CanteirosRepository extends BaseRepository<Canteiro> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.canteiros, 'canteiro', canteiroSchema);
  }

  async searchByName(term: string, limit = 6): Promise<Canteiro[]> {
    const normalised = term.trim().toLocaleLowerCase('pt-PT');
    if (!normalised) return this.listActive(limit);
    return this.table
      .filter(item => !item.deletedAt && item.nome.toLocaleLowerCase('pt-PT').includes(normalised))
      .limit(limit)
      .toArray();
  }

  async listByHorta(hortaId: string): Promise<Canteiro[]> {
    const records = await this.db.canteiros.where('hortaId').equals(hortaId).toArray();
    return records.filter(item => !item.deletedAt).sort((left, right) => left.nome.localeCompare(right.nome, 'pt-PT'));
  }
}
