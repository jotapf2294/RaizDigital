export const LEGACY_STORES = Object.freeze(['zonas', 'plantios', 'forum_cat', 'forum_top', 'diario']);

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function timestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !value) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const parsed = Date.parse(dateOnly ? `${value}T12:00:00` : value);
  return Number.isFinite(parsed) ? parsed : null;
}

function dateInput(value) {
  const parsed = timestamp(value);
  if (parsed === null) return '';
  const date = new Date(parsed);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function recordId(record, fallback) {
  return record && record.id !== null && record.id !== undefined ? record.id : fallback;
}

function normaliseGarden(zone, index) {
  return {
    ...zone,
    id: recordId(zone, `legacy-zona-${index}`),
    nome: zone.nome || zone.name || `Horta antiga ${index + 1}`,
    category: zone.category || zone.tipo || 'Horta',
    areaM2: finiteNumber(zone.areaM2 ?? zone.area_m2, 0),
    exposure: zone.exposure || zone.exposicao || '',
    soil: zone.soil || zone.solo || zone.substrato || '',
    notes: zone.notes || zone.notas || '',
    tags: Array.isArray(zone.tags) ? zone.tags : [],
    migratedFrom: 'zonas-v1'
  };
}

function normalisePlanting(planting, wikiById, index) {
  const plant = wikiById.get(String(planting.planta_id || '')) || null;
  const plantedAt = timestamp(planting.data_plantio);
  const harvested = String(planting.status || '').toLocaleLowerCase('pt-PT') === 'colhido';
  const quantity = finiteNumber(planting.qtd, 1);
  const { foto: _legacyPhoto, ...preservedFields } = planting;
  return {
    ...preservedFields,
    id: recordId(planting, `legacy-plantio-${index}`),
    gardenId: planting.zona_id || '',
    bedId: planting.canteiro_id || '',
    wikiId: planting.planta_id || '',
    plantName: plant?.nome || planting.nome_planta || 'Cultivo antigo',
    family: plant?.familia || '',
    sownAt: planting.sownAt || '',
    germinatedAt: planting.germinatedAt || '',
    transplantedAt: dateInput(planting.data_plantio),
    plantedAt,
    expectedHarvestAt: planting.expectedHarvestAt || '',
    quantity: quantity > 0 ? quantity : 1,
    stage: harvested ? 'concluido' : 'plantado',
    status: harvested ? 'concluido' : 'ativo',
    notes: planting.notas || planting.notes || '',
    lastWateredAt: planting.ultima_rega || null,
    harvestedAt: harvested ? timestamp(planting.data_colheita) : null,
    harvestedQuantity: harvested ? finiteNumber(planting.qtd_colhida, 0) : 0,
    createdAt: timestamp(planting.createdAt) ?? plantedAt ?? Date.now(),
    migratedFrom: 'plantios-v1'
  };
}

function normaliseHarvest(planting, wikiById, index) {
  const quantity = finiteNumber(planting.qtd_colhida, 0);
  if (quantity <= 0) return null;
  const plant = wikiById.get(String(planting.planta_id || '')) || null;
  const harvestedAt = timestamp(planting.data_colheita) ?? timestamp(planting.data_plantio) ?? Date.now();
  const originalId = recordId(planting, index);
  return {
    id: `legacy-harvest-${typeof originalId}:${originalId}`,
    cropName: plant?.nome || planting.nome_planta || 'Colheita antiga',
    quantity,
    unit: 'unidades',
    harvestedAt: dateInput(harvestedAt),
    gardenId: planting.zona_id || '',
    bedId: planting.canteiro_id || '',
    plantingId: recordId(planting, ''),
    unitValue: null,
    notes: 'Colheita migrada da v1; a unidade original não foi registada.',
    createdAt: harvestedAt,
    migratedFrom: 'plantios-v1'
  };
}

function normaliseHistory(entry, index, now) {
  const occurredAt = timestamp(entry.data ?? entry.occurredAt ?? entry.createdAt) ?? now;
  return {
    ...entry,
    id: recordId(entry, `legacy-diario-${index}`),
    occurredAt,
    title: entry.tipo || entry.title || 'Registo antigo',
    description: entry.texto || entry.description || '',
    category: entry.tipo || entry.category || '',
    createdAt: timestamp(entry.createdAt) ?? occurredAt,
    migratedFrom: 'diario-v1'
  };
}

export function isLegacyBackup(value) {
  return Boolean(value)
    && !Array.isArray(value)
    && typeof value === 'object'
    && !value.format
    && LEGACY_STORES.some(storeName => Array.isArray(value[storeName]));
}

export function convertLegacyData(data, { now = Date.now() } = {}) {
  const source = data && typeof data === 'object' ? data : {};
  const wiki = asArray(source.wiki);
  const wikiById = new Map(wiki.map(plant => [String(plant.id), plant]));
  const gardens = asArray(source.zonas).map(normaliseGarden);
  const plantings = asArray(source.plantios).map((planting, index) => normalisePlanting(planting, wikiById, index));
  const harvests = asArray(source.plantios)
    .map((planting, index) => normaliseHarvest(planting, wikiById, index))
    .filter(Boolean);
  const history = asArray(source.diario).map((entry, index) => normaliseHistory(entry, index, now));
  const legacy = [];

  LEGACY_STORES.forEach(storeName => {
    asArray(source[storeName]).forEach((record, index) => {
      const originalId = recordId(record, index);
      legacy.push({
        id: `${storeName}:${typeof originalId}:${originalId}`,
        sourceStore: storeName,
        originalId,
        archivedAt: now,
        data: record
      });
    });
  });

  return { gardens, plantings, harvests, history, legacy };
}
