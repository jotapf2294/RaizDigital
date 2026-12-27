import {
  LUNAR_RULE_PRESETS,
  normaliseLunarRules,
  type LunarAstronomy,
  type LunarRules,
  type LunarWorkWindow
} from '@/domain/lunar';

export function LunarCompact({ astronomy, workWindow, onRulesChange }: {
  astronomy: LunarAstronomy;
  workWindow: LunarWorkWindow;
  onRulesChange?: (rules: LunarRules) => void;
}) {
  const rules = astronomy.rules;

  function update(patch: Partial<LunarRules>): void {
    onRulesChange?.(normaliseLunarRules({ ...rules, ...patch }));
  }

  return (
    <article className="rounded-xl border border-white/10 bg-rd-card/60 p-3">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/30 text-xl" aria-hidden="true">{astronomy.phase.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black">{astronomy.phase.name}</h3>
            <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase ${astronomy.trend === 'ascendente' ? 'bg-rd-green/15 text-rd-green' : astronomy.trend === 'descendente' ? 'bg-rd-warning/15 text-rd-warning' : 'bg-white/10 text-rd-muted'}`}>
              Lua {astronomy.trend}
            </span>
            <span className="text-[10px] text-rd-muted">Dia {astronomy.cycleDay} · {Math.round(astronomy.illumination * 100)}%</span>
            {astronomy.neutralWindow ? <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[8px] font-bold text-rd-muted">Neutra</span> : null}
            {astronomy.eclipseAlert ? <span className="rounded-full bg-rd-danger/15 px-1.5 py-0.5 text-[8px] font-bold text-red-300">Eclipse</span> : null}
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-rd-warning" style={{ width: `${Math.round(astronomy.illumination * 100)}%` }} />
          </div>
        </div>
      </div>

      <p className="mt-2 line-clamp-1 text-[11px] leading-5 text-rd-muted" title={workWindow.summary}>{workWindow.summary}</p>

      <details className="mt-2 border-t border-white/10 pt-1.5">
        <summary className="cursor-pointer text-[10px] font-bold text-rd-muted">Ajustar regras e ver detalhes</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-[9px] font-bold uppercase tracking-wide text-rd-muted">
            Regras
            <select className="min-h-9 rounded-lg border border-white/10 bg-black/30 px-2 text-[11px] font-normal normal-case tracking-normal text-rd-text" value={rules.tradition} onChange={event => update({ tradition: event.target.value as LunarRules['tradition'] })}>
              {Object.entries(LUNAR_RULE_PRESETS).map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-[9px] font-bold uppercase tracking-wide text-rd-muted">
            Margem nova/cheia (dias)
            <input className="min-h-9 rounded-lg border border-white/10 bg-black/30 px-2 text-[11px] font-normal text-rd-text" type="number" min="0" max="3" step="0.25" value={rules.marginDaysAroundSyzygy} onChange={event => update({ marginDaysAroundSyzygy: Number(event.target.value) })} />
          </label>
        </div>

        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <h4 className="text-[9px] font-black uppercase tracking-wide text-rd-green">Favorece</h4>
            <div className="mt-1 flex flex-wrap gap-1">{workWindow.favor.map(item => <span key={item} className="rounded-full bg-rd-green/10 px-1.5 py-0.5 text-[9px] font-bold text-rd-green">{item}</span>)}</div>
          </div>
          <div>
            <h4 className="text-[9px] font-black uppercase tracking-wide text-rd-warning">Evitar</h4>
            <div className="mt-1 flex flex-wrap gap-1">{workWindow.avoid.map(item => <span key={item} className="rounded-full bg-rd-warning/10 px-1.5 py-0.5 text-[9px] font-bold text-rd-warning">{item}</span>)}</div>
          </div>
        </div>

        <div className="mt-2 grid gap-0.5 text-[10px] text-rd-muted">
          <p>Próxima lua nova: {new Date(astronomy.nextNewMoon).toLocaleDateString('pt-PT')} · Próxima lua cheia: {new Date(astronomy.nextFullMoon).toLocaleDateString('pt-PT')}</p>
          <p>Nodo mais próximo: {astronomy.nearestNode} a {astronomy.nodeDistanceDegrees.toFixed(1)}°</p>
          {astronomy.neutralReason ? <p>{astronomy.neutralReason}</p> : null}
          {astronomy.eclipseAlert ? <p className="text-red-300">{astronomy.eclipseAlert.message}</p> : null}
        </div>
      </details>
    </article>
  );
}
