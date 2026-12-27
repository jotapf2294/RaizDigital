import type { RaizDigitalDatabase } from '@/db/database';
import type { RotationMute } from '@/domain/entities';
import { createBase } from '@/domain/base';
import { rotationMuteSchema } from '@/domain/schemas';
import { BaseRepository } from './base-repository';

export class RotationMutesRepository extends BaseRepository<RotationMute> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.rotationMutes, 'rotation_mute', rotationMuteSchema, { emitOutbox: false });
  }

  async listByCanteiro(canteiroId: string | null): Promise<RotationMute[]> {
    const todos = await this.table.filter(item => !item.deletedAt).toArray();
    if (canteiroId) {
      return todos.filter(item => item.canteiroId === canteiroId);
    }
    return todos.filter(item => item.canteiroId === null);
  }

  async listActive(): Promise<RotationMute[]> {
    return this.table.filter(item => !item.deletedAt).toArray();
  }

  async toggle(canteiroId: string | null, epoca: string | null, motivo: string | null, agora: string): Promise<RotationMute | null> {
    const existente = (await this.listActive()).filter(item => item.canteiroId === canteiroId && item.epoca === epoca);

    if (existente.length) {
      const mute = existente[0];
      const restaurado = this.validate({ ...mute, deletedAt: null, updatedAt: agora, motivo, ate: null });
      return this.update(restaurado);
    }

    const novo: RotationMute = this.validate({
      ...createBase(),
      canteiroId,
      wikiPlantaId: null,
      epoca,
      motivo,
      ate: null,
      createdAt: agora,
      updatedAt: agora,
      deletedAt: null
    });
    return this.create(novo);
  }

  async silenceUntil(canteiroId: string | null, epoca: string | null, ate: string, motivo: string | null, agora: string): Promise<RotationMute> {
    const existente = (await this.listActive()).filter(item => item.canteiroId === canteiroId && item.epoca === epoca);

    if (existente.length) {
      const mute = existente[0];
      const atualizado = this.validate({ ...mute, ate, motivo, updatedAt: agora, deletedAt: null });
      return this.update(atualizado);
    }

    const novo: RotationMute = this.validate({
      ...createBase(),
      canteiroId,
      wikiPlantaId: null,
      epoca,
      motivo,
      ate,
      createdAt: agora,
      updatedAt: agora,
      deletedAt: null
    });
    return this.create(novo);
  }

  async unsilence(canteiroId: string | null, epoca: string | null, agora: string): Promise<void> {
    const existente = (await this.listActive()).filter(item => item.canteiroId === canteiroId && item.epoca === epoca);
    for (const mute of existente) {
      await this.softDelete(mute.id, agora);
    }
  }
}
