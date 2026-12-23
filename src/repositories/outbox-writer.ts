import type { Table } from 'dexie';
import { createBase } from '@/domain/base';
import type { OutboxEventType } from '@/domain/codes';
import type { OutboxItem } from '@/domain/entities';
import { outboxItemSchema } from '@/domain/schemas';
import { nowIso } from '@/domain/time';

export interface EnqueueOutboxInput {
  aggregateType: string;
  aggregateId: string;
  eventType: OutboxEventType;
  payload: unknown;
  now?: string;
}

export async function enqueueOutbox(outbox: Table<OutboxItem, string>, input: EnqueueOutboxInput): Promise<OutboxItem> {
  const base = createBase(input.now ?? nowIso());
  const payloadJson = JSON.stringify(input.payload);
  if (payloadJson === undefined) throw new Error('O evento da outbox não pode ser serializado.');
  const item: OutboxItem = {
    ...base,
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    eventType: input.eventType,
    payloadJson,
    status: 'pending',
    attempts: 0,
    availableAt: base.createdAt,
    processedAt: null,
    lastError: null
  };
  const validated = outboxItemSchema.parse(item);
  await outbox.add(validated);
  return validated;
}
