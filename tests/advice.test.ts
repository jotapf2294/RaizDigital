import { describe, expect, it } from 'vitest';
import { buildAdviceCards, type CardActionState } from '@/domain/advice';
import { createBase } from '@/domain/base';
import type { Canteiro, EventoRega, Horta, PlantaInstancia, WikiPlanta } from '@/domain/entities';
import { lunarInfo, referenceNewMoon, synodicMonth } from '@/domain/lunar';

const DAY_MS = 86400000;
const NOW = new Date('2026-12-23T12:00:00.000Z');

function atFraction(fraction: number): Date {
  return new Date(referenceNewMoon().getTime() + fraction * synodicMonth() * DAY_MS);
}

function wiki(overrides: Partial<WikiPlanta> = {}): WikiPlanta {
  return {
    ...createBase(),
    nomeComum: 'Tomate',
    nomeCientifico: 'Solanum lycopersicum',
    familia: 'Solanaceae',
    categoria: 'Hortícola',
    ciclo: 'Anual',
    descricao: 'Fruto',
    epocaSementeira: 'todo o ano',
    epocaPlantacao: null,
    espacamento: null,
    luz: 'Sol pleno',
    rega: 'Regular',
    solo: 'Fértil',
    ph: null,
    faseLunarIdeal: 'Lua crescente',
    adubacaoRecomendada: null,
    germinacao: null,
    diasAteColheita: 90,
    companheirismo: null,
    pragas: [],
    tags: ['folha'],
    fontes: [],
    ...overrides
  };
}

describe('motor de matching do Início', () => {
  const horta: Horta = {
    ...createBase('2026-11-01T12:00:00.000Z'),
    nome: 'Horta Principal',
    descricao: null,
    localizacao: 'Quintal',
    areaM2: 10,
    tipo: 'horta'
  };
  const canteiro: Canteiro = {
    ...createBase(),
    hortaId: horta.id,
    nome: 'Canteiro Norte',
    codigo: null,
    comprimentoM: null,
    larguraM: null,
    areaM2: 2,
    orientacao: null,
    tipoSolo: null,
    notas: null
  };
  const planta: PlantaInstancia = {
    ...createBase(),
    canteiroId: canteiro.id,
    wikiPlantaId: 'wiki-1',
    nomeComum: 'Tomate',
    nomeCientifico: null,
    variedade: null,
    dataSementeira: null,
    dataPlantacao: null,
    dataPrevistaColheita: null,
    estado: 'ativa',
    quantidade: 4,
    notas: null
  };
  const rega: EventoRega = {
    ...createBase(),
    hortaId: horta.id,
    canteiroId: canteiro.id,
    plantaInstanciaId: null,
    dataEvento: new Date(NOW.getTime() - 3 * DAY_MS).toISOString(),
    litros: 8,
    metodo: 'regador',
    duracaoMin: null,
    notas: null
  };
  const plant = { ...wiki(), id: 'wiki-1' };

  function build(actions: Record<string, CardActionState> = {}) {
    return buildAdviceCards({
      now: NOW,
      lunar: lunarInfo(atFraction(0.25)),
      wiki: [plant],
      hortas: [horta],
      canteiros: [canteiro],
      plantas: [planta],
      regas: [rega],
      adubacoes: [],
      actions
    });
  }

  it('cruza Wiki, regas atrasadas e adubação pendente com explicação', () => {
    const cards = build();
    expect(cards.some(card => card.kind === 'wiki' && card.action === 'semear')).toBe(true);
    expect(cards.some(card => card.kind === 'evitar')).toBe(true);
    const regaCard = cards.find(card => card.key === `rega:${horta.id}`);
    expect(regaCard).toBeTruthy();
    expect(regaCard?.reason).toContain('3 dia');
    expect(regaCard?.suggestedLiters).toBeGreaterThan(0);
    const adubacao = cards.find(card => card.key === `adubacao:${horta.id}`);
    expect(adubacao).toBeTruthy();
    expect(adubacao?.reason).toContain('adubação');
    cards.forEach(card => expect(card.reason.length).toBeGreaterThan(20));
  });

  it('esconde cards adiados até à data-limite', () => {
    const cards = build();
    const regaCard = cards.find(card => card.key === `rega:${horta.id}`);
    expect(regaCard).toBeTruthy();
    const action: CardActionState = {
      id: crypto.randomUUID(),
      cardKey: regaCard!.key,
      status: 'snoozed',
      until: new Date(NOW.getTime() + DAY_MS).toISOString(),
      updatedAt: NOW.toISOString()
    };
    const after = build({ [regaCard!.key]: action });
    expect(after.some(card => card.key === `rega:${horta.id}`)).toBe(false);
  });

  it('favorece culturas de raiz na minguante e desaconselha folhosas', () => {
    const minguante = lunarInfo(atFraction(0.75));
    const base = {
      now: NOW,
      lunar: minguante,
      hortas: [horta],
      canteiros: [canteiro],
      plantas: [planta],
      regas: [rega],
      adubacoes: [],
      actions: {}
    };
    const raiz = buildAdviceCards({ ...base, wiki: [wiki({ id: 'raiz-1', nomeComum: 'Cenoura', tags: ['raiz'] })] });
    expect(raiz.find(card => card.wikiPlantaId === 'raiz-1' && card.action === 'semear')).toBeTruthy();
    const folha = buildAdviceCards({ ...base, wiki: [wiki({ id: 'folha-1', nomeComum: 'Alface', tags: ['folha'] })] });
    expect(folha.find(card => card.wikiPlantaId === 'folha-1' && card.kind === 'evitar')).toBeTruthy();
  });
});
