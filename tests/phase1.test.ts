import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupService } from '@/backup/backup-service';
import { RaizDigitalDatabase } from '@/db/database';
import { TABLE_NAMES } from '@/db/schema';
import { createBase } from '@/domain/base';
import type { AnexoMedia, Canteiro, CadernoDoc, Horta, PlantaInstancia, WikiPlanta } from '@/domain/entities';
import { sha256Hex } from '@/domain/hash';
import { uuidv7 } from '@/domain/ids';
import { nowIso } from '@/domain/time';
import { createRepositories, type Repositories } from '@/repositories';

function makeHorta(overrides: Partial<Horta> = {}): Horta {
  return {
    ...createBase(),
    nome: 'Horta do teste',
    descricao: null,
    localizacao: null,
    areaM2: 12,
    tipo: 'horta',
    ...overrides
  };
}

function makeCanteiro(hortaId: string, overrides: Partial<Canteiro> = {}): Canteiro {
  return {
    ...createBase(),
    hortaId,
    nome: 'Canteiro norte',
    codigo: null,
    comprimentoM: null,
    larguraM: null,
    areaM2: 3,
    orientacao: null,
    tipoSolo: 'franco',
    notas: null,
    ...overrides
  };
}

function makePlanta(canteiroId: string, overrides: Partial<PlantaInstancia> = {}): PlantaInstancia {
  return {
    ...createBase(),
    canteiroId,
    wikiPlantaId: null,
    nomeComum: 'Tomate',
    nomeCientifico: null,
    variedade: null,
    dataSementeira: null,
    dataPlantacao: null,
    dataPrevistaColheita: null,
    estado: 'ativa',
    quantidade: 1,
    notas: null,
    ...overrides
  };
}

function makeWiki(overrides: Partial<WikiPlanta> = {}): WikiPlanta {
  return {
    ...createBase(),
    nomeComum: 'Tomate',
    nomeCientifico: 'Solanum lycopersicum',
    familia: 'Solanaceae',
    categoria: 'Hortícola',
    ciclo: 'Anual',
    descricao: 'Fruto vermelho',
    epocaSementeira: null,
    epocaPlantacao: null,
    espacamento: null,
    luz: null,
    rega: null,
    solo: null,
    ph: null,
    tags: ['solanaceae'],
    fontes: [],
    ...overrides
  };
}

function makeDoc(pastaId: string | null, overrides: Partial<CadernoDoc> = {}): CadernoDoc {
  return {
    ...createBase(),
    pastaId,
    titulo: 'Notas de compostagem',
    conteudoMd: 'Relação carbono azoto e humidade',
    tags: ['solo', 'composto'],
    ...overrides
  };
}

describe('FASE 1 local-first', () => {
  let db: RaizDigitalDatabase;
  let repos: Repositories;

  beforeEach(async () => {
    db = new RaizDigitalDatabase(`raiz-digital-test-${crypto.randomUUID()}`);
    await db.open();
    repos = createRepositories(db);
  });

  afterEach(async () => {
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  });

  it('cria o esquema completo e os índices de pesquisa', () => {
    const names = db.tables.map(table => table.name);
    expect(names).toEqual(expect.arrayContaining([...TABLE_NAMES]));
    expect(db.wikiPlantas.schema.indexes.some(index => index.name === 'searchTokens')).toBe(true);
    expect(db.cadernoDocs.schema.indexes.some(index => index.name === 'searchTokens')).toBe(true);
    expect(db.outbox.schema.indexes.some(index => index.name === '[status+availableAt]')).toBe(true);
  });

  it('gera UUIDv7 com timestamp próximo do presente e variante correta', () => {
    const before = Date.now();
    const id = uuidv7();
    const after = Date.now();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const timestamp = Number.parseInt(`${id.slice(0, 8)}${id.slice(9, 13)}`, 16);
    expect(timestamp).toBeGreaterThanOrEqual(before);
    expect(timestamp).toBeLessThanOrEqual(after);
  });

  it('faz CRUD de horta, canteiro e planta e escreve na outbox', async () => {
    const horta = makeHorta();
    await repos.hortas.create(horta);
    expect(await repos.hortas.findById(horta.id)).toMatchObject({ nome: horta.nome });

    const canteiro = makeCanteiro(horta.id);
    await repos.canteiros.create(canteiro);
    expect((await repos.canteiros.listByHorta(horta.id)).map(item => item.id)).toContain(canteiro.id);

    const planta = makePlanta(canteiro.id);
    await repos.plantas.create(planta);
    expect((await repos.plantas.listByCanteiro(canteiro.id)).map(item => item.id)).toContain(planta.id);

    const updated = { ...horta, nome: 'Horta atualizada', updatedAt: nowIso() };
    await repos.hortas.update(updated);
    expect((await repos.hortas.findById(horta.id))?.nome).toBe('Horta atualizada');

    const pending = await repos.outbox.readPendingOffline(20);
    expect(pending.some(item => item.aggregateId === horta.id && item.eventType === 'created')).toBe(true);
    expect(pending.some(item => item.aggregateId === horta.id && item.eventType === 'updated')).toBe(true);
    expect(JSON.parse(pending[0].payloadJson)).toHaveProperty('id');
  });

  it('faz soft-delete sem apagar fisicamente e emite o evento deleted', async () => {
    const horta = makeHorta();
    await repos.hortas.create(horta);
    await repos.hortas.softDelete(horta.id);

    expect(await repos.hortas.findById(horta.id)).toBeNull();
    const deleted = await repos.hortas.findById(horta.id, { includeDeleted: true });
    expect(deleted?.deletedAt).toBeTruthy();
    expect((await repos.hortas.listActive()).some(item => item.id === horta.id)).toBe(false);

    const pending = await repos.outbox.readPendingOffline(20);
    expect(pending.some(item => item.aggregateId === horta.id && item.eventType === 'deleted')).toBe(true);
  });

  it('pesquisa Wiki por prefixo, atualiza o índice e guarda revisões', async () => {
    const tomate = await repos.wiki.saveWithRevision(makeWiki(), 'teste', 'criação');
    const cenoura = await repos.wiki.saveWithRevision(makeWiki({ nomeComum: 'Cenoura', descricao: 'Raiz laranja', familia: 'Apiaceae', tags: ['apiaceae'] }), 'teste', 'criação');

    expect((await repos.wiki.search('tom')).map(item => item.id)).toContain(tomate.id);
    expect((await repos.wiki.search('laranja')).map(item => item.id)).toContain(cenoura.id);

    await repos.wiki.saveWithRevision({ ...tomate, descricao: 'Fruto vermelho doce', updatedAt: nowIso() }, 'teste', 'edição');
    expect((await repos.wiki.search('doce')).map(item => item.id)).toContain(tomate.id);
    expect(await db.wikiRevisoes.where('wikiPlantaId').equals(tomate.id).count()).toBe(2);

    await repos.wiki.softDelete(tomate.id);
    expect((await repos.wiki.search('tomate')).map(item => item.id)).not.toContain(tomate.id);
  });

  it('pesquisa Caderno e mantém revisões de documentos', async () => {
    const pasta = await repos.cadernoPastas.create({ ...createBase(), nome: 'Solo', pastaPaiId: null, ordem: 1 });
    const documento = await repos.cadernoDocs.saveWithRevision(makeDoc(pasta.id), 'teste', 'criação');
    expect((await repos.cadernoDocs.search('carbono')).map(item => item.id)).toContain(documento.id);

    const revisao = await repos.cadernoDocs.saveWithRevision({ ...documento, conteudoMd: 'Humidade e arejamento', updatedAt: nowIso() }, 'teste', 'edição');
    expect((await repos.cadernoDocs.search('arejamento')).map(item => item.id)).toContain(revisao.id);
    expect(await db.cadernoRevisoes.where('cadernoDocId').equals(documento.id).count()).toBe(2);
  });

  it('lê e processa a outbox local sem qualquer rede', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      await repos.hortas.create(makeHorta({ nome: 'Horta A' }));
      await repos.hortas.create(makeHorta({ nome: 'Horta B' }));

      const pending = await repos.outbox.readPendingOffline(10);
      expect(pending.length).toBeGreaterThanOrEqual(2);
      const first = pending[0];
      const processing = await repos.outbox.markProcessing(first.id);
      expect(processing.status).toBe('processing');
      expect(processing.attempts).toBe(1);
      await repos.outbox.markDone(first.id);
      expect((await repos.outbox.listPending(10)).some(item => item.id === first.id)).toBe(false);
    } finally {
      fetchSpy.mockRestore();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('faz rollback do domínio se a escrita da outbox falhar', async () => {
    const horta = makeHorta({ nome: 'Horta atómica' });
    const failOutbox = () => {
      throw new Error('falha simulada na outbox');
    };
    db.outbox.hook('creating', failOutbox);
    try {
      await expect(repos.hortas.create(horta)).rejects.toThrow(/falha simulada/);
    } finally {
      db.outbox.hook('creating').unsubscribe(failOutbox);
    }
    expect(await db.hortas.get(horta.id)).toBeUndefined();
  });

  it('exporta e restaura um backup JSON com Blobs e valida o checksum', async () => {
    const horta = makeHorta({ nome: 'Horta backup' });
    await repos.hortas.create(horta);
    const blob = new Blob(['folha'], { type: 'text/plain' });
    const anexo: AnexoMedia = {
      ...createBase(),
      entidadeTipo: 'horta',
      entidadeId: horta.id,
      tipoMime: blob.type,
      nomeOriginal: 'folha.txt',
      tamanhoBytes: blob.size,
      hashSha256: await sha256Hex(new Uint8Array(await blob.arrayBuffer())),
      largura: null,
      altura: null,
      blob
    };
    await repos.anexos.create(anexo);

    const service = new BackupService(db, repos.backups);
    const artifact = await service.exportToJson();
    await db.hortas.delete(horta.id);
    await db.anexosMedia.delete(anexo.id);

    const result = await service.importFromJson(artifact.json, artifact.fileName);
    expect(result.restored).toBeGreaterThan(0);
    expect(await db.hortas.get(horta.id)).toMatchObject({ nome: 'Horta backup' });
    const restored = await db.anexosMedia.get(anexo.id);
    expect(await restored?.blob.text()).toBe('folha');

    const tampered = JSON.parse(artifact.json) as { tables: Record<string, unknown[]> };
    tampered.tables.hortas = [];
    await expect(service.importFromJson(JSON.stringify(tampered), 'mau.json')).rejects.toThrow(/integridade/);
  });
});
