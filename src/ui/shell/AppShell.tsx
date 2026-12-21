import { useState } from 'react';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { cx } from '../lib/cx';
import { BackupView } from '../views/BackupView';
import { GardensView } from '../views/GardensView';
import { NotebookView } from '../views/NotebookView';
import { TodayView } from '../views/TodayView';
import { WikiView } from '../views/WikiView';
import { ChannelHeader } from './ChannelHeader';
import { ChannelSidebar } from './ChannelSidebar';
import type { ChannelId } from './channels';
import { ServerRail } from './ServerRail';

export function AppShell() {
  const { repos, storage } = useDatabase();
  const hortas = useAsyncData(() => repos.hortas.listActive(30), []);
  const [activeChannel, setActiveChannel] = useState<ChannelId>('hoje');
  const [selectedHortaId, setSelectedHortaId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const selectChannel = (channel: ChannelId) => {
    setActiveChannel(channel);
    setSidebarOpen(false);
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-rd-bg text-rd-text">
      <ServerRail
        hortas={hortas.data ?? []}
        activeHortaId={activeChannel === 'hortas' ? selectedHortaId : null}
        onHome={() => selectChannel('hoje')}
        onSelectHorta={id => {
          setSelectedHortaId(id);
          selectChannel('hortas');
        }}
        onCreateHorta={() => selectChannel('hortas')}
      />

      {sidebarOpen ? (
        <button
          type="button"
          aria-label="Fechar menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
        />
      ) : null}

      <div
        className={cx(
          'fixed inset-y-0 left-0 z-40 w-72 transition-transform duration-200 md:static md:z-auto md:w-60 md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <ChannelSidebar activeChannel={activeChannel} onSelect={selectChannel} />
      </div>

      <main className="flex min-w-0 flex-1 flex-col">
        <ChannelHeader channelId={activeChannel} persisted={storage.persisted} onMenu={() => setSidebarOpen(true)} />
        <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-6">
          {activeChannel === 'hoje' ? <TodayView onNavigate={selectChannel} /> : null}
          {activeChannel === 'hortas' ? (
            <GardensView
              selectedHortaId={selectedHortaId}
              onSelectHorta={setSelectedHortaId}
              onDataChanged={hortas.reload}
            />
          ) : null}
          {activeChannel === 'wiki' ? <WikiView /> : null}
          {activeChannel === 'caderno' ? <NotebookView /> : null}
          {activeChannel === 'backup' ? <BackupView /> : null}
        </div>
      </main>
    </div>
  );
}
