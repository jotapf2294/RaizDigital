import type { ChannelId } from './channels';
import { getChannel } from './channels';

export function ChannelHeader({ channelId, persisted, onMenu, sidebarCollapsed, onToggleSidebar }: {
  channelId: ChannelId;
  persisted: boolean;
  onMenu: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}) {
  const channel = getChannel(channelId);
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 bg-rd-bg px-3 md:px-6">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Abrir menu"
        className="grid h-11 w-11 place-items-center rounded-lg text-xl text-rd-muted transition hover:bg-white/5 hover:text-rd-text md:hidden"
      >
        ☰
      </button>
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label={sidebarCollapsed ? 'Mostrar barra lateral' : 'Esconder barra lateral'}
        aria-expanded={!sidebarCollapsed}
        aria-controls="app-sidebar"
        title={sidebarCollapsed ? 'Mostrar barra lateral' : 'Esconder barra lateral'}
        className="hidden h-11 w-11 place-items-center rounded-lg text-xl text-rd-muted transition hover:bg-white/5 hover:text-rd-text md:grid"
      >
        {sidebarCollapsed ? '»' : '«'}
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-black">{channel.label}</h1>
        <p className="truncate text-xs text-rd-muted">{channel.subtitle}</p>
      </div>
      <span
        className="shrink-0 rounded-full border border-rd-green/30 bg-rd-green/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-rd-green"
        title={persisted ? 'Armazenamento persistente concedido' : 'Armazenamento local; podes pedir persistência no Backup'}
      >
        {persisted ? 'Persistente' : 'Local'}
      </span>
    </header>
  );
}
