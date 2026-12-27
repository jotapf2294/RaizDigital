import type { RaizDigitalDatabase } from '@/db/database';
import type { EventoAdubacao, EventoRega } from '@/domain/entities';
import { eventoAdubacaoSchema, eventoRegaSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class EventosRegaRepository extends BaseRepository<EventoRega> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.eventosRega, 'evento_rega', eventoRegaSchema);
  }

  async listRecentByHorta(hortaId: string, limit = 25): Promise<EventoRega[]> {
    const records = await this.db.eventosRega.where('hortaId').equals(hortaId).toArray();
    return records
      .filter(item => !item.deletedAt)
      .sort((left, right) => right.dataEvento.localeCompare(left.dataEvento))
      .slice(0, limit);
  }
}

export class EventosAdubacaoRepository extends BaseRepository<EventoAdubacao> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.eventosAdubacao, 'evento_adubacao', eventoAdubacaoSchema);
  }

  async listRecentByHorta(hortaId: string, limit = 25): Promise<EventoAdubacao[]> {
    const records = await this.db.eventosAdubacao.where('hortaId').equals(hortaId).toArray();
    return records
      .filter(item => !item.deletedAt)
      .sort((left, right) => right.dataEvento.localeCompare(left.dataEvento))
      .slice(0, limit);
  }

  async listByPlano(planoId: string, limit = 50): Promise<EventoAdubacao[]> {
    const records = await this.table.filter(item => !item.deletedAt && item.planoId === planoId).toArray();
    return records.sort((left, right) => right.dataEvento.localeCompare(left.dataEvento)).slice(0, limit);
  }
}
