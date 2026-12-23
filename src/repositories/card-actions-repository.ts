import type { RaizDigitalDatabase } from '@/db/database';
import type { CardActionState } from '@/domain/advice';
import { addDaysIso, nowIso } from '@/domain/time';
import { uuidv7 } from '@/domain/ids';
import { enqueueOutbox } from './outbox-writer';

const PREFIX = 'card:';

export class CardActionsRepository {
  constructor(private readonly db: RaizDigitalDatabase) {}

  async readActions(): Promise<Record<string, CardActionState>> {
    const records = await this.db.meta.toArray();
    const entries = records
      .filter(record => record.key.startsWith(PREFIX))
      .map(record => record.value as CardActionState)
      .filter(value => value && typeof value.cardKey === 'string' && typeof value.until === 'string')
      .map(value => [value.cardKey, value] as const);
    return Object.fromEntries(entries);
  }

  async setAction(cardKey: string, status: CardActionState['status'], until: string, reason: string): Promise<CardActionState> {
    const now = nowIso();
    return this.db.transaction('rw', [this.db.meta, this.db.outbox], async () => {
      const key = `${PREFIX}${cardKey}`;
      const current = await this.db.meta.get(key);
      const currentValue = current?.value as CardActionState | undefined;
      const value: CardActionState = {
        id: currentValue?.id ?? uuidv7(),
        cardKey,
        status,
        until,
        updatedAt: now,
        reason
      };
      await this.db.meta.put({ key, value, updatedAt: now });
      await enqueueOutbox(this.db.outbox, {
        aggregateType: 'card_action',
        aggregateId: value.id,
        eventType: current ? 'updated' : 'created',
        payload: value,
        now
      });
      return value;
    });
  }

  async snooze(cardKey: string, days: number, reason = 'Adiado no Início'): Promise<CardActionState> {
    return this.setAction(cardKey, 'snoozed', addDaysIso(nowIso(), days), reason);
  }

  async markDone(cardKey: string, reason = 'Concluído no Início'): Promise<CardActionState> {
    return this.setAction(cardKey, 'done', addDaysIso(nowIso(), 1), reason);
  }
}
