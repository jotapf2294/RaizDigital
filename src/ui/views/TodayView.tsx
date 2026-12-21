import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatBytes, formatDateTime } from '../lib/format';
import { Button } from '../components/Button';
import { StatCard } from '../components/StatCard';
import type { ChannelId } from '../shell/channels';

export function TodayView({ onNavigate }: { onNavigate: (channel: ChannelId) => void }) {
  const { repos } = useDatabase();
  const summary = useAsyncData(async () => {
    const [hortas, canteiros, plantas, outbox, pending, backups] = await Promise.all([
      repos.hortas.countActive(),
      repos.canteiros.countActive(),
      repos.plantas.countActive(),
      repos.outbox.countPending(),
      repos.outbox.listPending(5),
      repos.backups.listRecent(3)
    ]);
    return { hortas, canteiros, plantas, outbox, pending, backups };
  }, []);

  const data = summary.data;

  return (
    <section className="mx-auto grid max-w-6xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">A tua horta, ao teu ritmo</p>
          <h2 className="mt-1 text-2xl font-black">Hoje</h2>
          <p className="mt-1 text-sm text-rd-muted">
            {new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => onNavigate('hortas')}>Abrir Hortas</Button>
          <Button onClick={() => onNavigate('backup')}>Proteger dados</Button>
        </div>
      </header>

      {summary.error ? (
        <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{summary.error.message}</div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Hortas" value={data?.hortas ?? '…'} hint="Ativas neste dispositivo" />
        <StatCard label="Canteiros" value={data?.canteiros ?? '…'} hint="Espaços de cultivo" accent="text-rd-green" />
        <StatCard label="Plantas" value={data?.plantas ?? '…'} hint="Instâncias registadas" accent="text-rd-warning" />
        <StatCard label="Outbox" value={data?.outbox ?? '…'} hint="Eventos pendentes" accent="text-rd-primary" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-white/10 bg-rd-card/70 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-bold">Fila outbox</h3>
              <p className="mt-1 text-xs text-rd-muted">Alterações locais prontas para sincronização futura.</p>
            </div>
            <span className="rounded-full bg-rd-primary/15 px-2 py-1 text-[10px] font-black text-rd-primary">{data?.outbox ?? '…'}</span>
          </div>
          <div className="mt-4 grid gap-2">
            {data?.pending.length ? data.pending.map(item => (
              <div key={item.id} className="rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="truncate">{item.aggregateType}</strong>
                  <span className="text-rd-muted">{item.eventType}</span>
                </div>
                <p className="mt-1 truncate text-rd-muted">{item.aggregateId}</p>
              </div>
            )) : <p className="text-sm text-rd-muted">{summary.loading ? 'A ler a outbox…' : 'Sem eventos pendentes.'}</p>}
          </div>
        </article>

        <article className="rounded-xl border border-white/10 bg-rd-card/70 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-bold">Backups recentes</h3>
              <p className="mt-1 text-xs text-rd-muted">Registo local de exportações e restauros.</p>
            </div>
            <Button variant="ghost" onClick={() => onNavigate('backup')}>Ver</Button>
          </div>
          <div className="mt-4 grid gap-2">
            {data?.backups.length ? data.backups.map(item => (
              <div key={item.id} className="rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="truncate">{item.ficheiroNome}</strong>
                  <span className="text-rd-muted">{item.estado}</span>
                </div>
                <p className="mt-1 text-rd-muted">{formatDateTime(item.createdAt)} · {formatBytes(item.tamanhoBytes)}</p>
              </div>
            )) : <p className="text-sm text-rd-muted">{summary.loading ? 'A ler backups…' : 'Ainda não há backups registados.'}</p>}
          </div>
        </article>
      </div>
    </section>
  );
}
