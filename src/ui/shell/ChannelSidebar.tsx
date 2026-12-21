import { CHANNELS, type ChannelId } from './channels';
import { cx } from '../lib/cx';

const GROUPS = ['Horta', 'Conhecimento', 'Sistema'] as const;

export function ChannelSidebar({ activeChannel, onSelect }: { activeChannel: ChannelId; onSelect: (id: ChannelId) => void }) {
  return (
    <aside className="flex h-full w-full flex-col bg-rd-panel" aria-label="Canais">
      <header className="flex h-16 shrink-0 flex-col justify-center border-b border-white/10 px-4">
        <span className="text-sm font-black tracking-wide">Raiz Digital</span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-rd-muted">Local-first</span>
      </header>
      <nav className="flex-1 overflow-y-auto p-2">
        {GROUPS.map(group => {
          const channels = CHANNELS.filter(channel => channel.group === group);
          if (!channels.length) return null;
          return (
            <section key={group} className="mb-4">
              <h2 className="px-2 pb-1 text-[10px] font-black uppercase tracking-[0.16em] text-rd-muted">{group}</h2>
              <div className="grid gap-0.5">
                {channels.map(channel => {
                  const active = channel.id === activeChannel;
                  return (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => onSelect(channel.id)}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'flex min-h-10 items-center gap-2 rounded-md px-2 text-left text-sm font-semibold transition',
                        active ? 'bg-rd-card text-rd-text' : 'text-rd-muted hover:bg-white/5 hover:text-rd-text'
                      )}
                    >
                      <span className="w-5 text-center" aria-hidden="true">{channel.icon}</span>
                      <span className="min-w-0 truncate">{channel.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </nav>
      <footer className="border-t border-white/10 p-3 text-[11px] leading-5 text-rd-muted">
        Dados guardados neste dispositivo. Sem conta, sem servidor.
      </footer>
    </aside>
  );
}
