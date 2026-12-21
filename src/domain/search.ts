const STOPWORDS = new Set([
  'a', 'ao', 'aos', 'as', 'com', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos',
  'o', 'os', 'ou', 'para', 'por', 'que', 'se', 'sem', 'um', 'uma'
]);

export function normaliseSearchText(value: string): string {
  return value
    .toLocaleLowerCase('pt-PT')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function tokenize(value: string): string[] {
  return normaliseSearchText(value)
    .split(/[^a-z0-9]+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2 && !STOPWORDS.has(token));
}

export function searchTokens(fields: Array<string | string[] | null | undefined>): string[] {
  const tokens = new Set<string>();
  fields.forEach(field => {
    if (Array.isArray(field)) {
      field.forEach(value => tokenize(value).forEach(token => tokens.add(token)));
    } else if (typeof field === 'string') {
      tokenize(field).forEach(token => tokens.add(token));
    }
  });
  return [...tokens].sort();
}
