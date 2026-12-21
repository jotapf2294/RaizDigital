import { uuidv7 } from './ids';
import { nowIso } from './time';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export function createBase(now = nowIso()): BaseEntity {
  return {
    id: uuidv7(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null
  };
}

export function touchEntity<T extends BaseEntity>(entity: T, now = nowIso()): T {
  return { ...entity, updatedAt: now };
}

export function softDeleteEntity<T extends BaseEntity>(entity: T, now = nowIso()): T {
  return { ...entity, deletedAt: now, updatedAt: now };
}
