import type { RaizDigitalDatabase } from '@/db/database';
import type { CadernoPasta } from '@/domain/entities';
import { cadernoPastaSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export interface PastaComContagem extends CadernoPasta {
  documentos: number;
}

export class CadernoPastasRepository extends BaseRepository<CadernoPasta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.cadernoPastas, 'caderno_pasta', cadernoPastaSchema);
  }

  async listOrdered(): Promise<CadernoPasta[]> {
    const records = await this.db.cadernoPastas.toArray();
    return records
      .filter(item => !item.deletedAt)
      .sort((left, right) => left.ordem - right.ordem || left.nome.localeCompare(right.nome, 'pt-PT'));
  }

  async listOrderedWithCounts(): Promise<PastaComContagem[]> {
    const pastas = await this.listOrdered();
    return Promise.all(
      pastas.map(async pasta => {
        const documentos = await this.db.cadernoDocs
          .where('pastaId')
          .equals(pasta.id)
          .filter(item => !item.deletedAt)
          .count();
        return { ...pasta, documentos };
      })
    );
  }

  async countDocsByPasta(pastaId: string | null): Promise<number> {
    if (pastaId === null) {
      return this.db.cadernoDocs
        .filter(item => !item.deletedAt && (item.pastaId === null || item.pastaId === undefined))
        .count();
    }
    return this.db.cadernoDocs
      .where('pastaId')
      .equals(pastaId)
      .filter(item => !item.deletedAt)
      .count();
  }
}
