import type { Canteiro, EventoAdubacao, EventoRega, Horta, PlantaInstancia, WikiPlanta } from './entities';
import { lunarWorkWindow, type LunarInfo } from './lunar';
import { MONTHS, isMonthInWindow } from './season';
import { normaliseSearchText } from './search';

const DAY_MS = 86400000;

export type AdviceKind = 'wiki' | 'evitar' | 'rega' | 'adubacao';
export type AdviceAction = 'semear' | 'podar' | 'transplantar' | 'evitar' | 'regar' | 'adubar';

export interface AdviceCard {
  key: string;
  kind: AdviceKind;
  action: AdviceAction;
  title: string;
  reason: string;
  priority: number;
  hortaId: string | null;
  canteiroId: string | null;
  plantaInstanciaId: string | null;
  wikiPlantaId: string | null;
  suggestedLiters?: number;
  suggestedProduct?: string;
  suggestedQuantity?: number;
  suggestedUnit?: string;
}

export interface CardActionState {
  id: string;
  cardKey: string;
  status: 'done' | 'snoozed';
  until: string;
  updatedAt: string;
  reason?: string;
}

export interface MatchingInput {
  now: Date;
  lunar: LunarInfo;
  wiki: WikiPlanta[];
  hortas: Horta[];
  canteiros: Canteiro[];
  plantas: PlantaInstancia[];
  regas: EventoRega[];
  adubacoes: EventoAdubacao[];
  actions: Record<string, CardActionState>;
  maxWikiCards?: number;
}

function daysSince(value: string | null | undefined, now: Date): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  return Math.max(0, Math.floor((now.getTime() - timestamp) / DAY_MS));
}

function latest<T extends { dataEvento: string }>(records: T[]): T | null {
  return records.reduce<T | null>((current, record) => !current || record.dataEvento > current.dataEvento ? record : current, null);
}

function categoryMatches(category: string | null, terms: string[]): boolean {
  const text = normaliseSearchText(category ?? '');
  return terms.some(term => text.includes(normaliseSearchText(term)));
}

function roundLiters(value: number): number {
  return Math.max(1, Math.round(value * 10) / 10);
}

export function buildAdviceCards(input: MatchingInput): AdviceCard[] {
  const { now, lunar, wiki, hortas, canteiros, plantas, regas, adubacoes, actions } = input;
  const cards: AdviceCard[] = [];
  const activePlants = plantas.filter(planta => planta.estado === 'ativa');
  const canteiroById = new Map(canteiros.map(canteiro => [canteiro.id, canteiro]));
  const hortaById = new Map(hortas.map(horta => [horta.id, horta]));
  const plantsByWiki = new Map<string, PlantaInstancia[]>();
  activePlants.forEach(planta => {
    if (!planta.wikiPlantaId) return;
    const list = plantsByWiki.get(planta.wikiPlantaId) ?? [];
    list.push(planta);
    plantsByWiki.set(planta.wikiPlantaId, list);
  });

  const activePlantsByHorta = new Map<string, PlantaInstancia[]>();
  activePlants.forEach(planta => {
    const canteiro = canteiroById.get(planta.canteiroId);
    if (!canteiro) return;
    const list = activePlantsByHorta.get(canteiro.hortaId) ?? [];
    list.push(planta);
    activePlantsByHorta.set(canteiro.hortaId, list);
  });

  const phaseGroup = lunar.phase.group;
  const monthName = MONTHS[now.getMonth()];

  wiki.forEach(plant => {
    const linked = plantsByWiki.get(plant.id)?.[0] ?? null;
    const linkedCanteiro = linked ? canteiroById.get(linked.canteiroId) ?? null : null;
    const linkedHorta = linkedCanteiro ? hortaById.get(linkedCanteiro.hortaId) ?? null : null;
    const context = linkedHorta ? ` Já tens ${plant.nomeComum} em ${linkedHorta.nome}.` : '';
    const tagText = plant.tags.length ? ` Tags: ${plant.tags.join(', ')}.` : '';
    const rootCrop = plant.tags.some(tag => normaliseSearchText(tag).includes('raiz')) || categoryMatches(plant.categoria, ['raiz']);
    const leafCrop = plant.tags.some(tag => normaliseSearchText(tag).includes('folha')) || categoryMatches(plant.categoria, ['folha']);

    if (isMonthInWindow(plant.epocaSementeira, now)) {
      let favourable = phaseGroup === 'nova' || phaseGroup === 'crescente';
      if (rootCrop && phaseGroup === 'minguante') favourable = true;
      if (leafCrop && phaseGroup === 'minguante') favourable = false;
      cards.push({
        key: `wiki:semear:${plant.id}`,
        kind: favourable ? 'wiki' : 'evitar',
        action: favourable ? 'semear' : 'evitar',
        title: favourable ? `Semear ${plant.nomeComum}` : `Evitar semear ${plant.nomeComum} hoje`,
        reason: `É época de sementeira em ${monthName}. ${lunar.phase.name} ${favourable ? 'favorece a germinação' : 'não é a fase tradicional para semear'}.${plant.faseLunarSementeira ? ` A Wiki indica ${plant.faseLunarSementeira} para sementeira.` : ''} Categoria: ${plant.categoria ?? 'não indicada'}.${tagText}${context}`,
        priority: (favourable ? 84 : 48) + (linked ? 4 : 0),
        hortaId: linkedHorta?.id ?? null,
        canteiroId: linkedCanteiro?.id ?? null,
        plantaInstanciaId: linked?.id ?? null,
        wikiPlantaId: plant.id
      });
      return;
    }

    if (isMonthInWindow(plant.epocaPlantacao, now)) {
      const favourable = phaseGroup === 'minguante' || phaseGroup === 'nova';
      cards.push({
        key: `wiki:transplantar:${plant.id}`,
        kind: favourable ? 'wiki' : 'evitar',
        action: favourable ? 'transplantar' : 'evitar',
        title: favourable ? `Transplantar ${plant.nomeComum}` : `Evitar transplantar ${plant.nomeComum} hoje`,
        reason: `É época de plantação/transplante em ${monthName}. ${lunar.phase.name} ${favourable ? 'favorece o enraizamento' : 'desaconselha transplantes'}. Categoria: ${plant.categoria ?? 'não indicada'}.${tagText}${context}`,
        priority: (favourable ? 80 : 47) + (linked ? 4 : 0),
        hortaId: linkedHorta?.id ?? null,
        canteiroId: linkedCanteiro?.id ?? null,
        plantaInstanciaId: linked?.id ?? null,
        wikiPlantaId: plant.id
      });
      return;
    }

    if (linked && categoryMatches(plant.categoria, ['aromática', 'árvore', 'arbusto', 'medicinal'])) {
      const favourable = phaseGroup === 'minguante';
      cards.push({
        key: `wiki:podar:${plant.id}`,
        kind: favourable ? 'wiki' : 'evitar',
        action: favourable ? 'podar' : 'evitar',
        title: favourable ? `Podar ${plant.nomeComum}` : `Evitar podar ${plant.nomeComum}`,
        reason: `Categoria ${plant.categoria ?? 'não indicada'}; ${lunar.phase.name} ${favourable ? 'é a fase tradicional para poda' : 'desaconselha poda'}.${plant.faseLunarPoda ? ` A Wiki indica ${plant.faseLunarPoda} para poda.` : ''}${tagText}${context}`,
        priority: (favourable ? 66 : 46) + 4,
        hortaId: linkedHorta?.id ?? null,
        canteiroId: linkedCanteiro?.id ?? null,
        plantaInstanciaId: linked.id,
        wikiPlantaId: plant.id
      });
    }
  });

  const window = lunarWorkWindow(lunar);
  const wikiCategories = [...new Set(wiki.map(plant => plant.categoria).filter(Boolean))].slice(0, 4);
  cards.push({
    key: `evitar:fase:${lunar.date.slice(0, 10)}`,
    kind: 'evitar',
    action: 'evitar',
    title: `Evitar hoje: ${window.avoid.join(' · ')}`,
    reason: `${lunar.phase.name} · ${window.summary}${wikiCategories.length ? ` Wiki: ${wikiCategories.join(', ')}.` : ''}`,
    priority: 38,
    hortaId: null,
    canteiroId: null,
    plantaInstanciaId: null,
    wikiPlantaId: null
  });

  hortas.forEach(horta => {
    const plants = activePlantsByHorta.get(horta.id) ?? [];
    const hortaRegas = regas.filter(event => event.hortaId === horta.id);
    const lastRega = latest(hortaRegas);
    const regaDays = daysSince(lastRega?.dataEvento ?? horta.createdAt, now);
    if (regaDays !== null && regaDays >= 2) {
      const suggestedLiters = roundLiters(plants.length ? plants.length * 1.5 : (horta.areaM2 ?? 1) * 0.5);
      cards.push({
        key: `rega:${horta.id}`,
        kind: 'rega',
        action: 'regar',
        title: `${regaDays >= 4 ? 'Rega atrasada' : 'Regar'}: ${horta.nome}`,
        reason: `${lastRega ? `Última rega há ${regaDays} dia(s)` : 'Ainda não há rega registada'} · ${plants.length} planta(s) ativa(s) · sugestão ${suggestedLiters} L.`,
        priority: regaDays >= 4 ? 92 : 72,
        hortaId: horta.id,
        canteiroId: null,
        plantaInstanciaId: null,
        wikiPlantaId: null,
        suggestedLiters
      });
    }

    const hortaAdubacoes = adubacoes.filter(event => event.hortaId === horta.id);
    const lastAdubacao = latest(hortaAdubacoes);
    const adubacaoDays = daysSince(lastAdubacao?.dataEvento ?? horta.createdAt, now);
    if (adubacaoDays !== null && adubacaoDays >= 30) {
      cards.push({
        key: `adubacao:${horta.id}`,
        kind: 'adubacao',
        action: 'adubar',
        title: `Adubação pendente: ${horta.nome}`,
        reason: `${lastAdubacao ? `Sem adubação há ${adubacaoDays} dias` : 'Ainda não há adubação registada'} · ${horta.areaM2 ?? 1} m² · sugestão: composto.`,
        priority: adubacaoDays >= 45 ? 68 : 58,
        hortaId: horta.id,
        canteiroId: null,
        plantaInstanciaId: null,
        wikiPlantaId: null,
        suggestedProduct: 'Composto',
        suggestedQuantity: 1,
        suggestedUnit: 'punhado'
      });
    }
  });

  const visible = cards.filter(card => {
    const action = actions[card.key];
    if (!action) return true;
    const until = Date.parse(action.until);
    return !Number.isFinite(until) || until <= now.getTime();
  });
  const sorted = visible.sort((left, right) => right.priority - left.priority || left.key.localeCompare(right.key));
  const maxWikiCards = input.maxWikiCards ?? 6;
  let wikiCount = 0;
  let avoidCount = 0;
  return sorted.filter(card => {
    if (card.kind === 'evitar') {
      avoidCount += 1;
      return avoidCount <= 3;
    }
    if (card.kind !== 'wiki') return true;
    wikiCount += 1;
    return wikiCount <= maxWikiCards;
  });
}
