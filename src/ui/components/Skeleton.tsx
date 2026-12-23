import { cx } from '../lib/cx';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('animate-pulse rounded-lg bg-white/5', className)} />;
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-2" aria-label="A carregar">
      {Array.from({ length: rows }, (_, index) => <Skeleton key={index} className="h-14" />)}
    </div>
  );
}
