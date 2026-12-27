import { useEffect, useState } from 'react';
import { buildAdviceCards, type AdviceCard } from '@/domain/advice';
import { createBase } from '@/domain/base';
import { HORTA_TIPO_LABELS, METODO_REGA_LABELS } from '@/domain/codes';
import { buildLunarAgenda, type LunarAgendaItem } from '@/domain/lunar-agenda';
import { DEFAULT_LUNAR_RULES, normaliseLunarRules, type LunarRules } from '@/domain/lunar';
import { isMonthInWindow } from '@/domain/season';
import { nowIso } from '@/domain/time';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatDate, formatDateTime } from '../lib/format';
import { haptic } from '../lib/haptic';
import { Button } from '../components/Button';
import { LunarCompact } from '../components/LunarCompact';
import { Skeleton, SkeletonList } from '../components/Skeleton';
import { SwipeAction } from '../components/SwipeAction';
import { useToast } from '../components/Toast';
import type { ChannelId, ChannelNavigationContext } from '../shell/channels';

const CARD_STYLES: Record<AdviceCard['kind'], { border: string; badge: string; icon: string; label: string }> = {
  wiki: { border: 'border-rd-green/25', badge: 'bg-rd-green/15 text-rd-green', icon: '🌱', label: 'Wiki' },
  evitar: { border: 'border-rd-warning/25', badge: 'bg-rd-warning/15 text-rd-warning', icon: '⚠️', label: 'Evitar' },
  rega: { border: 'border-rd-primary/25', badge: 'bg-rd-primary/15 text-rd-primary', icon: '💧', label: 'Rega' },
  adubacao: { border: 'border-orange-400/25', badge: 'bg-orange-400/15 text-orange-300', icon: '🌾', label: 'Adubação' }
};

function actionLabel(card: AdviceCard): string {
  if (card.kind === 'rega') return 'Concluir rega';
  if (card.kind === 'adubacao') return 'Concluir adubação';
  return 'Concluir';
}

function AgendaColumn({ title, tone, items, empty }: {
  title: string;
  tone: 'green' | 'warning' | 'primary';
  items: LunarAgendaItem[];
  empty: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const toneClasses = {
    green: 'border-rd-green/20 text-rd-green',
    warning: 'border-rd-warning/20 text-rd-warning',
    primary: 'border-rd-primary/20 text-rd-primary'
  }[tone];
  const toneIcon = { green: '✓', warning: '⚠️', primary: '⏳' }[tone];
  const visible = expanded ? items : items.slice(0, 3);
  return (
    <section className={`self-start rounded-xl border bg-rd-card/40 p-3 ${toneClasses}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-black"><span aria-hidden="true">{toneIcon}</span>{title}</h3>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-rd-muted">{items.length}</span>
      </div>
      <div className="mt-2 grid gap-2">
        {visible.length ? visible.map(item => (
          <article key={item.id} className="rounded-lg border border-white/5 bg-black/20 px-2.5 py-2">
            <div className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold leading-5 text-rd-text">{item.title}</h4>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-rd-muted" title={item.reason}>{item.reason}</p>
                {item.at ? <span className="mt-1 block text-[10px] text-rd-muted">{formatDateTime(item.at)}</span> : null}
              </div>
            </div>
          </article>
        )) : <p className="rounded-lg border border-dashed border-white/10 px-2 py-3 text-[11px] text-rd-muted">{empty}</p>}
      </div>
      {items.length > 3 ? (
        <button type="button" onClick={() => setExpanded(value => !value)} className="mt-2 w-full rounded-lg px-2 py-1.5 text-[11px] font-bold text-rd-muted transition hover:bg-white/5 hover:text-rd-text">
          {expanded ? 'Mostrar menos' : `Mostrar mais ${items.length - 3}`}
        </button>
      ) : null}
    </section>
  );
}

function SummaryTile({ icon, label, value }: { icon: string; label: string; value: number | string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-rd-card/50 p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-black/25 text-lg" aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <strong className="block text-lg font-black leading-5">{value}</strong>
        <span className="block truncate text-[10px] font-bold uppercase tracking-wide text-rd-muted">{label}</span>
      </span>
    </div>
  );
}

export function TodayView({ onNavigate }: { onNavigate: (channel: ChannelId, context?: ChannelNavigationContext) => void }) {
  const { db, repos } = useDatabase();
  const { showToast } = useToast();
  const [busyCard, setBusyCard] = useState<string | null>(null);
  const [rules, setRules] = useState<LunarRules>(DEFAULT_LUNAR_RULES);

  useEffect(() => {
    let cancelled = false;
    db.meta.get('lunar.rules')
      .then(record => {
        if (!cancelled && record?.value) setRules(normaliseLunarRules(record.value as Partial<LunarRules>));
      })
      .catch(error => console.warn('Não foi possível ler as regras lunares.', error));
    return () => {
      cancelled = true;
    };
  }, [db]);

  const feed = useAsyncData(async () => {
    const now = new Date();
    const [wiki, hortas, canteiros, plantas, regas, adubacoes, actions, outboxPending] = await Promise.all([
      repos.wiki.listActive(1000),
      repos.hortas.listActive(100),
      repos.canteiros.listActive(5000),
      repos.plantas.listActive(5000),
      repos.eventosRega.listActive(5000),
      repos.eventosAdubacao.listActive(5000),
      repos.cardActions.readActions(),
      repos.outbox.countPending()
    ]);
    const agenda = buildLunarAgenda({ now, rules, wiki, hortas, canteiros, plantas });
    const cards = buildAdviceCards({
      now,
      lunar: agenda.astronomy,
      wiki,
      hortas,
      canteiros,
      plantas,
      regas,
      adubacoes,
      actions
    }).filter(card => card.kind === 'rega' || card.kind === 'adubacao');

    const canteiroToHorta = new Map(canteiros.map(canteiro => [canteiro.id, canteiro.hortaId]));
    const activePlants = plantas.filter(planta => planta.estado === 'ativa');
    const hortaById = new Map(hortas.map(horta => [horta.id, horta]));
    const hortaCards = hortas.map(horta => {
      const plants = activePlants.filter(planta => canteiroToHorta.get(planta.canteiroId) === horta.id);
      const hortaRegas = regas.filter(event => event.hortaId === horta.id).sort((left, right) => right.dataEvento.localeCompare(left.dataEvento));
      const hortaAdubacoes = adubacoes.filter(event => event.hortaId === horta.id).sort((left, right) => right.dataEvento.localeCompare(left.dataEvento));
      return {
        ...horta,
        plantasAtivas: plants.length,
        ultimaRega: hortaRegas[0]?.dataEvento ?? null,
        ultimaAdubacao: hortaAdubacoes[0]?.dataEvento ?? null
      };
    });

    const recentActivity = [
      ...regas.map(event => ({ id: `rega:${event.id}`, kind: 'rega' as const, hortaId: event.hortaId, date: event.dataEvento, title: 'Rega registada', detail: `${event.litros} L · ${METODO_REGA_LABELS[event.metodo]}${event.notas ? ` · 📝 ${event.notas}` : ''}` })),
      ...adubacoes.map(event => ({ id: `adubacao:${event.id}`, kind: 'adubacao' as const, hortaId: event.hortaId, date: event.dataEvento, title: 'Adubação registada', detail: `${event.produto} · ${event.quantidade} ${event.unidade}${event.notas ? ` · 📝 ${event.notas}` : ''}` }))
    ]
      .sort((left, right) => right.date.localeCompare(left.date))
      .slice(0, 6)
      .map(event => ({ ...event, hortaNome: hortaById.get(event.hortaId)?.nome ?? 'Horta' }));

    const inSeason = wiki.filter(plant => isMonthInWindow(plant.epocaSementeira, now) || isMonthInWindow(plant.epocaPlantacao, now));
    const wikiEmFoco = (inSeason.length ? inSeason : wiki).slice(0, 4).map(plant => ({
      plant,
      motivo: isMonthInWindow(plant.epocaSementeira, now)
        ? 'Época de sementeira'
        : isMonthInWindow(plant.epocaPlantacao, now)
          ? 'Época de plantação'
          : 'Ficha em destaque'
    }));

    return {
      now: now.toISOString(),
      agenda,
      cards,
      hortaCards,
      recentActivity,
      wikiEmFoco,
      counts: {
        hortas: hortas.length,
        plantas: activePlants.length,
        regas: regas.length,
        adubacoes: adubacoes.length,
        wiki: wiki.length,
        outbox: outboxPending
      }
    };
  }, [rules]);

  const agenda = feed.data?.agenda;
  const data = feed.data;

  async function changeRules(next: LunarRules): Promise<void> {
    setRules(next);
    try {
      await db.meta.put({ key: 'lunar.rules', value: next, updatedAt: nowIso() });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar as regras lunares.', 'error');
    }
  }

  async function completeCard(card: AdviceCard): Promise<void> {
    setBusyCard(card.key);
    try {
      if (card.kind === 'rega' && card.hortaId) {
        await repos.eventosRega.create({
          ...createBase(),
          hortaId: card.hortaId,
          canteiroId: card.canteiroId,
          plantaInstanciaId: card.plantaInstanciaId,
          dataEvento: nowIso(),
          litros: card.suggestedLiters ?? 1,
          metodo: 'regador',
          duracaoMin: null,
          notas: 'Ação rápida do Início'
        });
      } else if (card.kind === 'adubacao' && card.hortaId) {
        await repos.eventosAdubacao.create({
          ...createBase(),
          hortaId: card.hortaId,
          canteiroId: card.canteiroId,
          plantaInstanciaId: card.plantaInstanciaId,
          dataEvento: nowIso(),
          produto: card.suggestedProduct ?? 'Composto',
          quantidade: card.suggestedQuantity ?? 1,
          unidade: card.suggestedUnit ?? 'punhado',
          metodo: null,
          notas: 'Ação rápida do Início'
        });
      } else {
        await repos.cardActions.markDone(card.key, `Concluído: ${card.title}`);
      }
      haptic(12);
      showToast('Ação registada no dispositivo.', 'success');
      feed.reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível concluir a ação.', 'error');
    } finally {
      setBusyCard(null);
    }
  }

  async function postponeCard(card: AdviceCard): Promise<void> {
    setBusyCard(card.key);
    try {
      await repos.cardActions.snooze(card.key, card.kind === 'adubacao' ? 3 : 1, `Adiado: ${card.title}`);
      haptic(8);
      showToast('Card adiado.', 'success');
      feed.reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível adiar.', 'error');
    } finally {
      setBusyCard(null);
    }
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 20 ? 'Boa tarde' : 'Boa noite';

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">O teu painel local</p>
          <h2 className="mt-1 text-2xl font-black">Início</h2>
          <p className="mt-1 text-sm text-rd-muted">{greeting} · {new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
      </header>

      {feed.error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{feed.error.message}</div> : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <SummaryTile icon="🌿" label="Hortas" value={data?.counts.hortas ?? '…'} />
        <SummaryTile icon="🌱" label="Plantas ativas" value={data?.counts.plantas ?? '…'} />
        <SummaryTile icon="💧" label="Regas" value={data?.counts.regas ?? '…'} />
        <SummaryTile icon="🌾" label="Adubações" value={data?.counts.adubacoes ?? '…'} />
        <SummaryTile icon="📖" label="Fichas Wiki" value={data?.counts.wiki ?? '…'} />
        <SummaryTile icon="📤" label="Outbox" value={data?.counts.outbox ?? '…'} />
      </div>

      {feed.loading && !agenda ? <Skeleton className="h-64" /> : null}
      {agenda ? <LunarCompact astronomy={agenda.astronomy} workWindow={agenda.workWindow} onRulesChange={changeRules} /> : null}

      {agenda ? (
        <div className="grid items-start gap-3 xl:grid-cols-3">
          <AgendaColumn title="Fazer hoje" tone="green" items={agenda.fazerHoje} empty="Sem tarefas favoráveis registadas." />
          <AgendaColumn title="Evitar hoje" tone="warning" items={agenda.evitarHoje} empty="Sem restrições relevantes." />
          <AgendaColumn title="Próximas 72h" tone="primary" items={agenda.proximas72h} empty="Sem mudanças previstas." />
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-xl border border-white/10 bg-rd-card/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-black"><span aria-hidden="true">🌿</span>As tuas hortas</h3>
              <p className="mt-1 text-xs text-rd-muted">Estado rápido de cada espaço.</p>
            </div>
            <Button variant="ghost" onClick={() => onNavigate('hortas')}>Ver todas</Button>
          </div>
          <div className="mt-3 grid gap-2">
            {data?.hortaCards.length ? data.hortaCards.slice(0, 4).map(horta => (
              <button key={horta.id} type="button" onClick={() => onNavigate('hortas', { hortaId: horta.id })} className="group flex items-center gap-3 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-left transition hover:border-white/20 hover:bg-white/5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rd-green/10 text-xl" aria-hidden="true">🌿</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <strong className="truncate text-sm">{horta.nome}</strong>
                    <span className="text-[10px] text-rd-muted">{HORTA_TIPO_LABELS[horta.tipo]}</span>
                  </span>
                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-rd-muted">
                    <span>🌱 {horta.plantasAtivas}</span>
                    <span>💧 {horta.ultimaRega ? formatDate(horta.ultimaRega) : 'sem rega'}</span>
                    <span>🌾 {horta.ultimaAdubacao ? formatDate(horta.ultimaAdubacao) : 'sem adubação'}</span>
                  </span>
                </span>
                <span className="text-rd-muted transition group-hover:translate-x-0.5" aria-hidden="true">›</span>
              </button>
            )) : <p className="rounded-lg border border-dashed border-white/10 p-3 text-xs text-rd-muted">{feed.loading ? 'A carregar hortas…' : 'Ainda não há hortas. Cria a primeira em Hortas.'}</p>}
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-rd-card/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-black"><span aria-hidden="true">🕘</span>Atividade recente</h3>
              <p className="mt-1 text-xs text-rd-muted">Últimos registos de rega e adubação.</p>
            </div>
            <Button variant="ghost" onClick={() => onNavigate('hortas')}>Abrir</Button>
          </div>
          <div className="mt-3 grid gap-2">
            {data?.recentActivity.length ? data.recentActivity.map(event => (
              <div key={event.id} className="flex items-center gap-3 rounded-lg border border-white/5 bg-black/20 px-3 py-2">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-lg ${event.kind === 'rega' ? 'bg-rd-primary/10' : 'bg-rd-warning/10'}`} aria-hidden="true">{event.kind === 'rega' ? '💧' : '🌾'}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="truncate text-sm">{event.title}</strong>
                    <span className="shrink-0 text-[10px] text-rd-muted">{formatDateTime(event.date)}</span>
                  </div>
                  <p className="truncate text-xs text-rd-muted">{event.hortaNome} · {event.detail}</p>
                </div>
              </div>
            )) : <p className="rounded-lg border border-dashed border-white/10 p-3 text-xs text-rd-muted">{feed.loading ? 'A carregar atividade…' : 'Sem atividade recente.'}</p>}
          </div>
        </section>
      </div>

      <section>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-black"><span aria-hidden="true">📖</span>Wiki em foco</h3>
            <p className="mt-1 text-xs text-rd-muted">Fichas da época ou em destaque.</p>
          </div>
          <Button variant="ghost" onClick={() => onNavigate('wiki')}>Abrir Wiki</Button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {data?.wikiEmFoco.length ? data.wikiEmFoco.map(({ plant, motivo }) => (
            <button key={plant.id} type="button" onClick={() => onNavigate('wiki', { wikiQuery: plant.nomeComum })} className="group rounded-xl border border-white/10 bg-rd-card/50 p-3 text-left transition hover:border-white/20 hover:bg-white/5">
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-rd-primary/10 text-lg" aria-hidden="true">📖</span>
                <span className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[9px] font-bold text-rd-green">{motivo}</span>
              </div>
              <strong className="mt-2 block truncate text-sm">{plant.nomeComum}</strong>
              <span className="block truncate text-xs italic text-rd-muted">{plant.nomeCientifico || plant.familia || 'Planta'}</span>
            </button>
          )) : <p className="rounded-lg border border-dashed border-white/10 p-3 text-xs text-rd-muted">Sem fichas na Wiki.</p>}
        </div>
      </section>

      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-black">Tarefas da horta</h3>
          <p className="mt-1 text-sm text-rd-muted">Regas atrasadas e adubações pendentes.</p>
        </div>
        <span className="rounded-full bg-rd-primary/15 px-3 py-1 text-xs font-black text-rd-primary">{data?.cards.length ?? '…'}</span>
      </div>

      {feed.loading && !data ? <SkeletonList rows={2} /> : null}
      {data?.cards.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {data.cards.map(card => {
            const style = CARD_STYLES[card.kind];
            const busy = busyCard === card.key;
            return (
              <SwipeAction key={card.key} onSwipeLeft={() => postponeCard(card)} onSwipeRight={() => completeCard(card)}>
                <article className={`rounded-xl border bg-rd-card/60 p-4 ${style.border}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/25 text-xl" aria-hidden="true">{style.icon}</span>
                      <div className="min-w-0">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${style.badge}`}>{style.label}</span>
                        <h4 className="mt-1.5 font-bold leading-5">{card.title}</h4>
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold text-rd-muted">{card.priority}</span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-rd-muted">{card.reason}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button onClick={() => completeCard(card)} disabled={busy}>{busy ? 'A guardar…' : actionLabel(card)}</Button>
                    <Button variant="secondary" onClick={() => postponeCard(card)} disabled={busy}>Adiar {card.kind === 'adubacao' ? '3d' : '1d'}</Button>
                  </div>
                </article>
              </SwipeAction>
            );
          })}
        </div>
      ) : !feed.loading ? <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-rd-muted">Sem regas ou adubações pendentes.</p> : null}
    </section>
  );
}
