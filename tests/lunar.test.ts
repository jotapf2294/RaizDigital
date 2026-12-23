import { describe, expect, it } from 'vitest';
import { lunarAstronomy, lunarInfo, lunarTrend, lunarWorkWindow, moonPhase, referenceNewMoon, synodicMonth } from '@/domain/lunar';

const DAY_MS = 86400000;

function atFraction(fraction: number): Date {
  return new Date(referenceNewMoon().getTime() + fraction * synodicMonth() * DAY_MS);
}

describe('módulo lunar local', () => {
  it('usa a lua nova de referência com idade próxima de zero', () => {
    const reference = referenceNewMoon();
    const info = lunarInfo(reference);
    expect(info.phase.key).toBe('nova');
    expect(info.cycleDay).toBe(1);
    expect(info.ageDays).toBeLessThan(0.01);
    expect(info.illumination).toBeLessThan(0.01);
  });

  it('calcula lua cheia a meio do ciclo e lua nova no ciclo seguinte', () => {
    const full = lunarInfo(atFraction(0.5));
    expect(full.phase.key).toBe('cheia');
    expect(full.illumination).toBeGreaterThan(0.99);
    const nextNew = lunarInfo(atFraction(1));
    expect(nextNew.phase.key).toBe('nova');
    expect(nextNew.ageDays).toBeLessThan(0.01);
  });

  it('percorre as oito fases em oitavos de ciclo', () => {
    const keys = Array.from({ length: 8 }, (_, index) => moonPhase(atFraction(index / 8)).key);
    expect(keys).toEqual([
      'nova',
      'crescente',
      'quarto_crescente',
      'gibosa_crescente',
      'cheia',
      'gibosa_minguante',
      'quarto_minguante',
      'minguante'
    ]);
  });

  it('é determinístico e devolve a próxima lua nova e cheia no futuro', () => {
    const date = new Date('2026-12-23T12:00:00.000Z');
    const first = lunarInfo(date);
    const second = lunarInfo(date);
    expect(first).toEqual(second);
    expect(Date.parse(first.nextNewMoon)).toBeGreaterThan(date.getTime());
    expect(Date.parse(first.nextFullMoon)).toBeGreaterThan(date.getTime());
  });

  it('adapta a janela de trabalho ao grupo lunar', () => {
    expect(lunarWorkWindow(lunarInfo(atFraction(0))).favor).toContain('Semear folhosas');
    expect(lunarWorkWindow(lunarInfo(atFraction(0.5))).avoid).toContain('Podar');
    expect(lunarWorkWindow(lunarInfo(atFraction(0.75))).favor).toContain('Podar');
  });

  it('varia a tendência ascendente/descendente ao longo de um ciclo sideral', () => {
    const trends = new Set<string>();
    for (let day = 0; day <= 28; day += 1) {
      trends.add(lunarTrend(new Date(referenceNewMoon().getTime() + day * DAY_MS)));
    }
    expect(trends.has('ascendente')).toBe(true);
    expect(trends.has('descendente')).toBe(true);
  });

  it('aplica margem configurável em torno das fases principais', () => {
    const date = atFraction(2 / 29.530588853);
    expect(lunarAstronomy(date, { marginDaysAroundSyzygy: 0 }).neutralReason ?? '').not.toContain('Margem');
    expect(lunarAstronomy(date, { marginDaysAroundSyzygy: 2 }).neutralWindow).toBe(true);
    expect(lunarAstronomy(date, { marginDaysAroundSyzygy: 2 }).neutralReason).toContain('Margem');
  });

  it('distingue presets biodinâmico e popular', () => {
    const newMoon = lunarAstronomy(atFraction(0), { tradition: 'biodinamica' });
    expect(lunarWorkWindow(newMoon, { tradition: 'biodinamica' }).favor).toContain('Semear raízes');
    expect(lunarWorkWindow(newMoon, { tradition: 'popular' }).favor).toContain('Semear folhosas');
  });

  it('deteta alertas de eclipse aproximados ao longo de 2026', () => {
    const alerts = [];
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day, 12));
      const alert = lunarAstronomy(date).eclipseAlert;
      if (alert) alerts.push(alert);
    }
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.every(alert => alert.nodeDistanceDegrees <= 18)).toBe(true);
  });
});
