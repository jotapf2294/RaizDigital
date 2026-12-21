import test from 'node:test';
import assert from 'node:assert/strict';
import { convertLegacyData, isLegacyBackup } from '../js/legacy.js';
import { parseBackup } from '../js/backup.js';

const legacyBackup = {
  zonas: [{ id: 'z1', nome: 'Horta antiga', tipo: 'Horta', area_m2: 12 }],
  wiki: [{ id: 'w1', nome: 'Tomate', familia: 'Solanaceae' }],
  plantios: [{
    id: 'p1',
    planta_id: 'w1',
    zona_id: 'z1',
    data_plantio: Date.UTC(2024, 0, 10, 12),
    qtd: 2,
    status: 'ativo',
    notas: 'Cultivo antigo',
    foto: 'data:image/png;base64,abc'
  }, {
    id: 'p2',
    planta_id: 'w1',
    zona_id: 'z1',
    data_plantio: Date.UTC(2024, 0, 10, 12),
    data_colheita: Date.UTC(2024, 2, 10, 12),
    qtd_colhida: 3,
    status: 'colhido'
  }],
  forum_cat: [{ id: 'c1', titulo: 'Geral' }],
  forum_top: [{ id: 't1', titulo: 'Tópico antigo' }],
  diario: [{ id: 'd1', tipo: 'Rega', texto: 'Rega da horta', data: Date.UTC(2024, 0, 11, 12) }]
};

test('reconhece o formato de backup antigo e não o confunde com o atual', () => {
  assert.equal(isLegacyBackup(legacyBackup), true);
  assert.equal(isLegacyBackup({ format: 'raizdigital-full-backup', stores: {} }), false);
  assert.equal(isLegacyBackup(null), false);
});

test('converte zonas, plantios, colheitas e diário para o modelo atual', () => {
  const converted = convertLegacyData(legacyBackup);
  assert.equal(converted.gardens.length, 1);
  assert.equal(converted.gardens[0].category, 'Horta');
  assert.equal(converted.plantings[0].gardenId, 'z1');
  assert.equal(converted.plantings[0].wikiId, 'w1');
  assert.equal(converted.plantings[0].plantName, 'Tomate');
  assert.equal(converted.plantings[0].quantity, 2);
  assert.equal(converted.plantings[0].foto, undefined);
  assert.equal(converted.harvests.length, 1);
  assert.equal(converted.harvests[0].cropName, 'Tomate');
  assert.equal(converted.harvests[0].quantity, 3);
  assert.equal(converted.history[0].title, 'Rega');
  assert.ok(converted.legacy.some(record => record.sourceStore === 'forum_top'));
});

test('parseBackup aceita o backup antigo e devolve todas as áreas atuais', async () => {
  const parsed = await parseBackup(JSON.stringify(legacyBackup));
  assert.equal(parsed.legacy, true);
  assert.equal(parsed.stores.wiki.length, 1);
  assert.equal(parsed.stores.gardens.length, 1);
  assert.equal(parsed.stores.plantings.length, 2);
  assert.equal(parsed.stores.harvests.length, 1);
  assert.equal(parsed.stores.history.length, 1);
  assert.ok(parsed.stores.legacy.length >= 5);
});
