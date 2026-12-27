import { describe, expect, it } from 'vitest';
import { computeWateringStatus, parseWateringFrequency, rainAdjustmentDays, seasonalWateringFactor } from '@/domain/watering';

describe('cálculo puro de rega', () => {
  it('interpreta frequências PT-PT comuns', () => {
    expect(parseWateringFrequency('todos os dias')).toBe(1);
    expect(parseWateringFrequency('2-3 vezes por semana')).toBe(2.5);
    expect(parseWateringFrequency('Semanal')).toBe(7);
    expect(parseWateringFrequency('A cada 15 dias')).toBe(15);
    expect(parseWateringFrequency('')).toBe(3);
  });

  it('ajusta por estação e chuva', () => {
    expect(seasonalWateringFactor(new Date('2026-07-01T12:00:00Z'))).toBe(1.25);
    expect(seasonalWateringFactor(new Date('2026-01-01T12:00:00Z'))).toBe(0.75);
    expect(seasonalWateringFactor(new Date('2026-04-01T12:00:00Z'))).toBe(1);
    expect(rainAdjustmentDays(0)).toBe(0);
    expect(rainAdjustmentDays(5)).toBe(1);
    expect(rainAdjustmentDays(10)).toBe(2);
    expect(rainAdjustmentDays(30)).toBe(3);
  });

  it('marca rega atrasada com fator de verão e chuva', () => {
    const status = computeWateringStatus({
      now: new Date('2026-07-10T12:00:00Z'),
      baseIntervalDays: 7,
      lastWateredAt: '2026-07-01T12:00:00Z',
      rainfallMmLast72h: 10
    });
    expect(status.state).toBe('atrasada');
    expect(status.daysLate).toBeGreaterThan(0);
    expect(status.adjustedIntervalDays).toBeCloseTo(6.8, 1);
    expect(status.reason).toContain('chuva');
  });

  it('distingue hoje, ok e sem registo', () => {
    const today = computeWateringStatus({ now: new Date('2026-04-10T12:00:00Z'), baseIntervalDays: 7, lastWateredAt: '2026-04-03T12:00:00Z' });
    expect(today.state).toBe('hoje');
    const ok = computeWateringStatus({ now: new Date('2026-04-10T12:00:00Z'), baseIntervalDays: 7, lastWateredAt: '2026-04-08T12:00:00Z' });
    expect(ok.state).toBe('ok');
    const none = computeWateringStatus({ now: new Date('2026-04-10T12:00:00Z') });
    expect(none.state).toBe('sem-registo');
    expect(none.nextDueAt).toBeNull();
  });
});
