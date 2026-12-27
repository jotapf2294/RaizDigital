const DAY_MS = 86400000;

export type WateringState = 'sem-registo' | 'ok' | 'hoje' | 'atrasada';

export interface WateringStatus {
  nextDueAt: string | null;
  daysUntilDue: number | null;
  daysLate: number;
  adjustedIntervalDays: number;
  state: WateringState;
  reason: string;
}

export interface WateringInput {
  now: Date;
  baseIntervalDays?: number;
  lastWateredAt?: string | null;
  plantedAt?: string | null;
  rainfallMmLast72h?: number;
  frequencyText?: string | null;
}

export function parseWateringFrequency(value: string | null | undefined): number {
  const text = (value ?? '')
    .toLocaleLowerCase('pt-PT')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!text.trim()) return 3;
  if (/diari|todos os dias/.test(text)) return 1;
  if (/2\s*(?:a|-)\s*3|duas a tres/.test(text)) return 2.5;
  if (/quinzenal|15 dias|duas semanas/.test(text)) return 15;
  if (/mensal|30 dias/.test(text)) return 30;
  if (/semanal|7 dias|uma vez por semana/.test(text)) return 7;
  const range = text.match(/(\d+)\s*(?:a|-)\s*(\d+)\s*dias/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const single = text.match(/(\d+)\s*dias/);
  if (single) return Number(single[1]);
  return 3;
}

export function seasonalWateringFactor(date: Date): number {
  const month = date.getMonth();
  if (month >= 5 && month <= 8) return 1.25;
  if (month === 11 || month <= 1) return 0.75;
  return 1;
}

export function rainAdjustmentDays(rainfallMm: number): number {
  if (!Number.isFinite(rainfallMm) || rainfallMm <= 0) return 0;
  return Math.min(3, Math.floor(rainfallMm / 5));
}

export function computeWateringStatus(input: WateringInput): WateringStatus {
  const base = input.baseIntervalDays ?? parseWateringFrequency(input.frequencyText);
  const season = seasonalWateringFactor(input.now);
  const rain = rainAdjustmentDays(input.rainfallMmLast72h ?? 0);
  const adjustedIntervalDays = Math.max(1, Math.round((base * season - rain) * 10) / 10);
  const start = input.lastWateredAt ?? input.plantedAt ?? null;
  if (!start) {
    return {
      nextDueAt: null,
      daysUntilDue: null,
      daysLate: 0,
      adjustedIntervalDays,
      state: 'sem-registo',
      reason: `Sem registo de rega: intervalo base de ${adjustedIntervalDays} dia(s).`
    };
  }
  const startTime = Date.parse(start);
  if (!Number.isFinite(startTime)) {
    return {
      nextDueAt: null,
      daysUntilDue: null,
      daysLate: 0,
      adjustedIntervalDays,
      state: 'sem-registo',
      reason: 'Data de referência inválida.'
    };
  }
  const nextDueTime = startTime + adjustedIntervalDays * DAY_MS;
  const difference = Math.ceil((nextDueTime - input.now.getTime()) / DAY_MS);
  const daysLate = Math.max(0, Math.floor((input.now.getTime() - nextDueTime) / DAY_MS));
  const state: WateringState = daysLate > 0 ? 'atrasada' : difference <= 0 ? 'hoje' : 'ok';
  return {
    nextDueAt: new Date(nextDueTime).toISOString(),
    daysUntilDue: difference,
    daysLate,
    adjustedIntervalDays,
    state,
    reason: `Base ${base} dia(s) × estação ${season} − chuva ${rain} dia(s) = ${adjustedIntervalDays} dia(s).`
  };
}
