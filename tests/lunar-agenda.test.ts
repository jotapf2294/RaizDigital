import { describe, expect, it } from 'vitest';
import { createBase } from '@/domain/base';
import type { Canteiro, Horta, PlantaInstancia, WikiPlanta } from '@/domain/entities';
import { buildLunarAgenda } from '@/domain/lunar-agenda';
import { referenceNewMoon, synodicMonth } from '@/domain/lunar';

const DAY_MS = 86400000;

function wiki(): WikiPlanta {
  return {
    ...createBase(),
    nomeComum: 'Tomate',
    nomeCientifico: 'Solanum lycopersicum',
    familia: 'Solanaceae',
    categoria: 'Hortícolas',
    ciclo: 'Anual',
    descricao: 'Fruto',
    epocaSementeira: 'todo o ano',
    epocaPlantacao: null,
    espacamento: null,
    luz: 'Sol pleno',
    rega: 'Regular',
    solo: 'Fértil',
    ph: '6,0-6,8',
    faseLunarIdeal: 'Lua crescente',
    faseLunarSementeira: 'Lua crescente',
    faseLunarPoda: 'Lua minguante',
    faseLunarColheita: 'Lua cheia',
    adubacaoRecomendada: 'Composto',
    germinacao: '5-10 dias',
    diasAteColheita: 90,
    companheirismo: 'Boas: manjericão',
    pragas: ['Pulgão'],
    tags: ['fruto'],
    fontes: []
  };
}

describe('agenda lunar explicada', () => {
  const now = new Date(referenceNewMoon().getTime() + 0.24 * synodicMonth() * DAY_MS);
  const horta: Horta = { ...createBase(), nome: 'Horta Principal', descricao: null, localizacao: null, areaM2: 10, tipo: 'horta' };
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
  const plant = wiki();
  const instancia: PlantaInstancia = {
    ...createBase(),
    canteiroId: canteiro.id,
    wikiPlantaId: plant.id,
    nomeComum: plant.nomeComum,
    nomeCientifico: plant.nomeCientifico,
    variedade: null,
    dataSementeira: null,
    dataPlantacao: null,
    dataPrevistaColheita: null,
    estado: 'ativa',
    quantidade: 3,
    notas: null
  };

  const agenda = buildLunarAgenda({
    now,
    rules: { tradition: 'popular', marginDaysAroundSyzygy: 1 },
    wiki: [plant],
    hortas: [horta],
    canteiros: [canteiro],
    plantas: [instancia]
  });

  it('devolve as três listas pedidas', () => {
    expect(Array.isArray(agenda.fazerHoje)).toBe(true);
    expect(Array.isArray(agenda.evitarHoje)).toBe(true);
    expect(Array.isArray(agenda.proximas72h)).toBe(true);
    expect(agenda.proximas72h.length).toBeGreaterThan(0);
  });

  it('explica as dicas com fase, tendência, Wiki e horta', () => {
    const item = agenda.fazerHoje.find(entry => entry.wikiPlantaId === plant.id);
    expect(item).toBeTruthy();
    expect(item?.title).toContain('Semear');
    expect(item?.reason).toContain(agenda.astronomy.phase.name);
    expect(item?.reason).toContain('Lua');
    expect(item?.reason).toContain('Horta Principal');
    expect(agenda.fazerHoje.some(entry => entry.hortaId === horta.id)).toBe(true);
  });

  it('inclui mudanças futuras ou preparação para as próximas 72h', () => {
    expect(agenda.proximas72h.every(item => item.bucket === 'proximas')).toBe(true);
    expect(agenda.proximas72h.every(item => item.reason.length > 20)).toBe(true);
  });
});
