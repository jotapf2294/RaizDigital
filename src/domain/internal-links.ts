import { normaliseSearchText } from './search';

export type InternalLinkKind = 'wiki' | 'hash' | 'tarefa';

export interface InternalLink {
  kind: InternalLinkKind;
  name: string;
  raw: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[character] ?? character);
}

function anchor(kind: InternalLinkKind, name: string, label: string): string {
  return `<a href="#" data-internal-kind="${kind}" data-internal-name="${escapeHtml(name)}">${escapeHtml(label)}</a>`;
}

function protectCode(markdown: string): { text: string; restore: (value: string) => string } {
  const blocks: string[] = [];
  const text = markdown.replace(/```[\s\S]*?```|`[^`\n]*`/g, (match: string) => {
    const token = `\u0000RDCODE${blocks.length}\u0000`;
    blocks.push(match);
    return token;
  });
  return {
    text,
    restore: (value: string) => value.replace(/\u0000RDCODE(\d+)\u0000/g, (_match, index: string) => blocks[Number(index)] ?? '')
  };
}

export function expandInternalLinks(markdown: string): string {
  const protectedCode = protectCode(markdown);
  const expanded = protectedCode.text
    .replace(/\[\[([^\]]+)\]\]/g, (_match, name: string) => anchor('wiki', name.trim(), name.trim()))
    .replace(/(^|[\s(])#([\p{L}\p{N}_-]+)/gu, (_match, prefix: string, name: string) => `${prefix}${anchor('hash', name, `#${name}`)}`)
    .replace(/(^|[\s(])@([\p{L}\p{N}_-]+)/gu, (_match, prefix: string, name: string) => `${prefix}${anchor('tarefa', name, `@${name}`)}`);
  return protectedCode.restore(expanded);
}

export function extractInternalLinks(markdown: string): InternalLink[] {
  const links: InternalLink[] = [];
  const text = protectCode(markdown).text;
  for (const match of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    links.push({ kind: 'wiki', name: match[1].trim(), raw: match[0] });
  }
  for (const match of text.matchAll(/(^|[\s(])#([\p{L}\p{N}_-]+)/gu)) {
    links.push({ kind: 'hash', name: match[2], raw: match[0].trim() });
  }
  for (const match of text.matchAll(/(^|[\s(])@([\p{L}\p{N}_-]+)/gu)) {
    links.push({ kind: 'tarefa', name: match[2], raw: match[0].trim() });
  }
  return links;
}

export function referenceMatches(candidate: string, reference: string): boolean {
  const left = normaliseSearchText(candidate).replace(/\s+/g, '');
  const right = normaliseSearchText(reference).replace(/\s+/g, '');
  return left === right || left.includes(right) || right.includes(left);
}
