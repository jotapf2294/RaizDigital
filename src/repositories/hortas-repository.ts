import type { RaizDigitalDatabase } from '@/db/database';
import type { Horta } from '@/domain/entities';
import { NotFoundError } from '@/domain/errors';
import { hortaSchema } from '@/domain/schemas';
import { nowIso } from '@/domain/time';
import type { Table } from 'dexie';
import { BaseRepository } from './base-repository';
import { enqueueOutbox } from './outbox-writer';

export interface HortaComContagens extends Horta {
  canteiros: number;
  plantas: number;
}

export interface HortaBranchDeleteResult {
  hortas: number;
  canteiros: number;
  plantas: number;
  regas: number;
  adubacoes: number;
  diarios: number;
  anexos: number;
  planos: number;
}

export class HortasRepository extends BaseRepository<Horta> {
  constructor(db: RaizDigitalDatabase) {
    super(db, db.hortas, 'horta', hortaSchema);
  }

  async searchByName(term: string, limit = 8): Promise<Horta[]> {
    const normalised = term.trim().toLocaleLowerCase('pt-PT');
    if (!normalised) return this.listActive(limit);
    return this.table
      .filter(horta => !horta.deletedAt && horta.nome.toLocaleLowerCase('pt-PT').includes(normalised))
      .limit(limit)
      .toArray();
  }

  async listWithCounts(limit = 100): Promise<HortaComContagens[]> {
    const hortas = await this.listActive(limit);
    return Promise.all(hortas.map(async horta => {
      const canteiros = await this.db.canteiros.where('hortaId').equals(horta.id).filter(item => !item.deletedAt).toArray();
      const canteiroIds = new Set(canteiros.map(item => item.id));
      const plantas = canteiroIds.size
        ? await this.db.plantasInstancias.filter(item => Boolean(canteiroIds.has(item.canteiroId)) && !item.deletedAt && item.estado === 'ativa').count()
        : 0;
      return { ...horta, canteiros: canteiros.length, plantas };
    }));
  }

  /**
   * Apaga uma horta e toda a sua rama (canteiros, plantas, regas, adubações,
   * diários, anexos e planos de adubacao) numa única transação Dexie.
   * Qualquer falha faz rollback de tudo. Não deixa órfãos.
   */
  async deleteHortaBranch(hortaId: string, at = nowIso()): Promise<HortaBranchDeleteResult> {
    return this.db.transaction(
      'rw',
      [
        this.table,
        this.db.canteiros,
        this.db.plantasInstancias,
        this.db.eventosRega,
        this.db.eventosAdubacao,
        this.db.diariosCampo,
        this.db.anexosMedia,
        this.db.planosAdubacao,
        this.db.outbox
      ],
      async () => {
        const horta = await this.table.get(hortaId);
        if (!horta || horta.deletedAt) throw new NotFoundError(`Horta ${hortaId} não encontrada.`);

        // 1. Recolher registos relacionados
        const hortaCanteiros = await this.db.canteiros.where('hortaId').equals(hortaId).toArray();
        const canteiroIds = new Set(hortaCanteiros.map(c => c.id));

        const plantasPorCanteiro = await Promise.all(
          [...canteiroIds].map(cantId => this.db.plantasInstancias.where('canteiroId').equals(cantId).toArray())
        );
        const hortaPlantas = plantasPorCanteiro.flat();
        const plantaIds = new Set(hortaPlantas.map(p => p.id));

        const regasPorHorta = await this.db.eventosRega.where('hortaId').equals(hortaId).toArray();
        const regasPorCanteiro = await Promise.all(
          [...canteiroIds].map(cantId => this.db.eventosRega.where('canteiroId').equals(cantId).toArray())
        );
        const todasRegas = [...new Map([...regasPorHorta, ...regasPorCanteiro.flat()].map(r => [r.id, r])).values()].filter(r => !r.deletedAt);

        const adubacoesPorHorta = await this.db.eventosAdubacao.where('hortaId').equals(hortaId).toArray();
        const adubacoesPorCanteiro = await Promise.all(
          [...canteiroIds].map(cantId => this.db.eventosAdubacao.where('canteiroId').equals(cantId).toArray())
        );
        const todasAdubacoes = [...new Map([...adubacoesPorHorta, ...adubacoesPorCanteiro.flat()].map(a => [a.id, a])).values()].filter(a => !a.deletedAt);

        const diariosPorHorta = await this.db.diariosCampo.where('hortaId').equals(hortaId).toArray();
        const diariosPorPlanta = await Promise.all(
          [...plantaIds].map(pId => this.db.diariosCampo.where('plantaInstanciaId').equals(pId).toArray())
        );
        const todosDiarios = [...new Map([...diariosPorHorta, ...diariosPorPlanta.flat()].map(d => [d.id, d])).values()].filter(d => !d.deletedAt);
        const diarioIds = new Set(todosDiarios.map(d => d.id));

        const anexosMedia = await this.db.anexosMedia.toArray();
        const anexosDiarios = anexosMedia.filter(a => a.entidadeTipo === 'diario_campo' && diarioIds.has(a.entidadeId) && !a.deletedAt);
        const anexosPlantas = anexosMedia.filter(a => a.entidadeTipo === 'planta_instancia' && plantaIds.has(a.entidadeId) && !a.deletedAt);
        const todosAnexos = [...new Map([...anexosDiarios, ...anexosPlantas].map(a => [a.id, a])).values()];

        const planosPorHorta = await this.db.planosAdubacao.where('hortaId').equals(hortaId).toArray();
        const planosPorCanteiro = await Promise.all(
          [...canteiroIds].map(cantId => this.db.planosAdubacao.where('canteiroId').equals(cantId).toArray())
        );
        const planosPorPlanta = await Promise.all(
          [...plantaIds].map(pId => this.db.planosAdubacao.where('plantaInstanciaId').equals(pId).toArray())
        );
        const todosPlanos = [...new Map([...planosPorHorta, ...planosPorCanteiro.flat(), ...planosPorPlanta.flat()].map(p => [p.id, p])).values()].filter(p => !p.deletedAt);

        // 2. Soft delete de tudo numa única transação (ordem: dependentes primeiro)
        const softDelete = async (table: Table<any, any>, record: any, aggregateType: string) => {
          const deleted = { ...record, deletedAt: at, updatedAt: at };
          await table.put(deleted);
          await enqueueOutbox(this.db.outbox, {
            aggregateType,
            aggregateId: record.id,
            eventType: 'deleted',
            payload: deleted,
            now: at
          });
        };

        for (const plan of todosPlanos) await softDelete(this.db.planosAdubacao, plan, 'plano_adubacao');
        for (const anexo of todosAnexos) await softDelete(this.db.anexosMedia, anexo, 'anexo_media');
        for (const diario of todosDiarios) await softDelete(this.db.diariosCampo, diario, 'diario_campo');
        for (const adubacao of todasAdubacoes) await softDelete(this.db.eventosAdubacao, adubacao, 'evento_adubacao');
        for (const rega of todasRegas) await softDelete(this.db.eventosRega, rega, 'evento_rega');
        for (const planta of hortaPlantas) await softDelete(this.db.plantasInstancias, planta, 'planta_instancia');
        for (const canteiro of hortaCanteiros) await softDelete(this.db.canteiros, canteiro, 'canteiro');
        await softDelete(this.table, horta, 'horta');

        return {
          hortas: 1,
          canteiros: hortaCanteiros.length,
          plantas: hortaPlantas.length,
          regas: todasRegas.length,
          adubacoes: todasAdubacoes.length,
          diarios: todosDiarios.length,
          anexos: todosAnexos.length,
          planos: todosPlanos.length
        };
      }
    );
  }
}
