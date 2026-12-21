import type { RaizDigitalDatabase } from '@/db/database';
import type { CadernoRevisao } from '@/domain/entities';
import { BaseRepository } from './base-repository';

export class CadernoRevisoesRepository extends BaseRepository<CadernoRevisao> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.cadernoRevisoes, 'caderno_revisao');
  }

  async listByDoc(cadernoDocId: string, limit = 50): Promise<CadernoRevisao[]> {
    const items = await this.db.cadernoRevisoes.where('cadernoDocId').equals(cadernoDocId).sortBy('versao');
    return items.reverse().slice(0, limit);
  }
}
