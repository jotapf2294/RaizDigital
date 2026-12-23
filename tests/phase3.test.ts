import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupService } from '@/backup/backup-service';
import { canonicalJson } from '@/backup/backup-format';
import { RaizDigitalDatabase } from '@/db/database';
import { DEXIE_SCHEMA } from '@/db/schema';
import { createBase } from '@/domain/base';
import type { CadernoDoc, WikiPlanta } from '@/domain/entities';
import { sha256Hex } from '@/domain/hash';
import { extractInternalLinks, expandInternalLinks } from '@/domain/internal-links';
import { nowIso } from '@/domain/time';
import { exportWikiCsv, exportWikiJson, importWikiCsv, importWikiJson, uniqueWikiIds } from '@/domain/wiki-transfer';
import { MediaService } from '@/media/media-service';
import { createRepositories, type Repositories } from '@/repositories';
import { highlightSegments } from '@/ui/components/HighlightedText';

function makeWiki(overrides: Partial<WikiPlanta> = {}): WikiPlanta {
  return {
    ...createBase(),
    nomeComum: 'Tomate',
    nomeCientifico: 'Solanum lycopersicum',
    familia: 'Solanaceae',
    categoria: 'Hortícola',
    ciclo: 'Anual',
    descricao: 'Fruto vermelho',
    epocaSementeira: 'Fevereiro a abril',
    epocaPlantacao: 'Março a junho',
    espacamento: '40 cm',
    luz: 'Sol pleno',
    rega: 'Regular na raiz',
    solo: 'Fértil',
    ph: '6,0-6,8',
    faseLunarIdeal: 'Lua crescente',
    adubacaoRecomendada: 'Composto maduro',
    germinacao: '5-10 dias',
    diasAteColheita: 90,
    companheirismo: 'Manjericão',
    pragas: ['Pulgões'],
    tags: ['hortícola', 'fruto'],
    fontes: ['Teste'],
    ...overrides
  };
}

function makeDoc(overrides: Partial<CadernoDoc> = {}): CadernoDoc {
  return {
    ...createBase(),
    pastaId: null,
    titulo: 'Notas de solo',
    conteudoMd: 'Compostagem com carbono e azoto',
    tags: ['solo'],
    favorito: false,
    fixado: false,
    ...overrides
  };
}

describe('FASE 3 Wiki + Caderno', () => {
  let db: RaizDigitalDatabase;
  let repos: Repositories;

  beforeEach(async () => {
    db = new RaizDigitalDatabase(`raiz-digital-phase3-${crypto.randomUUID()}`);
    await db.open();
    repos = createRepositories(db);
  });

  afterEach(async () => {
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  });

  it('valida com Zod e faz CRUD com revisões, duplicação e soft-delete', async () => {
    const plant = makeWiki();
    const saved = await repos.wiki.saveWithRevision(plant, 'teste', 'criação');
    expect(await repos.wiki.findById(saved.id)).toMatchObject({ nomeComum: 'Tomate', diasAteColheita: 90 });

    await expect(repos.wiki.create({ ...plant, nomeComum: '', id: crypto.randomUUID() })).rejects.toThrow();

    const edited = await repos.wiki.saveWithRevision({ ...saved, descricao: 'Fruto doce', updatedAt: nowIso() }, 'teste', 'edição');
    const revisions = await repos.wikiRevisoes.listByPlanta(saved.id);
    expect(revisions).toHaveLength(2);
    expect(revisions[0].versao).toBe(2);

    const copy = await repos.wiki.duplicate(edited.id);
    expect(copy.id).not.toBe(edited.id);
    expect(copy.nomeComum).toContain('(cópia)');

    await repos.wiki.softDelete(saved.id);
    expect(await repos.wiki.findById(saved.id)).toBeNull();
    expect((await repos.wiki.findById(saved.id, { includeDeleted: true }))?.deletedAt).toBeTruthy();
  });

  it('filtra por vários critérios ao mesmo tempo', async () => {
    await repos.wiki.saveWithRevision(makeWiki({ nomeComum: 'Tomate', categoria: 'Hortícola', familia: 'Solanaceae', luz: 'Sol pleno', faseLunarIdeal: 'Lua crescente', tags: ['fruto'] }), 'teste');
    await repos.wiki.saveWithRevision(makeWiki({ nomeComum: 'Hortelã', categoria: 'Aromática', familia: 'Lamiaceae', luz: 'Meia-sombra', faseLunarIdeal: 'Lua cheia', tags: ['aroma'] }), 'teste');

    const filtered = await repos.wiki.listFiltered({ categorias: ['Hortícola'], familias: ['Solanaceae'], luz: ['Sol pleno'], tags: ['fruto'] });
    expect(filtered.map(item => item.nomeComum)).toEqual(['Tomate']);
    expect(filtered).toHaveLength(1);
  });

  it('exporta e importa JSON/CSV parciais', () => {
    const plants = [makeWiki(), makeWiki({ nomeComum: 'Alface', familia: 'Asteraceae', tags: ['folha'] })];
    const json = exportWikiJson(plants);
    const fromJson = importWikiJson(json);
    expect(fromJson.map(item => item.nomeComum)).toEqual(['Tomate', 'Alface']);
    uniqueWikiIds(fromJson);

    const csv = exportWikiCsv(plants);
    const fromCsv = importWikiCsv(csv);
    expect(fromCsv).toHaveLength(2);
    expect(fromCsv[0]).toMatchObject({ nomeComum: 'Tomate', diasAteColheita: 90 });
    expect(fromCsv[0].pragas).toEqual(['Pulgões']);
  });

  it('expande e extrai ligações internas', () => {
    const markdown = 'Ver [[Tomate]], #HortaPrincipal e @rega.';
    const html = expandInternalLinks(markdown);
    expect(html).toContain('data-internal-kind="wiki"');
    expect(html).toContain('data-internal-kind="hash"');
    expect(html).toContain('data-internal-kind="tarefa"');
    expect(extractInternalLinks(markdown).map(link => [link.kind, link.name])).toEqual([['wiki', 'Tomate'], ['hash', 'HortaPrincipal'], ['tarefa', 'rega']]);
    expect(extractInternalLinks('`[[Ignorar]]` e [[Tomate]]')).toHaveLength(1);
    expect(expandInternalLinks('`[[Ignorar]]`')).toContain('`[[Ignorar]]`');
  });

  it('destaca termos na pesquisa global, incluindo acentos', () => {
    const segments = highlightSegments('Manjericão e tomate', 'manjericao tom');
    expect(segments.filter(segment => segment.match).map(segment => segment.text)).toEqual(['Manjericão', 'tom']);
  });

  it('favorece e fixa documentos do Caderno com revisões', async () => {
    const doc = await repos.cadernoDocs.saveWithRevision(makeDoc(), 'teste', 'criação');
    const favorito = await repos.cadernoDocs.toggleFavorito(doc.id);
    expect(favorito.favorito).toBe(true);
    const fixado = await repos.cadernoDocs.toggleFixado(doc.id);
    expect(fixado.fixado).toBe(true);
    expect((await repos.cadernoDocs.listByPasta(null))[0].id).toBe(doc.id);
    await repos.cadernoDocs.saveWithRevision({ ...fixado, conteudoMd: 'Conteúdo revisto', updatedAt: nowIso() }, 'teste', 'edição');
    expect(await db.cadernoRevisoes.where('cadernoDocId').equals(doc.id).count()).toBe(2);
  });

  it('guarda anexos locais como Blob e remove por soft-delete', async () => {
    const doc = await repos.cadernoDocs.saveWithRevision(makeDoc(), 'teste', 'criação');
    const media = new MediaService(repos.anexos);
    const pdf = new Blob(['%PDF-1.4 ficheiro local'], { type: 'application/pdf' });
    const anexo = await media.save({ entidadeTipo: 'caderno_doc', entidadeId: doc.id, file: pdf, nomeOriginal: 'guia.pdf' });
    expect(anexo.tipoMime).toBe('application/pdf');
    expect(anexo.thumbnail).toBeNull();
    expect(await repos.anexos.listByEntity('caderno_doc', doc.id)).toHaveLength(1);
    await media.remove(anexo.id);
    expect(await repos.anexos.findById(anexo.id)).toBeNull();
  });

  it('importa backups JSON antigos e normaliza os campos novos', async () => {
    const plant = await repos.wiki.saveWithRevision(makeWiki(), 'teste', 'criação');
    const doc = await repos.cadernoDocs.saveWithRevision(makeDoc(), 'teste', 'criação');
    const tables = Object.fromEntries(await Promise.all(db.tables.map(async table => [table.name, await table.toArray()] as const)));
    const wikiRow = tables.wiki_plantas.find((row: Record<string, unknown>) => row.id === plant.id) as Record<string, unknown>;
    const docRow = tables.caderno_docs.find((row: Record<string, unknown>) => row.id === doc.id) as Record<string, unknown>;
    delete wikiRow.faseLunarIdeal;
    delete wikiRow.pragas;
    delete wikiRow.searchTokens;
    delete docRow.favorito;
    delete docRow.fixado;
    const exportedAt = nowIso();
    const legacy = {
      format: 'raiz-digital-backup',
      version: 1,
      schemaVersion: 2,
      exportedAt,
      tables,
      checksum: ''
    };
    legacy.checksum = await sha256Hex(canonicalJson({ format: legacy.format, version: legacy.version, schemaVersion: legacy.schemaVersion, exportedAt, tables }));

    const service = new BackupService(db, repos.backups);
    const preview = await service.previewBackup(new TextEncoder().encode(JSON.stringify(legacy)), 'backup-v2.json');
    await service.restore(preview, 'replace');
    const restored = await db.wikiPlantas.get(plant.id);
    expect(restored?.faseLunarIdeal).toBeNull();
    expect(restored?.pragas).toEqual([]);
    expect(restored?.searchTokens).toContain('tomate');
    expect((await db.cadernoDocs.get(doc.id))?.favorito).toBe(false);
  });

  it('guarda ações de cards em meta e na outbox', async () => {
    const value = await repos.cardActions.snooze('rega:teste', 2, 'Teste de adiamento');
    expect(value.status).toBe('snoozed');
    const actions = await repos.cardActions.readActions();
    expect(actions['rega:teste'].id).toBe(value.id);
    const outbox = await repos.outbox.listPending(20);
    expect(outbox.some(item => item.aggregateType === 'card_action' && item.aggregateId === value.id)).toBe(true);
  });

  it('migra a base da versão 2 para a versão 3 e reconstrói os tokens de pesquisa', async () => {
    const name = `raiz-digital-migration-${crypto.randomUUID()}`;
    const legacy = new Dexie(name);
    legacy.version(2).stores({ ...DEXIE_SCHEMA, meta: 'key' });
    await legacy.open();
    const plantBase = createBase();
    const docBase = createBase();
    await legacy.table('wiki_plantas').add({
      ...plantBase,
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
      tags: ['tomate'],
      fontes: []
    });
    await legacy.table('caderno_docs').add({
      ...docBase,
      pastaId: null,
      titulo: 'Compostagem',
      conteudoMd: 'Carbono e azoto',
      tags: ['solo']
    });
    legacy.close();

    const migrated = new RaizDigitalDatabase(name);
    await migrated.open();
    const plant = await migrated.wikiPlantas.get(plantBase.id);
    expect(plant?.faseLunarIdeal).toBeNull();
    expect(plant?.faseLunarSementeira).toBeNull();
    expect(plant?.faseLunarPoda).toBe('Lua minguante');
    expect(plant?.editedManually).toBe(true);
    expect(plant?.pragas).toEqual([]);
    expect(plant?.searchTokens).toContain('tomate');
    const doc = await migrated.cadernoDocs.get(docBase.id);
    expect(doc?.favorito).toBe(false);
    expect(doc?.fixado).toBe(false);
    expect(doc?.searchTokens).toContain('compostagem');
    migrated.close();
    await Dexie.delete(name);
  });
});
