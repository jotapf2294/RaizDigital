import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

export const controlClass = 'min-h-11 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-rd-text outline-none transition placeholder:text-rd-muted/60 focus:border-rd-primary';

export function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <label className={cx('grid gap-1.5', className)}>
      <span className="text-xs font-semibold text-rd-muted">{label}</span>
      {children}
      {hint ? <span className="text-[11px] leading-4 text-rd-muted">{hint}</span> : null}
    </label>
  );
}
