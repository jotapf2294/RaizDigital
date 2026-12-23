import {
  LUNAR_RULE_PRESETS,
  normaliseLunarRules,
  type LunarAstronomy,
  type LunarRules,
  type LunarWorkWindow
} from '@/domain/lunar';
import type { LunarAgendaItem } from '@/domain/lunar-agenda';

export function LunarCompact({ astronomy, workWindow, next72h = [], onRulesChange }: {
  astronomy: LunarAstronomy;
  workWindow: LunarWorkWindow;
  next72h?: LunarAgendaItem[];
  onRulesChange?: (rules: LunarRules) => void;
}) {
  const rules = astronomy.rules;

  function update(patch: Partial<LunarRules>): void {
    onRulesChange?.(normaliseLunarRules({ ...rules, ...patch }));
  }

  return (
    <article className="rounded-2xl border border-white/10 bg-rd-card/70 p-4">
      <div className="flex items-start gap-3">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-black/30 text-3xl" aria-hidden="true">{astronomy.phase.icon}</div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-rd-muted">Calendário lunar local</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black">{astronomy.phase.name}</h3>
            <span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${astronomy.trend === 'ascendente' ? 'bg-rd-green/15 text-rd-green' : astronomy.trend === 'descendente' ? 'bg-rd-warning/15 text-rd-warning' : 'bg-white/10 text-rd-muted'}`}>
              Lua {astronomy.trend}
            </span>
          </div>
          <p className="mt-1 text-xs text-rd-muted">Dia {astronomy.cycleDay} · {Math.round(astronomy.illumination * 100)}% iluminada · nodo {astronomy.nearestNode} a {astronomy.nodeDistanceDegrees.toFixed(1)}°</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-rd-warning" style={{ width: `${Math.round(astronomy.illumination * 100)}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {astronomy.neutralWindow ? <span className="rounded-full bg-rd-warning/15 px-2 py-1 text-[10px] font-bold text-rd-warning">Janela neutra</span> : null}
        {astronomy.eclipseAlert ? <span className="rounded-full bg-rd-danger/15 px-2 py-1 text-[10px] font-bold text-red-300">Alerta de eclipse</span> : null}
        <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] font-bold text-rd-muted">{rules.tradition === 'biodinamica' ? 'Biodinâmica' : 'Tradição popular'}</span>
      </div>

      {astronomy.neutralReason || astronomy.eclipseAlert ? (
        <p className="mt-2 rounded-lg bg-black/25 px-2.5 py-2 text-[11px] leading-5 text-rd-muted">
          {astronomy.eclipseAlert?.message ?? astronomy.neutralReason}
        </p>
      ) : null}

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-[10px] font-bold uppercase tracking-wide text-rd-muted">
          Regras
          <select className="min-h-10 rounded-lg border border-white/10 bg-black/30 px-2 text-xs font-normal normal-case tracking-normal text-rd-text" value={rules.tradition} onChange={event => update({ tradition: event.target.value as LunarRules['tradition'] })}>
            {Object.entries(LUNAR_RULE_PRESETS).map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-[10px] font-bold uppercase tracking-wide text-rd-muted">
          Margem nova/cheia (dias)
          <input
            className="min-h-10 rounded-lg border border-white/10 bg-black/30 px-2 text-xs font-normal text-rd-text"
            type="number"
            min="0"
            max="3"
            step="0.25"
            value={rules.marginDaysAroundSyzygy}
            onChange={event => update({ marginDaysAroundSyzygy: Number(event.target.value) })}
          />
        </label>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <h4 className="text-[10px] font-black uppercase tracking-wide text-rd-green">Favorece</h4>
          <div className="mt-1 flex flex-wrap gap-1">{workWindow.favor.slice(0, 5).map(item => <span key={item} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{item}</span>)}</div>
        </div>
        <div>
          <h4 className="text-[10px] font-black uppercase tracking-wide text-rd-warning">Evitar</h4>
          <div className="mt-1 flex flex-wrap gap-1">{workWindow.avoid.slice(0, 5).map(item => <span key={item} className="rounded-full bg-rd-warning/10 px-2 py-0.5 text-[10px] font-bold text-rd-warning">{item}</span>)}</div>
        </div>
      </div>

      {next72h.length ? (
        <div className="mt-3 border-t border-white/10 pt-2">
          <h4 className="text-[10px] font-black uppercase tracking-wide text-rd-muted">Próximas 72h</h4>
          <ul className="mt-1 grid gap-1">
            {next72h.slice(0, 3).map(item => (
              <li key={item.id} className="rounded-lg bg-black/20 px-2 py-1.5 text-[11px]">
                <strong className="block text-rd-text">{item.title}</strong>
                <span className="line-clamp-2 text-rd-muted">{item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
