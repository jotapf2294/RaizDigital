import type { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { EventoAdubacao, PlanoAdubacao } from '@/domain/entities';
import { NotFoundError } from '@/domain/errors';
import { eventoAdubacaoSchema, planoAdubacaoSchema } from '@/domain/schemas';
import { addDaysIso, nowIso } from '@/domain/time';
import { BaseRepository } from './base-repository';
import { enqueueOutbox } from './outbox-writer';

export class PlanosAdubacaoRepository extends BaseRepository<PlanoAdubacao> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.planosAdubacao, 'plano_adubacao', planoAdubacaoSchema);
  }

  async listByHorta(hortaId: string, includeInactive = false): Promise<PlanoAdubacao[]> {
    const records = await this.db.planosAdubacao.where('hortaId').equals(hortaId).toArray();
    return records
      .filter(item => !item.deletedAt && (includeInactive || item.ativo))
      .sort((left, right) => left.nextDueAt.localeCompare(right.nextDueAt));
  }

  async listByCanteiro(canteiroId: string): Promise<PlanoAdubacao[]> {
    const records = await this.db.planosAdubacao.where('canteiroId').equals(canteiroId).toArray();
    return records.filter(item => !item.deletedAt && item.ativo).sort((left, right) => left.nextDueAt.localeCompare(right.nextDueAt));
  }

  async listByPlanta(plantaInstanciaId: string): Promise<PlanoAdubacao[]> {
    const records = await this.db.planosAdubacao.where('plantaInstanciaId').equals(plantaInstanciaId).toArray();
    return records.filter(item => !item.deletedAt && item.ativo).sort((left, right) => left.nextDueAt.localeCompare(right.nextDueAt));
  }

  async listDue(now = nowIso(), limit = 50): Promise<PlanoAdubacao[]> {
    const records = await this.table.filter(item => !item.deletedAt && item.ativo && item.nextDueAt <= now).toArray();
    return records.sort((left, right) => left.nextDueAt.localeCompare(right.nextDueAt)).slice(0, limit);
  }

  async apply(planId: string, at = nowIso()): Promise<{ plan: PlanoAdubacao; event: EventoAdubacao }> {
    return this.db.transaction('rw', [this.table, this.db.eventosAdubacao, this.db.outbox], async () => {
      const plan = await this.table.get(planId);
      if (!plan || plan.deletedAt) throw new NotFoundError(`Plano ${planId} não encontrado.`);
      const event: EventoAdubacao = {
        ...createBase(at),
        hortaId: plan.hortaId,
        canteiroId: plan.canteiroId,
        plantaInstanciaId: plan.plantaInstanciaId,
        dataEvento: at,
        produto: plan.produto,
        quantidade: plan.dose,
        unidade: plan.unidade,
        metodo: plan.tipo,
        notas: `Aplicação do plano: ${plan.tipo}`,
        planoId: plan.id
      };
      const validEvent = eventoAdubacaoSchema.parse(event);
      await this.db.eventosAdubacao.add(validEvent);
      const updated = this.validate({
        ...plan,
        lastAppliedAt: at,
        nextDueAt: addDaysIso(at, plan.intervalDays),
        updatedAt: at
      });
      await this.table.put(updated);
      await enqueueOutbox(this.db.outbox, {
        aggregateType: 'evento_adubacao',
        aggregateId: validEvent.id,
        eventType: 'created',
        payload: validEvent,
        now: at
      });
      await enqueueOutbox(this.db.outbox, {
        aggregateType: 'plano_adubacao',
        aggregateId: updated.id,
        eventType: 'updated',
        payload: updated,
        now: at
      });
      return { plan: updated, event: validEvent };
    });
  }
}
