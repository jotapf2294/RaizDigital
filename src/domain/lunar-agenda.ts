import type { Canteiro, Horta, PlantaInstancia, WikiPlanta } from './entities';
import { lunarAstronomy, lunarWorkWindow, type LunarAstronomy, type LunarGroup, type LunarRules, type LunarWorkWindow } from './lunar';
import { isMonthInWindow, MONTHS } from './season';
import { normaliseSearchText } from './search';

export type LunarAgendaBucket = 'fazer' | 'evitar' | 'proximas';
export type LunarAgendaAction = 'semear' | 'transplantar' | 'podar';

export interface LunarAgendaItem {
  id: string;
  bucket: LunarAgendaBucket;
  title: string;
  reason: string;
  priority: number;
  at: string | null;
  wikiPlantaId: string | null;
  hortaId: string | null;
  plantaInstanciaId: string | null;
}

export interface LunarAgendaInput {
  now: Date;
  rules?: Partial<LunarRules>;
  wiki: WikiPlanta[];
  hortas: Horta[];
  canteiros: Canteiro[];
  plantas: PlantaInstancia[];
}

export interface LunarAgenda {
  astronomy: LunarAstronomy;
  workWindow: LunarWorkWindow;
  items: LunarAgendaItem[];
  fazerHoje: LunarAgendaItem[];
  evitarHoje: LunarAgendaItem[];
  proximas72h: LunarAgendaItem[];
}

const ACTION_LABELS: Record<LunarAgendaAction, string> = {
  semear: 'Semear',
  transplantar: 'Transplantar',
  podar: 'Podar'
};

function preferredGroup(value: string | null | undefined): LunarGroup | null {
  const text = normaliseSearchText(value ?? '');
  if (/\bminguante\b/.test(text)) return 'minguante';
  if (/\bcheia\b/.test(text)) return 'cheia';
  if (/\bcrescente\b/.test(text)) return 'crescente';
  if (/\bnova\b/.test(text)) return 'nova';
  return null;
}

function phaseFavours(action: LunarAgendaAction, astronomy: LunarAstronomy): boolean {
  const group = astronomy.phase.group;
  if (action === 'podar') return group === 'minguante' || astronomy.trend === 'descendente';
  if (action === 'transplantar') return group === 'crescente' || group === 'minguante' || astronomy.trend === 'ascendente';
  return group === 'nova' || group === 'crescente' || astronomy.trend === 'ascendente';
}

function relevantAction(plant: WikiPlanta, linked: PlantaInstancia | null, date: Date): LunarAgendaAction | null {
  if (isMonthInWindow(plant.epocaSementeira, date)) return 'semear';
  if (isMonthInWindow(plant.epocaPlantacao, date)) return 'transplantar';
  const category = normaliseSearchText(plant.categoria ?? '');
  if (linked && /(aromatic|arvore|arbusto|medicinal)/.test(category)) return 'podar';
  return null;
}

function uniqueById(items: LunarAgendaItem[]): LunarAgendaItem[] {
  return [...new Map(items.map(item => [item.id, item])).values()];
}

export function buildLunarAgenda(input: LunarAgendaInput): LunarAgenda {
  const astronomy = lunarAstronomy(input.now, input.rules);
  const workWindow = lunarWorkWindow(astronomy, input.rules);
  const monthName = MONTHS[input.now.getMonth()];
  const canteiroById = new Map(input.canteiros.map(canteiro => [canteiro.id, canteiro]));
  const hortaById = new Map(input.hortas.map(horta => [horta.id, horta]));
  const activePlants = input.plantas.filter(planta => planta.estado === 'ativa');
  const plantsByWiki = new Map<string, PlantaInstancia[]>();
  const activeByHorta = new Map<string, PlantaInstancia[]>();

  activePlants.forEach(planta => {
    if (planta.wikiPlantaId) {
      const list = plantsByWiki.get(planta.wikiPlantaId) ?? [];
      list.push(planta);
      plantsByWiki.set(planta.wikiPlantaId, list);
    }
    const canteiro = canteiroById.get(planta.canteiroId);
    if (canteiro) {
      const list = activeByHorta.get(canteiro.hortaId) ?? [];
      list.push(planta);
      activeByHorta.set(canteiro.hortaId, list);
    }
  });

  const items: LunarAgendaItem[] = [];
  input.wiki.forEach(plant => {
    const linked = plantsByWiki.get(plant.id)?.[0] ?? null;
    const canteiro = linked ? canteiroById.get(linked.canteiroId) ?? null : null;
    const horta = canteiro ? hortaById.get(canteiro.hortaId) ?? null : null;
    const action = relevantAction(plant, linked, input.now);
    if (!action) return;

    const preference = action === 'semear' ? plant.faseLunarSementeira : action === 'podar' ? plant.faseLunarPoda : null;
    const preferred = preferredGroup(preference);
    const favourable = preferred ? preferred === astronomy.phase.group : phaseFavours(action, astronomy);
    const when = action === 'podar'
      ? `Categoria ${plant.categoria ?? 'não indicada'}`
      : `${monthName} está na janela de ${action === 'semear' ? 'sementeira' : 'plantação'}`;
    const context = horta ? ` Já tens ${plant.nomeComum} em ${horta.nome}.` : '';
    const phaseText = preferred
      ? `A Wiki indica ${preference} para ${action === 'semear' ? 'sementeira' : 'poda'}.`
      : `A regra ${astronomy.rules.tradition === 'biodinamica' ? 'biodinâmica' : 'popular'} ${favourable ? 'favorece' : 'desaconselha'} ${ACTION_LABELS[action].toLocaleLowerCase('pt-PT')}.`;

    items.push({
      id: `wiki:${action}:${plant.id}`,
      bucket: favourable ? 'fazer' : 'evitar',
      title: `${favourable ? ACTION_LABELS[action] : `Evitar ${ACTION_LABELS[action].toLocaleLowerCase('pt-PT')}`} ${plant.nomeComum}`,
      reason: `${when}. ${astronomy.phase.name} · Lua ${astronomy.trend}. ${phaseText}${plant.tags.length ? ` Tags: ${plant.tags.join(', ')}.` : ''}${context}`,
      priority: (favourable ? action === 'semear' ? 82 : action === 'transplantar' ? 76 : 64 : 48) + (horta ? 4 : 0),
      at: null,
      wikiPlantaId: plant.id,
      hortaId: horta?.id ?? null,
      plantaInstanciaId: linked?.id ?? null
    });
  });

  input.hortas.forEach(horta => {
    const active = activeByHorta.get(horta.id) ?? [];
    if (!active.length) return;
    const title = astronomy.trend === 'descendente'
      ? `Trabalhar solo e raízes: ${horta.nome}`
      : astronomy.trend === 'ascendente'
        ? `Inspecionar folhas e tutores: ${horta.nome}`
        : `Observar: ${horta.nome}`;
    items.push({
      id: `horta:${astronomy.date.slice(0, 10)}:${horta.id}`,
      bucket: 'fazer',
      title,
      reason: `${astronomy.phase.name} · Lua ${astronomy.trend} · ${active.length} planta(s) ativa(s) nesta horta.`,
      priority: 58,
      at: null,
      wikiPlantaId: null,
      hortaId: horta.id,
      plantaInstanciaId: null
    });
  });

  if (astronomy.neutralWindow) {
    items.push({
      id: `neutral:${astronomy.date.slice(0, 10)}`,
      bucket: 'evitar',
      title: 'Evitar decisões sensíveis',
      reason: astronomy.neutralReason ?? 'Janela lunar neutra.',
      priority: 46,
      at: null,
      wikiPlantaId: null,
      hortaId: null,
      plantaInstanciaId: null
    });
  }

  if (astronomy.eclipseAlert) {
    items.push({
      id: `eclipse:${astronomy.eclipseAlert.date.slice(0, 10)}`,
      bucket: 'evitar',
      title: 'Evitar trabalho delicado',
      reason: astronomy.eclipseAlert.message,
      priority: 72,
      at: null,
      wikiPlantaId: null,
      hortaId: null,
      plantaInstanciaId: null
    });
  }

  const fazerHoje = uniqueById(items.filter(item => item.bucket === 'fazer')).sort((left, right) => right.priority - left.priority).slice(0, 8);
  const evitarHoje = uniqueById(items.filter(item => item.bucket === 'evitar')).sort((left, right) => right.priority - left.priority).slice(0, 8);

  const proximas72h: LunarAgendaItem[] = [];
  const seenChanges = new Set<string>();
  const seenEclipses = new Set<string>();
  let previousPhase = astronomy.phase.key;
  let previousTrend = astronomy.trend;
  for (let hours = 6; hours <= 72; hours += 6) {
    const date = new Date(input.now.getTime() + hours * 3600000);
    const future = lunarAstronomy(date, input.rules);
    if (future.phase.key !== previousPhase || future.trend !== previousTrend) {
      const changeKey = `${future.phase.key}:${future.trend}`;
      if (!seenChanges.has(changeKey)) {
        seenChanges.add(changeKey);
        const futureWindow = lunarWorkWindow(future, input.rules);
        proximas72h.push({
          id: `mudanca:${changeKey}`,
          bucket: 'proximas',
          title: `Em ${hours}h: ${future.phase.name} · Lua ${future.trend}`,
          reason: futureWindow.summary,
          priority: 60,
          at: future.date,
          wikiPlantaId: null,
          hortaId: null,
          plantaInstanciaId: null
        });
      }
      previousPhase = future.phase.key;
      previousTrend = future.trend;
    }
    if (future.eclipseAlert && !seenEclipses.has(future.eclipseAlert.kind)) {
      seenEclipses.add(future.eclipseAlert.kind);
      proximas72h.push({
        id: `eclipse:${future.eclipseAlert.kind}`,
        bucket: 'proximas',
        title: `Em ${hours}h: alerta de eclipse`,
        reason: future.eclipseAlert.message,
        priority: 80,
        at: future.date,
        wikiPlantaId: null,
        hortaId: null,
        plantaInstanciaId: null
      });
    }
  }

  const upcomingGroups = new Set<LunarGroup>();
  for (let hours = 0; hours <= 72; hours += 6) {
    upcomingGroups.add(lunarAstronomy(new Date(input.now.getTime() + hours * 3600000), input.rules).phase.group);
  }
  input.wiki.forEach(plant => {
    const group = preferredGroup(plant.faseLunarSementeira);
    if (!group || !upcomingGroups.has(group) || group === astronomy.phase.group) return;
    proximas72h.push({
      id: `preparar:${plant.id}:${group}`,
      bucket: 'proximas',
      title: `Preparar ${plant.nomeComum}`,
      reason: `A Wiki indica ${plant.faseLunarSementeira} para sementeira; essa fase entra nas próximas 72h.`,
      priority: 55,
      at: null,
      wikiPlantaId: plant.id,
      hortaId: null,
      plantaInstanciaId: null
    });
  });

  return {
    astronomy,
    workWindow,
    items,
    fazerHoje,
    evitarHoje,
    proximas72h: uniqueById(proximas72h).sort((left, right) => right.priority - left.priority || String(left.at ?? '').localeCompare(String(right.at ?? ''))).slice(0, 12)
  };
}
