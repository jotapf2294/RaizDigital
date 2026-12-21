import type { RaizDigitalDatabase } from '@/db/database';
import type { Canteiro } from '@/domain/entities';
import { BaseRepository } from './base-repository';

export class CanteirosRepository extends BaseRepository<Canteiro> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.canteiros, 'canteiro');
  }

  async listByHorta(hortaId: string): Promise<Canteiro[]> {
    const records = await this.db.canteiros.where('hortaId').equals(hortaId).toArray();
    return records.filter(item => !item.deletedAt).sort((left, right) => left.nome.localeCompare(right.nome, 'pt-PT'));
  }
}
