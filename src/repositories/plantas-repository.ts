import type { RaizDigitalDatabase } from '@/db/database';
import type { PlantaInstancia } from '@/domain/entities';
import { plantaInstanciaSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class PlantasRepository extends BaseRepository<PlantaInstancia> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.plantasInstancias, 'planta_instancia', plantaInstanciaSchema);
  }

  async listByCanteiro(canteiroId: string): Promise<PlantaInstancia[]> {
    const records = await this.db.plantasInstancias.where('canteiroId').equals(canteiroId).toArray();
    return records.filter(item => !item.deletedAt).sort((left, right) => left.nomeComum.localeCompare(right.nomeComum, 'pt-PT'));
  }
}
