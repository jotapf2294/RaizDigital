import type { Horta } from '@/domain/entities';
import { cx } from '../lib/cx';

export function ServerRail({ hortas, activeHortaId, onHome, onSelectHorta, onCreateHorta }: {
  hortas: Horta[];
  activeHortaId: string | null;
  onHome: () => void;
  onSelectHorta: (id: string) => void;
  onCreateHorta: () => void;
}) {
  return (
    <aside className="hidden w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-rd-rail px-2 py-3 md:flex" aria-label="Hortas rápidas">
      <button
        type="button"
        onClick={onHome}
        title="Início"
        aria-label="Início"
        className={cx(
          'grid h-12 w-12 place-items-center rounded-2xl text-xl font-black transition',
          activeHortaId ? 'bg-rd-card text-rd-text hover:rounded-2xl hover:bg-rd-primary' : 'bg-rd-primary text-white'
        )}
      >
        🌱
      </button>
      <div className="my-1 h-px w-8 bg-white/10" />
      {hortas.map(horta => {
        const active = horta.id === activeHortaId;
        return (
          <button
            key={horta.id}
            type="button"
            onClick={() => onSelectHorta(horta.id)}
            title={horta.nome}
            aria-label={horta.nome}
            className={cx(
              'grid h-12 w-12 place-items-center rounded-full text-sm font-black transition hover:rounded-2xl',
              active ? 'rounded-2xl bg-rd-primary text-white' : 'bg-rd-card text-rd-text hover:bg-rd-primary/80'
            )}
          >
            {horta.nome.slice(0, 1).toLocaleUpperCase('pt-PT') || '?'}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onCreateHorta}
        title="Nova horta"
        aria-label="Nova horta"
        className="grid h-12 w-12 place-items-center rounded-full border border-dashed border-white/20 text-xl text-rd-muted transition hover:rounded-2xl hover:border-rd-green hover:text-rd-green"
      >
        +
      </button>
    </aside>
  );
}
