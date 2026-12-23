import { describe, expect, it } from 'vitest';
import { currentNavigation, INITIAL_NAVIGATION, navigationReducer } from '@/ui/shell/navigation';

describe('histórico de navegação do shell', () => {
  it('avança, volta e avança novamente entre estados', () => {
    const hortas = navigationReducer(INITIAL_NAVIGATION, { type: 'navigate', channel: 'hortas', context: { hortaId: 'h1', canteiroId: 'c1' } });
    expect(currentNavigation(hortas)).toMatchObject({ channel: 'hortas', hortaId: 'h1', canteiroId: 'c1' });

    const wiki = navigationReducer(hortas, { type: 'navigate', channel: 'wiki', context: { wikiQuery: 'Tomate' } });
    expect(currentNavigation(wiki)).toMatchObject({ channel: 'wiki', wikiQuery: 'Tomate', hortaId: null });

    const back = navigationReducer(wiki, { type: 'back' });
    expect(currentNavigation(back)).toMatchObject({ channel: 'hortas', hortaId: 'h1', canteiroId: 'c1' });

    const forward = navigationReducer(back, { type: 'forward' });
    expect(currentNavigation(forward)).toMatchObject({ channel: 'wiki', wikiQuery: 'Tomate' });
  });

  it('trunca o ramo forward quando há nova navegação', () => {
    const hortas = navigationReducer(INITIAL_NAVIGATION, { type: 'navigate', channel: 'hortas' });
    const wiki = navigationReducer(hortas, { type: 'navigate', channel: 'wiki' });
    const back = navigationReducer(wiki, { type: 'back' });
    const caderno = navigationReducer(back, { type: 'navigate', channel: 'caderno' });
    expect(caderno.index).toBe(2);
    expect(currentNavigation(caderno).channel).toBe('caderno');
    expect(navigationReducer(caderno, { type: 'forward' })).toBe(caderno);
  });

  it('não cria entrada quando o estado é igual', () => {
    const first = navigationReducer(INITIAL_NAVIGATION, { type: 'navigate', channel: 'inicio' });
    expect(first).toBe(INITIAL_NAVIGATION);
  });
});
