import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo, type MouseEvent } from 'react';
import { expandInternalLinks, type InternalLinkKind } from '@/domain/internal-links';
import { cx } from '../lib/cx';

function renderCallouts(html: string): string {
  return html.replace(/<blockquote>([\s\S]*?)<\/blockquote>/g, (match, inner: string) => {
    const marker = inner.match(/^\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i);
    if (!marker) return match;
    const kind = marker[1].toLocaleLowerCase('pt-PT');
    return `<aside class="callout callout-${kind}">${inner.replace(marker[0], '<p>')}</aside>`;
  });
}

export function MarkdownPreview({ markdown, onInternalLink, className }: {
  markdown: string;
  onInternalLink?: (kind: InternalLinkKind, name: string) => void;
  className?: string;
}) {
  const html = useMemo(() => {
    const expanded = expandInternalLinks(markdown);
    const rendered = marked.parse(expanded, { async: false, gfm: true, breaks: true }) as string;
    const clean = DOMPurify.sanitize(renderCallouts(rendered), {
      ADD_TAGS: ['input'],
      ADD_ATTR: ['data-internal-kind', 'data-internal-name', 'checked', 'disabled', 'type']
    });
    return clean.replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noreferrer"');
  }, [markdown]);

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    const link = target.closest<HTMLAnchorElement>('a[data-internal-kind]');
    if (!link) return;
    event.preventDefault();
    const kind = link.dataset.internalKind as InternalLinkKind | undefined;
    const name = link.dataset.internalName;
    if (kind && name) onInternalLink?.(kind, name);
  }

  return (
    <div
      className={cx('markdown-body', className)}
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
