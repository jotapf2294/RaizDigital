import { normaliseSearchText } from './search';

export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEASONS: Record<string, number[]> = {
  primavera: [2, 3, 4],
  verao: [5, 6, 7],
  outono: [8, 9, 10],
  inverno: [11, 0, 1]
};

export function monthsInWindow(value: string | null | undefined): Set<number> {
  const text = normaliseSearchText(value ?? '');
  const months = new Set<number>();
  if (!text) return months;
  if (/todo\s+o\s+ano|ano\s+inteiro/.test(text)) return new Set(MONTHS.map((_, index) => index));

  Object.entries(SEASONS).forEach(([season, seasonMonths]) => {
    if (new RegExp(`\\b${season}\\b`).test(text)) seasonMonths.forEach(month => months.add(month));
  });

  const monthNames = MONTHS.map(normaliseSearchText);
  const monthPattern = monthNames.join('|');
  const monthIndex = new Map(monthNames.map((name, index) => [name, index]));
  const ranges = new RegExp(`\\b(${monthPattern})\\s+(?:a|ate)\\s+(${monthPattern})\\b`, 'g');
  const matchedRanges: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = ranges.exec(text))) {
    const start = monthIndex.get(match[1]) ?? 0;
    const end = monthIndex.get(match[2]) ?? 0;
    matchedRanges.push(match[0]);
    for (let month = start; ; month = (month + 1) % 12) {
      months.add(month);
      if (month === end) break;
    }
  }

  const remaining = matchedRanges.reduce((result, range) => result.replace(range, ' '), text);
  const standalone = new RegExp(`\\b(${monthPattern})\\b`, 'g');
  while ((match = standalone.exec(remaining))) {
    const index = monthIndex.get(match[1]);
    if (index !== undefined) months.add(index);
  }
  return months;
}

export function isMonthInWindow(value: string | null | undefined, date: Date): boolean {
  return monthsInWindow(value).has(date.getMonth());
}
