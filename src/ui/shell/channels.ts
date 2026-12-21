export const CHANNELS = [
  { id: 'hoje', label: 'Hoje', icon: '☀️', subtitle: 'A tua fila rápida de trabalho', group: 'Horta' },
  { id: 'hortas', label: 'Hortas', icon: '🌿', subtitle: 'Hortas, canteiros e cultivos', group: 'Horta' },
  { id: 'wiki', label: 'Wiki botânica', icon: '📖', subtitle: 'Referências de cultivo', group: 'Conhecimento' },
  { id: 'caderno', label: 'Caderno', icon: '📚', subtitle: 'Notas e documentos locais', group: 'Conhecimento' },
  { id: 'backup', label: 'Backup', icon: '💾', subtitle: 'Proteção e restauro dos dados', group: 'Sistema' }
] as const;

export type ChannelId = (typeof CHANNELS)[number]['id'];

export function getChannel(id: ChannelId) {
  return CHANNELS.find(channel => channel.id === id) ?? CHANNELS[0];
}
