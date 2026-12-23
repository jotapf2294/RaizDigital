import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RaizDigitalDatabase } from '@/db/database';
import { SEED_WIKI_IDS, seedWikiPack } from '@/db/seed';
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
});
