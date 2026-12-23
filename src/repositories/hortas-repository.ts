import type { RaizDigitalDatabase } from '@/db/database';
import type { Horta } from '@/domain/entities';
import { hortaSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export interface HortaComContagens extends Horta {
  canteiros: number;
  plantas: number;
}

export class HortasRepository extends BaseRepository<Horta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.hortas, 'horta', hortaSchema);
  }

  async searchByName(term: string, limit = 8): Promise<Horta[]> {
    const normalised = term.trim().toLocaleLowerCase('pt-PT');
    if (!normalised) return this.listActive(limit);
    return this.table
      .filter(horta => !horta.deletedAt && horta.nome.toLocaleLowerCase('pt-PT').includes(normalised))
      .limit(limit)
      .toArray();
  }

  async listWithCounts(limit = 100): Promise<HortaComContagens[]> {
    const hortas = await this.listActive(limit);
    return Promise.all(hortas.map(async horta => {
      const canteiros = await this.db.canteiros.where('hortaId').equals(horta.id).filter(item => !item.deletedAt).toArray();
      const canteiroIds = new Set(canteiros.map(item => item.id));
      const plantas = canteiroIds.size
        ? await this.db.plantasInstancias.filter(item => Boolean(canteiroIds.has(item.canteiroId)) && !item.deletedAt && item.estado === 'ativa').count()
        : 0;
      return { ...horta, canteiros: canteiros.length, plantas };
    }));
  }
}
