import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { Canteiro, DiarioCampo, EventoRega, Horta, PlanoAdubacao } from '@/domain/entities';
import { createRepositories, type Repositories } from '@/repositories';

function horta(): Horta {
  return { ...createBase(), nome: 'Horta teste', descricao: null, localizacao: null, areaM2: 10, tipo: 'horta' };
}

function canteiro(hortaId: string): Canteiro {
  return { ...createBase(), hortaId, nome: 'Canteiro 1', codigo: null, comprimentoM: null, larguraM: null, areaM2: 2, orientacao: null, tipoSolo: null, notas: null };
}

function rega(hortaId: string, canteiroId: string): EventoRega {
  return {
    ...createBase(),
    hortaId,
    canteiroId,
    plantaInstanciaId: null,
    dataEvento: new Date().toISOString(),
    litros: 1,
    metodo: 'regador',
    duracaoMin: null,
    notas: 'teste'
  };
}

describe('operações de Hortas', () => {
  let db: RaizDigitalDatabase;
  let repos: Repositories;

  beforeEach(async () => {
    db = new RaizDigitalDatabase(`raiz-digital-hortas-${crypto.randomUUID()}`);
    await db.open();
    repos = createRepositories(db);
  });

  afterEach(async () => {
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  });

  it('faz rega em lote numa transação e rollback se uma escrita falhar', async () => {
    const h = await repos.hortas.create(horta());
    const c = await repos.canteiros.create(canteiro(h.id));
    const events = [rega(h.id, c.id), rega(h.id, c.id)];

    await repos.eventosRega.createMany(events);
    expect(await db.eventosRega.count()).toBe(2);
    expect((await repos.outbox.listPending(10)).filter(item => item.aggregateType === 'evento_rega')).toHaveLength(2);

    await db.eventosRega.clear();
    let calls = 0;
    const failSecond = () => {
      calls += 1;
      if (calls === 2) throw new Error('falha no lote');
    };
    db.eventosRega.hook('creating', failSecond);
    try {
      await expect(repos.eventosRega.createMany(events)).rejects.toThrow(/falha no lote/);
    } finally {
      db.eventosRega.hook('creating').unsubscribe(failSecond);
    }
    expect(await db.eventosRega.count()).toBe(0);
  });

  it('aplica um plano de adubação, cria evento e atualiza a próxima data', async () => {
    const h = await repos.hortas.create(horta());
    const plan: PlanoAdubacao = {
      ...createBase(),
      hortaId: h.id,
      canteiroId: null,
      plantaInstanciaId: null,
      tipo: 'composto',
      produto: 'Composto',
      dose: 1,
      unidade: 'punhado',
      intervalDays: 10,
      nextDueAt: new Date().toISOString(),
      lastAppliedAt: null,
      ativo: true,
      notas: null
    };
    await repos.planosAdubacao.create(plan);
    const applied = await repos.planosAdubacao.apply(plan.id);
    expect(applied.plan.lastAppliedAt).toBeTruthy();
    expect(Date.parse(applied.plan.nextDueAt)).toBeGreaterThan(Date.parse(plan.nextDueAt));
    expect((await db.eventosAdubacao.get(applied.event.id))?.planoId).toBe(plan.id);
    const outbox = await repos.outbox.listPending(20);
    expect(outbox.some(item => item.aggregateType === 'plano_adubacao')).toBe(true);
    expect(outbox.some(item => item.aggregateType === 'evento_adubacao')).toBe(true);
  });

  it('lista diário por instância de planta', async () => {
    const h = await repos.hortas.create(horta());
    const c = await repos.canteiros.create(canteiro(h.id));
    const planta = await repos.plantas.create({ ...createBase(), canteiroId: c.id, wikiPlantaId: null, nomeComum: 'Alface', nomeCientifico: null, variedade: null, dataSementeira: null, dataPlantacao: null, dataPrevistaColheita: null, estado: 'ativa', quantidade: 1, notas: null });
    const entry: DiarioCampo = { ...createBase(), hortaId: h.id, canteiroId: c.id, plantaInstanciaId: planta.id, dataEvento: new Date().toISOString(), tipo: 'colheita', titulo: 'Colheita', conteudo: '2 folhas', climaJson: null };
    await repos.diarios.create(entry);
    expect((await repos.diarios.listByPlanta(planta.id)).map(item => item.id)).toContain(entry.id);
  });

  it('apaga horta e toda a rama atómicamente (canteiros, plantas, regas, adubações, diários, anexos, planos)', async () => {
    const h = await repos.hortas.create(horta());
    const c = await repos.canteiros.create(canteiro(h.id));
    const p = await repos.plantas.create({ ...createBase(), canteiroId: c.id, wikiPlantaId: null, nomeComum: 'Tomate', nomeCientifico: null, variedade: null, dataSementeira: null, dataPlantacao: null, dataPrevistaColheita: null, estado: 'ativa', quantidade: 1, notas: null });
    await repos.eventosRega.create(rega(h.id, c.id));
    await repos.eventosAdubacao.create({ ...createBase(), hortaId: h.id, canteiroId: c.id, plantaInstanciaId: p.id, dataEvento: new Date().toISOString(), produto: 'Composto', quantidade: 1, unidade: 'punhado', metodo: 'Incorporado no solo', notas: null, planoId: null });
    const plano: PlanoAdubacao = { ...createBase(), hortaId: h.id, canteiroId: c.id, plantaInstanciaId: p.id, tipo: 'composto', produto: 'Plano teste', dose: 1, unidade: 'punhado', intervalDays: 10, nextDueAt: new Date().toISOString(), lastAppliedAt: null, ativo: true, notas: null };
    await repos.planosAdubacao.create(plano);
    const entry: DiarioCampo = { ...createBase(), hortaId: h.id, canteiroId: c.id, plantaInstanciaId: p.id, dataEvento: new Date().toISOString(), tipo: 'colheita', titulo: 'Colheita', conteudo: '2 folhas', climaJson: null };
    await repos.diarios.create(entry);

    const resultado = await repos.hortas.deleteHortaBranch(h.id);

    expect(resultado.hortas).toBe(1);
    expect(resultado.canteiros).toBe(1);
    expect(resultado.plantas).toBe(1);
    expect(resultado.regas).toBe(1);
    expect(resultado.adubacoes).toBe(1);
    expect(resultado.diarios).toBe(1);
    expect(resultado.planos).toBe(1);

    // Nada fica ativo
    expect((await db.hortas.get(h.id))?.deletedAt).toBeTruthy();
    expect((await db.canteiros.get(c.id))?.deletedAt).toBeTruthy();
    expect((await db.plantasInstancias.get(p.id))?.deletedAt).toBeTruthy();
    const regas = await db.eventosRega.where('hortaId').equals(h.id).toArray();
    expect(regas.every(r => r.deletedAt)).toBe(true);
    const adubacoes = await db.eventosAdubacao.where('hortaId').equals(h.id).toArray();
    expect(adubacoes.every(a => a.deletedAt)).toBe(true);
    const planos = await db.planosAdubacao.where('hortaId').equals(h.id).toArray();
    expect(planos.every(pl => pl.deletedAt)).toBe(true);
    const diarios = await db.diariosCampo.where('hortaId').equals(h.id).toArray();
    expect(diarios.every(d => d.deletedAt)).toBe(true);
  });

  it('apagar horta faz rollback total se uma escrita dentro da transação falhar', async () => {
    const h = await repos.hortas.create(horta());
    const c = await repos.canteiros.create(canteiro(h.id));
    await repos.plantas.create({ ...createBase(), canteiroId: c.id, wikiPlantaId: null, nomeComum: 'Tomate', nomeCientifico: null, variedade: null, dataSementeira: null, dataPlantacao: null, dataPrevistaColheita: null, estado: 'ativa', quantidade: 1, notas: null });

    // Força falha numa escrita da transação de deleteHortaBranch
    const failPut = () => {
      throw new Error('rollback obrigatório');
    };
    db.canteiros.hook('updating', failPut);
    try {
      await expect(repos.hortas.deleteHortaBranch(h.id)).rejects.toThrow(/rollback obrigatório/);
    } finally {
      db.canteiros.hook('updating').unsubscribe(failPut);
    }

    // Rollback: nada deve ter sido apagado
    expect((await db.hortas.get(h.id))?.deletedAt).toBeFalsy();
    expect((await db.canteiros.get(c.id))?.deletedAt).toBeFalsy();
    expect((await db.plantasInstancias.where('canteiroId').equals(c.id).count())).toBe(1);
  });
});
