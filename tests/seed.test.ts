import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RaizDigitalDatabase } from '@/db/database';
import { SEED_WIKI_IDS, seedWikiPack } from '@/db/seed';
import { IBERIA_BATCH1_RAW_MARKER, IBERIA_BATCH2_RAW_MARKER, IBERIA_BATCH3_RAW_MARKER, IBERIA_BATCH4_RAW_MARKER, seedIberianBatch1, seedIberianBatch2, seedIberianBatch3, seedIberianBatch4 } from '@/db/seed-iberia';
import { OFFICIAL_GUIDES_FOLDER_ID, seedOfficialGuides } from '@/db/seed-official-guides';
import { PRACTICAL_GUIDES_FOLDER_ID, LEGACY_SUBFOLDER_IDS, seedPracticalGuides } from '@/db/seed-practical-guides';
import { createBase } from '@/domain/base';
import { createRepositories, type Repositories } from '@/repositories';

describe('seed da Wiki', () => {
  let db: RaizDigitalDatabase;
  let repos: Repositories;

  beforeEach(async () => {
    db = new RaizDigitalDatabase(`raiz-digital-seed-${crypto.randomUUID()}`);
    await db.open();
    repos = createRepositories(db);
  });

  afterEach(async () => {
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  });

  it('cria o Pack Inicial uma vez e não duplica ao repetir', async () => {
    const first = await seedWikiPack(db, repos, { pack: 'inicial' });
    expect(first.created).toBeGreaterThanOrEqual(10);
    expect(first.created).toBeLessThanOrEqual(15);
    const count = await repos.wiki.countActive();
    expect(count).toBe(first.created);

    const second = await seedWikiPack(db, repos, { pack: 'inicial' });
    expect(second.created).toBe(0);
    expect(await repos.wiki.countActive()).toBe(count);
  });

  it('preenche fichas realistas em todas as categorias pedidas', async () => {
    await seedWikiPack(db, repos, { pack: 'inicial' });
    const plants = await repos.wiki.listActive(100);
    const categories = new Set(plants.map(plant => plant.categoria));
    for (const category of ['Fruteiras', 'Citrinos', 'Hortícolas', 'Aromáticas', 'Medicinais', 'Leguminosas de cobertura', 'Trepadeiras', 'Fungos']) {
      expect(categories.has(category)).toBe(true);
    }
    expect(plants.every(plant => plant.faseLunarSementeira && plant.faseLunarPoda && plant.faseLunarColheita)).toBe(true);
    expect(plants.every(plant => plant.luz && plant.rega && plant.adubacaoRecomendada && plant.companheirismo && plant.pragas.length)).toBe(true);
  });

  it('o Pack Completo acrescenta espécies sem remover as existentes', async () => {
    const initial = await seedWikiPack(db, repos, { pack: 'inicial' });
    const complete = await seedWikiPack(db, repos, { pack: 'completo' });
    expect(complete.total).toBeGreaterThan(initial.total);
    expect(await repos.wiki.countActive()).toBe(complete.total);
  });

  it('atualiza apenas registos não editados e respeita force', async () => {
    await seedWikiPack(db, repos, { pack: 'inicial' });
    const tomate = await repos.wiki.findById(SEED_WIKI_IDS.tomate);
    expect(tomate).toBeTruthy();
    await repos.wiki.saveWithRevision({ ...tomate!, familia: 'Família local' }, 'local', 'Edição manual');
    const alfaceRevisionsBefore = await repos.wikiRevisoes.listByPlanta(SEED_WIKI_IDS.alface);

    const updated = await seedWikiPack(db, repos, { pack: 'inicial', updateUnedited: true });
    expect(updated.updated).toBe(updated.total - 1);
    expect((await repos.wiki.findById(SEED_WIKI_IDS.tomate))?.familia).toBe('Família local');
    expect((await repos.wikiRevisoes.listByPlanta(SEED_WIKI_IDS.alface)).length).toBeGreaterThan(alfaceRevisionsBefore.length);

    const forced = await seedWikiPack(db, repos, { pack: 'inicial', force: true });
    expect(forced.updated).toBe(forced.total);
    expect((await repos.wiki.findById(SEED_WIKI_IDS.tomate))?.familia).toBe('Solanaceae');
  });

  it('integra o lote ibérico de forma idempotente e repõe com force', async () => {
    const first = await seedIberianBatch1(db, repos);
    expect(first.created).toBe(33);
    const raw = await db.meta.get(IBERIA_BATCH1_RAW_MARKER);
    expect((raw?.value as Array<{ climaIberico: string }>).length).toBe(33);
    expect((raw?.value as Array<{ climaIberico: string }>)[0].climaIberico.length).toBeGreaterThan(10);

    const count = await repos.wiki.countActive();
    const second = await seedIberianBatch1(db, repos);
    expect(second.created).toBe(0);
    expect(await repos.wiki.countActive()).toBe(count);

    const tomateiro = (await repos.wiki.listActive(100)).find(plant => plant.nomeComum === 'Tomateiro');
    expect(tomateiro).toBeTruthy();
    await repos.wiki.saveWithRevision({ ...tomateiro!, familia: 'Família local' }, 'local', 'Edição manual');
    const forced = await seedIberianBatch1(db, repos, { force: true });
    expect(forced.updated).toBe(33);
    expect((await repos.wiki.findById(tomateiro!.id))?.familia).toBe('Solanaceae');
  });

  it('integra o lote ibérico 2 uma vez sem duplicar', async () => {
    const first = await seedIberianBatch2(db, repos);
    expect(first.created).toBe(33);
    const raw = await db.meta.get(IBERIA_BATCH2_RAW_MARKER);
    expect((raw?.value as unknown[]).length).toBe(33);
    const count = await repos.wiki.countActive();
    const second = await seedIberianBatch2(db, repos);
    expect(second.created).toBe(0);
    expect(await repos.wiki.countActive()).toBe(count);
  });

  it('integra o lote ibérico 3 uma vez sem duplicar', async () => {
    const first = await seedIberianBatch3(db, repos);
    expect(first.created).toBe(33);
    const raw = await db.meta.get(IBERIA_BATCH3_RAW_MARKER);
    expect((raw?.value as unknown[]).length).toBe(33);
    const count = await repos.wiki.countActive();
    const second = await seedIberianBatch3(db, repos);
    expect(second.created).toBe(0);
    expect(await repos.wiki.countActive()).toBe(count);
  });

  it('integra o lote ibérico 4 de legumes e frutas portuguesas sem duplicar', async () => {
    const first = await seedIberianBatch4(db, repos);
    expect(first.created).toBe(33);
    const raw = await db.meta.get(IBERIA_BATCH4_RAW_MARKER);
    expect((raw?.value as unknown[]).length).toBe(33);
    const count = await repos.wiki.countActive();
    const second = await seedIberianBatch4(db, repos);
    expect(second.created).toBe(0);
    expect(await repos.wiki.countActive()).toBe(count);
  });

  it('integra pelo menos 22 guias oficiais no Caderno sem duplicar', async () => {
    const first = await seedOfficialGuides(db, repos);
    expect(first.created).toBeGreaterThanOrEqual(28);
    expect(await repos.cadernoPastas.findById(OFFICIAL_GUIDES_FOLDER_ID)).toBeTruthy();
    const docs = await repos.cadernoDocs.listByPasta(OFFICIAL_GUIDES_FOLDER_ID);
    expect(docs.length).toBeGreaterThanOrEqual(28);
    expect(docs.every(doc => doc.conteudoMd.includes('## Fonte oficial'))).toBe(true);
    const second = await seedOfficialGuides(db, repos);
    expect(second.created).toBe(0);
    expect((await repos.cadernoDocs.listByPasta(OFFICIAL_GUIDES_FOLDER_ID)).length).toBe(docs.length);
  });

  it('mantém os guias práticos na pasta raiz e limpa sub-pastas legadas', async () => {
    const first = await seedPracticalGuides(db, repos);
    expect(first.created).toBeGreaterThanOrEqual(18);
    expect(await repos.cadernoPastas.findById(PRACTICAL_GUIDES_FOLDER_ID)).toBeTruthy();
    const docs = await repos.cadernoDocs.listByPasta(PRACTICAL_GUIDES_FOLDER_ID);
    expect(docs.length).toBe(first.total);

    // Simula uma BD que já correu a versão com sub-pastas automáticas
    const legacyId = LEGACY_SUBFOLDER_IDS[0];
    await repos.cadernoPastas.create({
      ...createBase(),
      id: legacyId,
      nome: '🌱 Horta e Cultivo',
      pastaPaiId: PRACTICAL_GUIDES_FOLDER_ID,
      ordem: 1,
      icone: '🌱'
    });
    const target = docs[0];
    await repos.cadernoDocs.saveWithRevision({ ...target, pastaId: legacyId }, 'local', 'Movido para sub-pasta');

    // Sem force: o guia regressa à raiz, a sub-pasta legada é removida
    const cleaned = await seedPracticalGuides(db, repos);
    expect(cleaned.updated).toBe(1);
    expect(await repos.cadernoPastas.findById(legacyId)).toBeNull();
    const after = await repos.cadernoDocs.findById(target.id);
    expect(after?.pastaId).toBe(PRACTICAL_GUIDES_FOLDER_ID);

    // Idempotente: nova corrida não volta a mexer nos guias
    const third = await seedPracticalGuides(db, repos);
    expect(third.created).toBe(0);
    expect(third.updated).toBe(0);
  });

  it('não mexe em guias que o utilizador moveu para pastas próprias', async () => {
    await seedPracticalGuides(db, repos);
    const ownFolderId = crypto.randomUUID();
    await repos.cadernoPastas.create({
      ...createBase(),
      id: ownFolderId,
      nome: 'A minha pasta',
      pastaPaiId: null,
      ordem: 10,
      icone: '📁'
    });
    const target = (await repos.cadernoDocs.listByPasta(PRACTICAL_GUIDES_FOLDER_ID))[0];
    await repos.cadernoDocs.saveWithRevision({ ...target, pastaId: ownFolderId }, 'local', 'Movido para pasta própria');

    const result = await seedPracticalGuides(db, repos);
    expect(result.updated).toBe(0);
    const after = await repos.cadernoDocs.findById(target.id);
    expect(after?.pastaId).toBe(ownFolderId);
  });
});
