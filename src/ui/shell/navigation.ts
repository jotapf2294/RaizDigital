import type { ChannelId, ChannelNavigationContext } from './channels';

export interface NavigationEntry {
  channel: ChannelId;
  hortaId: string | null;
  canteiroId: string | null;
  wikiQuery: string;
  cadernoQuery: string;
}

export interface NavigationHistory {
  entries: NavigationEntry[];
  index: number;
}

export type NavigationAction =
  | { type: 'navigate'; channel: ChannelId; context?: ChannelNavigationContext }
  | { type: 'back' }
  | { type: 'forward' };

const MAX_HISTORY = 50;

export const INITIAL_NAVIGATION: NavigationHistory = {
  entries: [{ channel: 'inicio', hortaId: null, canteiroId: null, wikiQuery: '', cadernoQuery: '' }],
  index: 0
};

export function currentNavigation(state: NavigationHistory): NavigationEntry {
  return state.entries[state.index] ?? state.entries[0];
}

function sameEntry(left: NavigationEntry, right: NavigationEntry): boolean {
  return left.channel === right.channel
    && left.hortaId === right.hortaId
    && left.canteiroId === right.canteiroId
    && left.wikiQuery === right.wikiQuery
    && left.cadernoQuery === right.cadernoQuery;
}

export function navigationReducer(state: NavigationHistory, action: NavigationAction): NavigationHistory {
  if (action.type === 'back') return state.index > 0 ? { ...state, index: state.index - 1 } : state;
  if (action.type === 'forward') return state.index < state.entries.length - 1 ? { ...state, index: state.index + 1 } : state;

  const current = currentNavigation(state);
  const next: NavigationEntry = {
    channel: action.channel,
    hortaId: action.channel === 'hortas' ? current.hortaId : null,
    canteiroId: action.channel === 'hortas' ? current.canteiroId : null,
    wikiQuery: action.channel === 'wiki' ? current.wikiQuery : '',
    cadernoQuery: action.channel === 'caderno' ? current.cadernoQuery : ''
  };
  if (action.context?.hortaId !== undefined) {
    next.hortaId = action.context.hortaId;
    if (action.context.canteiroId === undefined) next.canteiroId = null;
  }
  if (action.context?.canteiroId !== undefined) next.canteiroId = action.context.canteiroId;
  if (action.context?.wikiQuery !== undefined) next.wikiQuery = action.context.wikiQuery;
  if (action.context?.cadernoQuery !== undefined) next.cadernoQuery = action.context.cadernoQuery;

  if (sameEntry(current, next)) return state;
  const entries = [...state.entries.slice(0, state.index + 1), next].slice(-MAX_HISTORY);
  return { entries, index: entries.length - 1 };
}
