import type { RaizDigitalDatabase } from '@/db/database';
import type { WikiRevisao } from '@/domain/entities';
import { wikiRevisaoSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class WikiRevisoesRepository extends BaseRepository<WikiRevisao> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.wikiRevisoes, 'wiki_revisao', wikiRevisaoSchema);
  }

  async listByPlanta(wikiPlantaId: string, limit = 50): Promise<WikiRevisao[]> {
    const items = await this.db.wikiRevisoes.where('wikiPlantaId').equals(wikiPlantaId).sortBy('versao');
    return items.reverse().slice(0, limit);
  }
}
