export function StatCard({ label, value, hint, accent = 'text-rd-primary' }: { label: string; value: string | number; hint?: string; accent?: string }) {
  return (
    <article className="rounded-xl border border-white/10 bg-rd-card/80 p-4 shadow-lg shadow-black/10">
      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-rd-muted">{label}</span>
      <strong className={`mt-2 block text-2xl font-black ${accent}`}>{value}</strong>
      {hint ? <span className="mt-1 block text-xs text-rd-muted">{hint}</span> : null}
    </article>
  );
}
