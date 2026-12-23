import { useEffect, useMemo, useState } from 'react';
import { diffLines } from '@/domain/text-diff';
import { formatDateTime } from '../lib/format';

export interface RevisionLike {
  id: string;
  versao: number;
  snapshotJson: string;
  motivo: string | null;
  createdAt: string;
}

function prettySnapshot(json: string): string {
  try {
    return JSON.stringify(JSON.parse(json) as unknown, null, 2);
  } catch {
    return json;
  }
}

export function RevisionHistory({ title, revisions }: { title: string; revisions: RevisionLike[] }) {
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');

  useEffect(() => {
    setRightId(revisions[0]?.id ?? '');
    setLeftId(revisions[1]?.id ?? revisions[0]?.id ?? '');
  }, [revisions]);

  const left = revisions.find(revision => revision.id === leftId);
  const right = revisions.find(revision => revision.id === rightId);
  const diff = useMemo(() => {
    if (!left || !right || left.id === right.id) return [];
    return diffLines(prettySnapshot(left.snapshotJson), prettySnapshot(right.snapshotJson));
  }, [left, right]);
  const additions = diff.filter(line => line.type === 'add').length;
  const removals = diff.filter(line => line.type === 'remove').length;

  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-black uppercase tracking-[0.16em] text-rd-muted">Histórico de revisões</h4>
        <span className="text-[11px] text-rd-muted">{revisions.length} versão(ões)</span>
      </div>

      {revisions.length ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-[11px] font-bold text-rd-muted">
              Comparar versão base
              <select className="min-h-10 rounded-lg border border-white/10 bg-black/30 px-2 text-xs text-rd-text" value={leftId} onChange={event => setLeftId(event.target.value)}>
                {revisions.map(revision => <option key={revision.id} value={revision.id}>v{revision.versao} · {formatDateTime(revision.createdAt)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-[11px] font-bold text-rd-muted">
              Com a versão
              <select className="min-h-10 rounded-lg border border-white/10 bg-black/30 px-2 text-xs text-rd-text" value={rightId} onChange={event => setRightId(event.target.value)}>
                {revisions.map(revision => <option key={revision.id} value={revision.id}>v{revision.versao} · {formatDateTime(revision.createdAt)}</option>)}
              </select>
            </label>
          </div>

          {diff.length ? (
            <>
              <div className="flex gap-3 text-[11px] font-bold">
                <span className="text-rd-green">+{additions}</span>
                <span className="text-rd-danger">-{removals}</span>
                <span className="text-rd-muted">snapshot de {title}</span>
              </div>
              <div className="max-h-96 overflow-auto rounded-lg border border-white/10 bg-black/40 font-mono text-[11px] leading-5">
                {diff.map((line, index) => (
                  <div key={`${index}-${line.oldLine}-${line.newLine}`} className={line.type === 'add' ? 'bg-rd-green/10 text-green-200' : line.type === 'remove' ? 'bg-rd-danger/10 text-red-200' : 'text-rd-muted'}>
                    <span className="inline-block w-10 select-none pr-1 text-right text-white/25">{line.oldLine ?? ''}</span>
                    <span className="inline-block w-10 select-none pr-2 text-right text-white/25">{line.newLine ?? ''}</span>
                    <span className="whitespace-pre-wrap">{line.type === 'add' ? '+ ' : line.type === 'remove' ? '- ' : '  '}{line.text}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <pre className="max-h-96 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-5 text-rd-muted">{right ? prettySnapshot(right.snapshotJson) : 'Seleciona uma revisão.'}</pre>
          )}

          <div className="grid max-h-48 gap-1 overflow-y-auto">
            {revisions.map(revision => (
              <div key={revision.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2 py-1.5 text-[11px]">
                <span className="font-bold text-rd-primary">v{revision.versao}</span>
                <span className="min-w-0 flex-1 truncate text-rd-muted">{revision.motivo || 'Sem motivo'}</span>
                <span className="shrink-0 text-rd-muted">{formatDateTime(revision.createdAt)}</span>
              </div>
            ))}
          </div>
        </>
      ) : <p className="text-sm text-rd-muted">Ainda não há revisões.</p>}
    </section>
  );
}
