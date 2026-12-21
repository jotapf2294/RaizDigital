import type { RaizDigitalDatabase } from '@/db/database';
import type { OutboxItem } from '@/domain/entities';
import { NotFoundError } from '@/domain/errors';
import { nowIso } from '@/domain/time';

export class OutboxRepository {
  constructor(private readonly db: RaizDigitalDatabase) {}

  async listPending(limit = 50, availableUntil = nowIso()): Promise<OutboxItem[]> {
    const items = await this.db.outbox
      .where('[status+availableAt]')
      .between(['pending', ''], ['pending', availableUntil], true, true)
      .filter(item => !item.deletedAt)
      .sortBy('createdAt');
    return items.slice(0, limit);
  }

  async readPendingOffline(limit = 50): Promise<OutboxItem[]> {
    return this.listPending(limit);
  }

  async countPending(): Promise<number> {
    return this.db.outbox
      .where('[status+availableAt]')
      .between(['pending', ''], ['pending', '~'])
      .filter(item => !item.deletedAt)
      .count();
  }

  async markProcessing(id: string, at = nowIso()): Promise<OutboxItem> {
    const item = await this.db.outbox.get(id);
    if (!item || item.deletedAt) throw new NotFoundError(`Evento ${id} não encontrado na outbox.`);
    const updated: OutboxItem = {
      ...item,
      status: 'processing',
      attempts: item.attempts + 1,
      updatedAt: at
    };
    await this.db.outbox.put(updated);
    return updated;
  }

  async markDone(id: string, at = nowIso()): Promise<OutboxItem> {
    const item = await this.db.outbox.get(id);
    if (!item) throw new NotFoundError(`Evento ${id} não encontrado na outbox.`);
    const updated: OutboxItem = {
      ...item,
      status: 'done',
      processedAt: at,
      updatedAt: at,
      lastError: null
    };
    await this.db.outbox.put(updated);
    return updated;
  }

  async markFailed(id: string, error: string, retryAt: string | null = null, at = nowIso()): Promise<OutboxItem> {
    const item = await this.db.outbox.get(id);
    if (!item) throw new NotFoundError(`Evento ${id} não encontrado na outbox.`);
    const updated: OutboxItem = {
      ...item,
      status: retryAt ? 'pending' : 'failed',
      availableAt: retryAt ?? item.availableAt,
      lastError: error,
      updatedAt: at
    };
    await this.db.outbox.put(updated);
    return updated;
  }
}
