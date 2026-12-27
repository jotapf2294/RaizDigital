import { getChannel, MAIN_CHANNEL_IDS, type ChannelId, type MainChannelId } from './channels';
import { cx } from '../lib/cx';

export function BottomNav({ activeChannel, onSelect, inert = false }: { activeChannel: ChannelId; onSelect: (id: MainChannelId) => void; inert?: boolean }) {
  return (
    <nav
      aria-label="Navegação principal"
      inert={inert}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-rd-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="flex items-stretch">
        {MAIN_CHANNEL_IDS.map(id => {
          const channel = getChannel(id);
          const active = id === activeChannel;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold transition',
                active ? 'text-rd-primary' : 'text-rd-muted'
              )}
            >
              {active ? <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-rd-primary" /> : null}
              <span className="text-xl leading-none" aria-hidden="true">{channel.icon}</span>
              <span>{channel.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
