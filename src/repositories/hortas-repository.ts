import type { RaizDigitalDatabase } from '@/db/database';
import type { Horta } from '@/domain/entities';
import { BaseRepository } from './base-repository';

export interface HortaComContagens extends Horta {
  canteiros: number;
  plantas: number;
}

export class HortasRepository extends BaseRepository<Horta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.hortas, 'horta');
  }

  async listWithCounts(limit = 100): Promise<HortaComContagens[]> {
    const hortas = await this.listActive(limit);
    return Promise.all(hortas.map(async horta => {
      const canteiros = await this.db.canteiros.where('hortaId').equals(horta.id).filter(item => !item.deletedAt).toArray();
      const canteiroIds = new Set(canteiros.map(item => item.id));
      const plantas = canteiroIds.size
        ? await this.db.plantasInstancias.filter(item => Boolean(canteiroIds.has(item.canteiroId)) && !item.deletedAt).count()
        : 0;
      return { ...horta, canteiros: canteiros.length, plantas };
    }));
  }
}
