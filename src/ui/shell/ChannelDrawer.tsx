import { useDatabase } from '../context/DatabaseContext';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { formatBytes } from '../lib/format';
import { cx } from '../lib/cx';
import { getChannel, MAIN_CHANNEL_IDS, type ChannelId } from './channels';

export function ChannelDrawer({ activeChannel, onSelect, onOpenSearch, onClose }: {
  activeChannel: ChannelId;
  onSelect: (channel: ChannelId) => void;
  onOpenSearch: () => void;
  onClose?: () => void;
}) {
  const { repos, storage } = useDatabase();
  const outboxCount = useLiveQuery(() => repos.outbox.countPending(), [repos]) ?? 0;
  const usagePercent = storage.quota && storage.usage !== null
    ? Math.min(100, Math.round((storage.usage / storage.quota) * 100))
    : null;

  return (
    <aside className="flex h-full w-full flex-col bg-rd-panel" aria-label="Canais e utilidades">
      <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4">
        <div className="flex min-w-0 flex-col justify-center">
          <span className="truncate text-sm font-black tracking-wide">Raiz Digital</span>
          <span className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-rd-muted">Local-first · OLED</span>
        </div>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Fechar menu" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-xl text-rd-muted transition hover:bg-white/5 hover:text-rd-text md:hidden">×</button>
        ) : null}
      </header>

      <nav className="flex-1 overflow-y-auto p-2">
        <h2 className="px-2 pb-1 text-[10px] font-black uppercase tracking-[0.16em] text-rd-muted">Canais</h2>
        <div className="grid gap-0.5">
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
                  'flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm font-semibold transition',
                  active ? 'bg-rd-card text-rd-text' : 'text-rd-muted hover:bg-white/5 hover:text-rd-text'
                )}
              >
                <span className="w-5 text-center" aria-hidden="true">{channel.icon}</span>
                <span className="min-w-0 truncate">{channel.label}</span>
              </button>
            );
          })}
        </div>

        <h2 className="mt-5 px-2 pb-1 text-[10px] font-black uppercase tracking-[0.16em] text-rd-muted">Utilidades</h2>
        <div className="grid gap-1">
          <button type="button" onClick={onOpenSearch} className="flex min-h-11 items-center justify-between gap-2 rounded-md px-2 text-left text-sm font-semibold text-rd-muted transition hover:bg-white/5 hover:text-rd-text">
            <span className="flex items-center gap-2"><span aria-hidden="true">🔎</span>Command Palette</span>
            <kbd className="rounded border border-white/10 bg-black/30 px-1.5 py-0.5 text-[10px] font-bold">Ctrl/⌘ K</kbd>
          </button>
          <button
            type="button"
            onClick={() => onSelect('backup')}
            aria-current={activeChannel === 'backup' ? 'page' : undefined}
            className={cx(
              'flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm font-semibold transition',
              activeChannel === 'backup' ? 'bg-rd-card text-rd-text' : 'text-rd-muted hover:bg-white/5 hover:text-rd-text'
            )}
          >
            <span aria-hidden="true">💾</span>Backup e dados
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-black/25 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-[0.14em] text-rd-muted">Armazenamento</span>
            <span className={cx('rounded-full px-2 py-0.5 text-[9px] font-black uppercase', storage.persisted ? 'bg-rd-green/15 text-rd-green' : 'bg-rd-warning/15 text-rd-warning')}>
              {storage.persisted ? 'Persistente' : 'Local'}
            </span>
          </div>
          <p className="mt-2 text-xs font-semibold">
            {formatBytes(storage.usage)} <span className="text-rd-muted">de</span> {formatBytes(storage.quota)}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-rd-primary transition-all" style={{ width: `${usagePercent ?? 0}%` }} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-rd-muted">
            <span>Outbox</span>
            <span className="rounded-full bg-rd-primary/15 px-2 py-0.5 font-black text-rd-primary">{outboxCount}</span>
          </div>
        </div>
      </nav>

      <footer className="border-t border-white/10 p-3 text-[11px] leading-5 text-rd-muted">
        Dados guardados neste dispositivo. Sem conta, sem servidor.
      </footer>
    </aside>
  );
}
