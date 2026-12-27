import type { RotationMute, WikiPlanta } from './entities';
import { monthsInWindow } from './season';

export const EPOCA_TIPOS = ['primavera', 'verao', 'outono', 'inverno'] as const;
export type EPOCA_TIPO = (typeof EPOCA_TIPOS)[number];

export const EPOCA_LABELS: Record<EPOCA_TIPO, string> = {
  primavera: 'Primavera',
  verao: 'Verão',
  outono: 'Outono',
  inverno: 'Inverno'
};

export const MESES_LABELS: Record<number, string> = {
  0: 'Janeiro', 1: 'Fevereiro', 2: 'Março', 3: 'Abril', 4: 'Maio', 5: 'Junho',
  6: 'Julho', 7: 'Agosto', 8: 'Setembro', 9: 'Outubro', 10: 'Novembro', 11: 'Dezembro'
};

export const MESES_CURTOS: Record<number, string> = {
  0: 'Jan', 1: 'Fev', 2: 'Mar', 3: 'Abr', 4: 'Mai', 5: 'Jun',
  6: 'Jul', 7: 'Ago', 8: 'Set', 9: 'Out', 10: 'Nov', 11: 'Dez'
};

export const EPOCA_MESES: Record<EPOCA_TIPO, number[]> = {
  primavera: [2, 3, 4],
  verao: [5, 6, 7],
  outono: [8, 9, 10],
  inverno: [11, 0, 1]
};

export function epocaAtual(agora: Date): EPOCA_TIPO {
  const mes = agora.getMonth();
  if ([2, 3, 4].includes(mes)) return 'primavera';
  if ([5, 6, 7].includes(mes)) return 'verao';
  if ([8, 9, 10].includes(mes)) return 'outono';
  return 'inverno';
}

/** Resultado da verificação de conflito de rotação por família botânica. */
export interface RotationConflict {
  conflict: boolean;
  familia: string | null;
  ultimaOcupacao: PlantaComFamilia | null;
  mesesDesde: number | null;
}

/** Entrada para verificação de rotação: planta existente com família já resolvida. */
export interface PlantaComFamilia {
  id: string;
  canteiroId: string;
  wikiPlantaId: string | null;
  familia: string | null;
  updatedAt: string;
}

/** Verifica se a família botânica já ocupou o canteiro recentemente (rotação simples). */
export function checkRotationConflict(
  canteiroId: string,
  familia: string | null,
  plantas: PlantaComFamilia[],
  agora: Date,
  mesesLookback: number = 6
): RotationConflict {
  if (!familia) return { conflict: false, familia: null, ultimaOcupacao: null, mesesDesde: null };

  const limite = new Date(agora.getTime());
  limite.setUTCMonth(limite.getUTCMonth() - mesesLookback);

  const ocupacoes = plantas
    .filter(p => p.canteiroId === canteiroId && p.familia === familia)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const recente = ocupacoes.find(p => {
    const ts = Date.parse(p.updatedAt);
    return Number.isFinite(ts) && new Date(ts) >= limite;
  });

  const ultima = ocupacoes[0] ?? null;
  const mesesDesde = ultima
    ? Math.max(0, Math.floor((agora.getTime() - Date.parse(ultima.updatedAt)) / (86400 * 30)))
    : null;

  return {
    conflict: !!recente,
    familia,
    ultimaOcupacao: recente ?? null,
    mesesDesde: recente ? mesesDesde : null
  };
}

/**
 * Calcula as janelas de sementeira, plantação e colheita adequadas ao clima ibérico
 * com base nos dados da ficha da Wiki.
 * Os meses são devolvidos como nomes curtos (Jan, Fev…) para apresentação no UI.
 */
export function janelaEpoca(planta: WikiPlanta): {
  sementeira: string[];
  plantacao: string[];
  colheita: string[];
} {
  const mesesSementeira = Array.from(monthsInWindow(planta.epocaSementeira)).sort();
  const mesesPlantacao = Array.from(monthsInWindow(planta.epocaPlantacao)).sort();

  let mesesColheita: number[] = [];
  if (planta.diasAteColheita && planta.diasAteColheita > 0) {
    // Aproximação: colheita ocorre diasAteColheita depois da plantação/sementeira.
    // Para a janela geral, usamos o mês de plantação somado aos dias até colheita.
    const agora = new Date();
    const base = new Date(agora.getTime());
    base.setUTCDate(base.getUTCDate() + planta.diasAteColheita);
    mesesColheita = [base.getMonth()];
  }

  const nomes = (meses: number[]) => meses.map(m => MESES_CURTOS[m]);

  return {
    sementeira: nomes(mesesSementeira),
    plantacao: nomes(mesesPlantacao),
    colheita: nomes(mesesColheita)
  };
}

/** Verifica se um aviso de rotação está silenciado para este canteiro/época. */
export function isRotationMuted(
  canteiroId: string | null,
  epoca: string | null,
  mutes: RotationMute[],
  agora: Date
): boolean {
  const agoraTs = agora.getTime();
  return mutes.some(mute => {
    // Silêncio por canteiro específico ou por toda a horta (canteiroId null)
    const aplicaCanteiro = mute.canteiroId === null || mute.canteiroId === canteiroId;
    // Silêncio por época específica ou todas as épocas (epoca null)
    const aplicaEpoca = mute.epoca === null || mute.epoca === epoca;
    // Não expirado (ate null = permanente)
    const naoExpirou = mute.ate === null || Date.parse(mute.ate) > agoraTs;
    return aplicaCanteiro && aplicaEpoca && naoExpirou;
  });
}

export interface RotationMuteInput {
  canteiroId: string | null;
  wikiPlantaId: string | null;
  epoca: EPOCA_TIPO | null;
  motivo: string | null;
  ate: string | null;
}

export function rotationMuteKey(canteiroId: string | null, epoca: string | null): string {
  return `mute:${canteiroId ?? 'horta'}:${epoca ?? 'sempre'}`;
}
