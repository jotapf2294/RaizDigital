import type { ReactNode } from 'react';

export function EmptyState({ icon, title, description, action }: { icon: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
      <div className="max-w-md">
        <div className="mb-3 text-4xl" aria-hidden="true">{icon}</div>
        <h3 className="text-base font-bold">{title}</h3>
        {description ? <p className="mt-2 text-sm leading-6 text-rd-muted">{description}</p> : null}
        {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
      </div>
    </div>
  );
}
