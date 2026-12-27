import { useEffect, useReducer, useRef, useState } from 'react';
import { referenceMatches, type InternalLinkKind } from '@/domain/internal-links';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { haptic } from '../lib/haptic';
import { cx } from '../lib/cx';
import { BackupView } from '../views/BackupView';
import { GardensView } from '../views/GardensView';
import { NotebookView } from '../views/NotebookView';
import { TodayView } from '../views/TodayView';
import { WikiView } from '../views/WikiView';
import { BottomNav } from './BottomNav';
import { ChannelDrawer } from './ChannelDrawer';
import { ChannelHeader } from './ChannelHeader';
import { currentNavigation, INITIAL_NAVIGATION, navigationReducer } from './navigation';
import type { ChannelId, ChannelNavigationContext } from './channels';

export function AppShell() {
  const { repos, storage } = useDatabase();
  const hortas = useAsyncData(() => repos.hortas.listActive(30), []);
  const [navigation, dispatchNavigation] = useReducer(navigationReducer, INITIAL_NAVIGATION);
  const navigationEntry = currentNavigation(navigation);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('raizdigital.sidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem('raizdigital.sidebarCollapsed', String(sidebarCollapsed));
    } catch {
      // A preferência visual não deve impedir a aplicação de funcionar.
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const handler = () => setIsDesktop(media.matches);
    handler();
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [navigationEntry]);

  // Fecha o drawer móvel com Escape (acessibilidade).
  useEffect(() => {
    if (!drawerOpen) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [drawerOpen]);

  const selectChannel = (channel: ChannelId, context?: ChannelNavigationContext) => {
    haptic(8);
    dispatchNavigation({ type: 'navigate', channel, context });
    setDrawerOpen(false);
  };

  async function handleInternalLink(kind: InternalLinkKind, name: string, context?: { hortaId?: string | null; canteiroId?: string | null }): Promise<void> {
    if (kind === 'wiki') {
      selectChannel('wiki', { wikiQuery: name });
      return;
    }
    if (kind === 'tarefa') {
      selectChannel('inicio');
      return;
    }
    if (context?.hortaId || context?.canteiroId) {
      selectChannel('hortas', { hortaId: context.hortaId ?? null, canteiroId: context.canteiroId ?? null });
      return;
    }
    const cached = (hortas.data ?? []).find(horta => referenceMatches(horta.nome, name));
    const match = cached ?? (await repos.hortas.searchByName(name, 1))[0];
    selectChannel('hortas', match ? { hortaId: match.id } : {});
  }

  const sidebarVisible = isDesktop ? !sidebarCollapsed : drawerOpen;

  return (
    <div className="flex h-dvh overflow-hidden bg-rd-bg text-rd-text">
      {drawerOpen ? (
        <button
          type="button"
          aria-label="Fechar menu"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 md:hidden"
        />
      ) : null}

      <div
        id="app-sidebar"
        inert={!sidebarVisible}
        aria-hidden={!sidebarVisible}
        className={cx(
          'fixed inset-y-0 left-0 z-50 w-72 transition-[transform,width] duration-200 md:static md:z-auto md:translate-x-0',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
          sidebarCollapsed ? 'md:w-0 md:overflow-hidden' : 'md:w-64'
        )}
      >
        <ChannelDrawer
          activeChannel={navigationEntry.channel}
          onSelect={selectChannel}
          onClose={() => setDrawerOpen(false)}
        />
      </div>

      <main className="flex min-w-0 flex-1 flex-col" inert={!isDesktop && drawerOpen}>
        <ChannelHeader
          channelId={navigationEntry.channel}
          persisted={storage.persisted}
          onMenu={() => {
            haptic(6);
            setDrawerOpen(true);
          }}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => {
            haptic(6);
            setSidebarCollapsed(value => !value);
          }}
        />
        <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto p-3 pb-[calc(6rem+env(safe-area-inset-bottom))] md:p-6">
          {navigationEntry.channel === 'inicio' ? <TodayView onNavigate={selectChannel} /> : null}
          {navigationEntry.channel === 'hortas' ? (
            <GardensView
              selectedHortaId={navigationEntry.hortaId}
              focusCanteiroId={navigationEntry.canteiroId}
              onSelectHorta={id => selectChannel('hortas', { hortaId: id, canteiroId: null })}
              onDataChanged={hortas.reload}
            />
          ) : null}
          {navigationEntry.channel === 'wiki' ? <WikiView focusQuery={navigationEntry.wikiQuery} /> : null}
          {navigationEntry.channel === 'caderno' ? (
            <NotebookView onInternalLink={handleInternalLink} />
          ) : null}
          {navigationEntry.channel === 'backup' ? <BackupView /> : null}
        </div>
      </main>

      <BottomNav activeChannel={navigationEntry.channel} onSelect={selectChannel} inert={!isDesktop && drawerOpen} />
    </div>
  );
}
