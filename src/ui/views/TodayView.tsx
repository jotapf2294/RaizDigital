import { useEffect, useState } from 'react';
import { buildAdviceCards, type AdviceCard } from '@/domain/advice';
import { createBase } from '@/domain/base';
import { buildLunarAgenda, type LunarAgendaItem } from '@/domain/lunar-agenda';
import { DEFAULT_LUNAR_RULES, normaliseLunarRules, type LunarRules } from '@/domain/lunar';
import { nowIso } from '@/domain/time';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatDateTime } from '../lib/format';
import { haptic } from '../lib/haptic';
import { Button } from '../components/Button';
import { LunarCompact } from '../components/LunarCompact';
import { Skeleton, SkeletonList } from '../components/Skeleton';
import { SwipeAction } from '../components/SwipeAction';
import { useToast } from '../components/Toast';
import type { ChannelId } from '../shell/channels';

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
  const toneClasses = {
    green: 'border-rd-green/20 text-rd-green',
    warning: 'border-rd-warning/20 text-rd-warning',
    primary: 'border-rd-primary/20 text-rd-primary'
  }[tone];
  return (
    <section className={`rounded-xl border bg-rd-card/40 p-3 ${toneClasses}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black">{title}</h3>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-rd-muted">{items.length}</span>
      </div>
      <div className="mt-2 grid gap-2">
        {items.length ? items.slice(0, 6).map(item => (
          <article key={item.id} className="rounded-lg border border-white/5 bg-black/20 p-2.5">
            <h4 className="text-xs font-bold leading-5 text-rd-text">{item.title}</h4>
            <p className="mt-1 text-[11px] leading-5 text-rd-muted">{item.reason}</p>
            {item.at ? <span className="mt-1 block text-[10px] text-rd-muted">{formatDateTime(item.at)}</span> : null}
          </article>
        )) : <p className="rounded-lg border border-dashed border-white/10 px-2 py-3 text-[11px] text-rd-muted">{empty}</p>}
      </div>
    </section>
  );
}

export function TodayView({ onNavigate }: { onNavigate: (channel: ChannelId) => void }) {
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
    const [wiki, hortas, canteiros, plantas, regas, adubacoes, actions] = await Promise.all([
      repos.wiki.listActive(1000),
      repos.hortas.listActive(100),
      repos.canteiros.listActive(5000),
      repos.plantas.listActive(5000),
      repos.eventosRega.listActive(5000),
      repos.eventosAdubacao.listActive(5000),
      repos.cardActions.readActions()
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
    return { now: now.toISOString(), agenda, cards };
  }, [rules]);

  const agenda = feed.data?.agenda;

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

  return (
    <section className="mx-auto grid max-w-6xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">A tua horta, ao teu ritmo</p>
          <h2 className="mt-1 text-2xl font-black">Início</h2>
          <p className="mt-1 text-sm text-rd-muted">{new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => onNavigate('hortas')}>Abrir Hortas</Button>
          <Button onClick={() => onNavigate('backup')}>Proteger dados</Button>
        </div>
      </header>

      {feed.error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{feed.error.message}</div> : null}

      {feed.loading && !agenda ? <Skeleton className="h-64" /> : null}
      {agenda ? <LunarCompact astronomy={agenda.astronomy} workWindow={agenda.workWindow} onRulesChange={changeRules} /> : null}

      {agenda ? (
        <div className="grid gap-3 xl:grid-cols-3">
          <AgendaColumn title="Fazer hoje" tone="green" items={agenda.fazerHoje} empty="Sem tarefas favoráveis registadas." />
          <AgendaColumn title="Evitar hoje" tone="warning" items={agenda.evitarHoje} empty="Sem restrições relevantes." />
          <AgendaColumn title="Próximas 72h" tone="primary" items={agenda.proximas72h} empty="Sem mudanças previstas." />
        </div>
      ) : null}

      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-black">Ações da horta</h3>
          <p className="mt-1 text-sm text-rd-muted">Regas atrasadas e adubações pendentes.</p>
        </div>
        <span className="rounded-full bg-rd-primary/15 px-3 py-1 text-xs font-black text-rd-primary">{feed.data?.cards.length ?? '…'}</span>
      </div>

      {feed.loading && !feed.data ? <SkeletonList rows={2} /> : null}
      {feed.data?.cards.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {feed.data.cards.map(card => {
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
