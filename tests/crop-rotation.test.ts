import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { WikiPlanta } from '@/domain/entities';
import { checkRotationConflict, epocaAtual, janelaEpoca, type PlantaComFamilia } from '@/domain/crop-rotation';

function wikiPlanta(overrides: Partial<WikiPlanta> = {}): WikiPlanta {
  return {
    ...createBase(),
    nomeComum: 'Tomate',
    nomeCientifico: 'Solanum lycopersicum',
    familia: 'Solanaceae',
    categoria: 'fruto',
    ciclo: null,
    descricao: 'Tomateiro',
    epocaSementeira: 'Fevereiro a abril em abrigo',
    epocaPlantacao: 'Março a junho',
    espacamento: '50 cm',
    luz: 'Sol pleno',
    rega: 'Moderada',
    solo: 'Bem drenado',
    ph: '6.0-6.8',
    faseLunarIdeal: 'Lua crescente',
    adubacaoRecomendada: 'Composto',
    germinacao: '6-12 dias',
    diasAteColheita: 90,
    companheirismo: 'Manjericão',
    pragas: [],
    tags: [],
    fontes: [],
    ...overrides
  } as WikiPlanta;
}

function plantaComFamilia(canteiroId: string, familia: string | null, overrides: Partial<PlantaComFamilia> = {}): PlantaComFamilia {
  return {
    id: crypto.randomUUID(),
    canteiroId,
    wikiPlantaId: familia ? 'wiki-' + familia : null,
    familia,
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

function dataDiasAtras(dias: number, referencia: Date = new Date('2026-03-15T12:00:00Z')): string {
  const d = new Date(referencia.getTime());
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString();
}

describe('regras de rotação de culturas', () => {
  let db: RaizDigitalDatabase;
  const agora = new Date('2026-03-15T12:00:00Z'); // meados de março (primavera)
  const canteiroId = 'canteiro-1';

  beforeEach(async () => {
    db = new RaizDigitalDatabase(`raiz-digital-rotation-${crypto.randomUUID()}`);
    await db.open();
  });

  afterEach(async () => {
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  });

  it('deteta conflito quando a mesma família ocupou o canteiro há menos de 6 meses', async () => {
    const plantas: PlantaComFamilia[] = [
      plantaComFamilia(canteiroId, 'Solanaceae', { updatedAt: dataDiasAtras(30, agora) }), // há 30 dias, dentro do lookback
    ];
    const resultado = checkRotationConflict(canteiroId, 'Solanaceae', plantas, agora, 6);
    expect(resultado.conflict).toBe(true);
    expect(resultado.familia).toBe('Solanaceae');
    expect(resultado.ultimaOcupacao).toBeTruthy();
    expect(resultado.mesesDesde).toBeGreaterThanOrEqual(0);
  });

  it('não deteta conflito quando a ocupação foi há mais de 6 meses', async () => {
    const plantas: PlantaComFamilia[] = [
      plantaComFamilia(canteiroId, 'Solanaceae', { updatedAt: dataDiasAtras(200, agora) }), // há ~200 dias, fora do lookback
    ];
    const resultado = checkRotationConflict(canteiroId, 'Solanaceae', plantas, agora, 6);
    expect(resultado.conflict).toBe(false);
    expect(resultado.ultimaOcupacao).toBeNull();
  });

  it('não deteta conflito quando a família é diferente', async () => {
    const plantas: PlantaComFamilia[] = [
      plantaComFamilia(canteiroId, 'Solanaceae', { updatedAt: dataDiasAtras(30, agora) }),
    ];
    const resultado = checkRotationConflict(canteiroId, 'Brassicaceae', plantas, agora, 6);
    expect(resultado.conflict).toBe(false);
  });

  it('não deteta conflito quando familia é null', async () => {
    const plantas: PlantaComFamilia[] = [
      plantaComFamilia(canteiroId, 'Solanaceae', { updatedAt: dataDiasAtras(10, agora) }),
    ];
    const resultado = checkRotationConflict(canteiroId, null, plantas, agora, 6);
    expect(resultado.conflict).toBe(false);
    expect(resultado.familia).toBeNull();
  });

  it('retorna mesesDesde null quando nunca houve ocupação', async () => {
    const resultado = checkRotationConflict(canteiroId, 'Solanaceae', [], agora, 6);
    expect(resultado.conflict).toBe(false);
    expect(resultado.mesesDesde).toBeNull();
    expect(resultado.ultimaOcupacao).toBeNull();
  });

  it('usa lookback personalizado de 3 meses', async () => {
    const plantas: PlantaComFamilia[] = [
      plantaComFamilia(canteiroId, 'Solanaceae', { updatedAt: dataDiasAtras(100, agora) }), // há ~100 dias (~3.3 meses)
    ];
    const resultado = checkRotationConflict(canteiroId, 'Solanaceae', plantas, agora, 3);
    expect(resultado.conflict).toBe(false); // 100 dias > 3 meses (~90 dias)
  });

  it('considera apenas plantas do canteiro especificado', async () => {
    const plantas: PlantaComFamilia[] = [
      plantaComFamilia('outro-canteiro', 'Solanaceae', { updatedAt: dataDiasAtras(10, agora) }),
      plantaComFamilia(canteiroId, 'Solanaceae', { updatedAt: dataDiasAtras(200, agora) }),
    ];
    const resultado = checkRotationConflict(canteiroId, 'Solanaceae', plantas, agora, 6);
    expect(resultado.conflict).toBe(false); // apenas a do canteiro-id conta, e está fora do lookback
  });
});

describe('janelas de época (clima ibérico)', () => {
  it('devolve meses de sementeira e plantação para tomate', () => {
    const planta = wikiPlanta();
    const janela = janelaEpoca(planta);
    expect(janela.sementeira.length).toBeGreaterThan(0);
    expect(janela.plantacao.length).toBeGreaterThan(0);
    // Fevereiro a abril em abrigo -> meses 1, 2, 3
    expect(janela.sementeira).toContain('Fev');
    expect(janela.sementeira).toContain('Mar');
    expect(janela.sementeira).toContain('Abr');
    // Março a junho -> meses 2, 3, 4, 5
    expect(janela.plantacao).toContain('Mar');
    expect(janela.plantacao).toContain('Abr');
    expect(janela.plantacao).toContain('Mai');
    expect(janela.plantacao).toContain('Jun');
  });

  it('calcula colheita aproximada com base em diasAteColheita', () => {
    const planta = wikiPlanta({ diasAteColheita: 90 });
    const janela = janelaEpoca(planta);
    expect(janela.colheita.length).toBe(1);
  });

  it('devolve arrays vazios quando não há dados de época', () => {
    const planta = wikiPlanta({ epocaSementeira: null, epocaPlantacao: null, diasAteColheita: null });
    const janela = janelaEpoca(planta);
    expect(janela.sementeira).toEqual([]);
    expect(janela.plantacao).toEqual([]);
    expect(janela.colheita).toEqual([]);
  });
});

describe('época atual', () => {
  it('identifica primavera em março', () => {
    expect(epocaAtual(new Date('2026-03-15T12:00:00Z'))).toBe('primavera');
  });
  it('identifica verão em junho', () => {
    expect(epocaAtual(new Date('2026-06-21T12:00:00Z'))).toBe('verao');
  });
  it('identifica outono em setembro', () => {
    expect(epocaAtual(new Date('2026-09-23T12:00:00Z'))).toBe('outono');
  });
  it('identifica inverno em dezembro', () => {
    expect(epocaAtual(new Date('2026-12-21T12:00:00Z'))).toBe('inverno');
  });
  it('identifica inverno em janeiro', () => {
    expect(epocaAtual(new Date('2026-01-15T12:00:00Z'))).toBe('inverno');
  });
});
