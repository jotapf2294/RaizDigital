import type { RaizDigitalDatabase } from '@/db/database';
import type { AnexoMedia } from '@/domain/entities';
import { anexoMediaSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class AnexosMediaRepository extends BaseRepository<AnexoMedia> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.anexosMedia, 'anexo_media', anexoMediaSchema);
  }

  async listByEntity(entidadeTipo: string, entidadeId: string): Promise<AnexoMedia[]> {
    const records = await this.db.anexosMedia
      .where('[entidadeTipo+entidadeId]')
      .equals([entidadeTipo, entidadeId])
      .toArray();
    return records.filter(item => !item.deletedAt);
  }
}
