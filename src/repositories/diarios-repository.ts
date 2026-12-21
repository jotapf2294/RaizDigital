import type { RaizDigitalDatabase } from '@/db/database';
import type { DiarioCampo } from '@/domain/entities';
import { BaseRepository } from './base-repository';

export class DiariosRepository extends BaseRepository<DiarioCampo> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.diariosCampo, 'diario_campo');
  }

  async listByHorta(hortaId: string, limit = 50): Promise<DiarioCampo[]> {
    const records = await this.db.diariosCampo.where('hortaId').equals(hortaId).toArray();
    return records
      .filter(item => !item.deletedAt)
      .sort((left, right) => right.dataEvento.localeCompare(left.dataEvento))
      .slice(0, limit);
  }
}
