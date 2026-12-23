import { tokenize } from '@/domain/search';

interface Segment {
  text: string;
  match: boolean;
}

function normalisedWithMap(text: string): { value: string; indexes: number[] } {
  let value = '';
  const indexes: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const normalised = text[index]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-PT');
    for (const char of normalised) {
      value += char;
      indexes.push(index);
    }
  }
  return { value, indexes };
}

export function highlightSegments(text: string, query: string): Segment[] {
  const tokens = tokenize(query);
  if (!tokens.length || !text) return [{ text, match: false }];
  const { value, indexes } = normalisedWithMap(text);
  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    let from = 0;
    while (from < value.length) {
      const found = value.indexOf(token, from);
      if (found < 0) break;
      const start = indexes[found];
      const end = indexes[found + token.length - 1] + 1;
      ranges.push([start, end]);
      from = found + token.length;
    }
  }
  if (!ranges.length) return [{ text, match: false }];
  ranges.sort((left, right) => left[0] - right[0]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }
  const segments: Segment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), match: false });
    segments.push({ text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}

export function HighlightedText({ text, query, className }: { text: string; query: string; className?: string }) {
  return (
    <span className={className}>
      {highlightSegments(text, query).map((segment, index) => segment.match
        ? <mark key={index} className="rounded bg-rd-warning/25 px-0.5 text-rd-text">{segment.text}</mark>
        : <span key={index}>{segment.text}</span>)}
    </span>
  );
}
