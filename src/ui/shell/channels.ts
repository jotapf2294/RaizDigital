export const CHANNELS = [
  { id: 'inicio', label: 'Início', icon: '☀️', subtitle: 'A tua fila rápida de trabalho' },
  { id: 'hortas', label: 'Hortas', icon: '🌿', subtitle: 'Espaços, canteiros e cultivos' },
  { id: 'wiki', label: 'Wiki', icon: '📖', subtitle: 'Referências de cultivo' },
  { id: 'caderno', label: 'Caderno', icon: '📚', subtitle: 'Notas e documentos locais' },
  { id: 'backup', label: 'Backup', icon: '💾', subtitle: 'Proteção e restauro dos dados' }
] as const;

export type ChannelId = (typeof CHANNELS)[number]['id'];

export interface ChannelNavigationContext {
  hortaId?: string | null;
  hortaName?: string;
  canteiroId?: string | null;
  wikiQuery?: string;
  cadernoQuery?: string;
}

export const MAIN_CHANNEL_IDS = ['inicio', 'hortas', 'wiki', 'caderno'] as const;
export type MainChannelId = (typeof MAIN_CHANNEL_IDS)[number];

export function getChannel(id: ChannelId) {
  return CHANNELS.find(channel => channel.id === id) ?? CHANNELS[0];
}

export function isMainChannel(id: ChannelId): id is MainChannelId {
  return (MAIN_CHANNEL_IDS as readonly string[]).includes(id);
}
