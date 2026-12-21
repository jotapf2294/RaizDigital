import type { RaizDigitalDatabase } from '@/db/database';
import type { CadernoPasta } from '@/domain/entities';
import { BaseRepository } from './base-repository';

export class CadernoPastasRepository extends BaseRepository<CadernoPasta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.cadernoPastas, 'caderno_pasta');
  }

  async listOrdered(): Promise<CadernoPasta[]> {
    const records = await this.db.cadernoPastas.toArray();
    return records
      .filter(item => !item.deletedAt)
      .sort((left, right) => left.ordem - right.ordem || left.nome.localeCompare(right.nome, 'pt-PT'));
  }
}
