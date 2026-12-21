export function nowIso(): string {
  return new Date().toISOString();
}

export function isIsoTimestamp(value: string): boolean {
  return Number.isFinite(Date.parse(value)) && value.includes('T');
}

export function isoDatePart(value: string): string {
  return value.slice(0, 10);
}

export function addDaysIso(value: string, days: number): string {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}
