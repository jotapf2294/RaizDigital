import type { Table } from 'dexie';
import type { ZodType } from 'zod';
import type { RaizDigitalDatabase } from '@/db/database';
import type { BaseEntity } from '@/domain/base';
import type { OutboxEventType } from '@/domain/codes';
import { NotFoundError, ValidationError } from '@/domain/errors';
import { nowIso } from '@/domain/time';
import { enqueueOutbox } from './outbox-writer';

export interface BaseRepositoryOptions {
  emitOutbox?: boolean;
}

export abstract class BaseRepository<T extends BaseEntity> {
  protected readonly emitOutbox: boolean;

  constructor(
    protected readonly db: RaizDigitalDatabase,
    protected readonly table: Table<T, string>,
    protected readonly aggregateType: string,
    protected readonly schema: ZodType<T>,
    options: BaseRepositoryOptions = {}
  ) {
    this.emitOutbox = options.emitOutbox ?? true;
  }

  protected prepareForWrite(entity: T): T {
    return entity;
  }

  protected validate(entity: T): T {
    return this.schema.parse(entity);
  }

  protected async withOutbox<R>(
    eventType: OutboxEventType,
    entity: T,
    work: () => Promise<R>,
    extraTables: readonly (string | Table)[] = []
  ): Promise<R> {
    return this.db.transaction('rw', [this.table, this.db.outbox, ...extraTables], async () => {
      const result = await work();
      if (this.emitOutbox) {
        await enqueueOutbox(this.db.outbox, {
          aggregateType: this.aggregateType,
          aggregateId: entity.id,
          eventType,
          payload: entity
        });
      }
      return result;
    });
  }

  async create(entity: T): Promise<T> {
    if (entity.deletedAt) throw new ValidationError('Um registo novo não pode ter deletedAt. Usa softDelete para apagar.');
    const prepared = this.validate(this.prepareForWrite(entity));
    return this.withOutbox('created', prepared, async () => {
      await this.table.add(prepared);
      return prepared;
    });
  }

  async createMany(entities: T[]): Promise<T[]> {
    if (!entities.length) return [];
    if (entities.some(entity => entity.deletedAt)) throw new ValidationError('Um registo novo não pode ter deletedAt.');
    const prepared = entities.map(entity => this.validate(this.prepareForWrite(entity)));
    return this.db.transaction('rw', [this.table, this.db.outbox], async () => {
      for (const entity of prepared) {
        await this.table.add(entity);
        if (this.emitOutbox) {
          await enqueueOutbox(this.db.outbox, {
            aggregateType: this.aggregateType,
            aggregateId: entity.id,
            eventType: 'created',
            payload: entity
          });
        }
      }
      return prepared;
    });
  }

  async update(entity: T): Promise<T> {
    if (entity.deletedAt) throw new ValidationError('Um registo atualizado não pode ter deletedAt. Usa softDelete ou restore.');
    const prepared = this.validate({ ...this.prepareForWrite(entity), updatedAt: nowIso() });
    return this.withOutbox('updated', prepared, async () => {
      const current = await this.table.get(prepared.id);
      if (!current || current.deletedAt) throw new NotFoundError(`Registo ${prepared.id} não encontrado em ${this.table.name}.`);
      await this.table.put(prepared);
      return prepared;
    });
  }

  async softDelete(id: string, at = nowIso()): Promise<T> {
    return this.db.transaction('rw', [this.table, this.db.outbox], async () => {
      const current = await this.table.get(id);
      if (!current || current.deletedAt) throw new NotFoundError(`Registo ${id} não encontrado em ${this.table.name}.`);
      const deleted = this.validate({ ...current, deletedAt: at, updatedAt: at });
      await this.table.put(deleted);
      if (this.emitOutbox) {
        await enqueueOutbox(this.db.outbox, {
          aggregateType: this.aggregateType,
          aggregateId: id,
          eventType: 'deleted',
          payload: deleted,
          now: at
        });
      }
      return deleted;
    });
  }

  async restore(id: string, at = nowIso()): Promise<T> {
    return this.db.transaction('rw', [this.table, this.db.outbox], async () => {
      const current = await this.table.get(id);
      if (!current?.deletedAt) throw new NotFoundError(`Registo apagado ${id} não encontrado em ${this.table.name}.`);
      const restored = this.validate({ ...current, deletedAt: null, updatedAt: at });
      await this.table.put(restored);
      if (this.emitOutbox) {
        await enqueueOutbox(this.db.outbox, {
          aggregateType: this.aggregateType,
          aggregateId: id,
          eventType: 'restored',
          payload: restored,
          now: at
        });
      }
      return restored;
    });
  }

  async findById(id: string, { includeDeleted = false } = {}): Promise<T | null> {
    const record = await this.table.get(id);
    if (!record || (!includeDeleted && record.deletedAt)) return null;
    return record;
  }

  async listActive(limit = 100, offset = 0): Promise<T[]> {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('O limite tem de ser um inteiro positivo.');
    if (!Number.isInteger(offset) || offset < 0) throw new Error('O offset tem de ser um inteiro não negativo.');
    return this.table
      .orderBy('updatedAt')
      .reverse()
      .filter(item => !item.deletedAt)
      .offset(offset)
      .limit(limit)
      .toArray();
  }

  async countActive(): Promise<number> {
    return this.table.filter(item => !item.deletedAt).count();
  }
}
