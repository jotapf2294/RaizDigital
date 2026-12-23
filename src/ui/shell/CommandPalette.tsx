import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { HORTA_TIPO_LABELS } from '@/domain/codes';
import type { CadernoDoc, Canteiro, Horta, WikiPlanta } from '@/domain/entities';
import { normaliseSearchText } from '@/domain/search';
import { useDatabase } from '../context/DatabaseContext';
import { HighlightedText } from '../components/HighlightedText';
import { Modal } from '../components/Modal';
import { Skeleton } from '../components/Skeleton';
import { haptic } from '../lib/haptic';
import type { ChannelId, ChannelNavigationContext } from './channels';

export type CommandQuickAction = 'rega' | 'backup' | 'nota';

interface SearchResults {
  hortas: Horta[];
  canteiros: Canteiro[];
  wiki: WikiPlanta[];
  docs: CadernoDoc[];
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  meta: string;
  icon: string;
  run: () => void;
}

const EMPTY_RESULTS: SearchResults = { hortas: [], canteiros: [], wiki: [], docs: [] };

const QUICK_ACTIONS: Array<{ id: CommandQuickAction; label: string; meta: string; icon: string }> = [
  { id: 'rega', label: 'Registar rega', meta: 'Abrir o formulário de rega em Hortas', icon: '💧' },
  { id: 'backup', label: 'Novo backup', meta: 'Abrir gestão de backups', icon: '💾' },
  { id: 'nota', label: 'Nova nota', meta: 'Criar documento no Caderno', icon: '📝' }
];

function matches(query: string, ...values: string[]): boolean {
  const needle = normaliseSearchText(query.trim());
  if (!needle) return true;
  return values.some(value => normaliseSearchText(value).includes(needle));
}

export function CommandPalette({ open, onOpen, onClose, onNavigate, onQuickAction }: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onNavigate: (channel: ChannelId, context?: ChannelNavigationContext) => void;
  onQuickAction: (action: CommandQuickAction) => void;
}) {
  const { repos } = useDatabase();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults(EMPTY_RESULTS);
      setActiveIndex(0);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const timeout = setTimeout(async () => {
      try {
        const [hortas, canteiros, wiki, docs] = await Promise.all([
          repos.hortas.searchByName(query, 6),
          repos.canteiros.searchByName(query, 6),
          query.trim() ? repos.wiki.search(query, 6) : repos.wiki.listActive(6),
          query.trim() ? repos.cadernoDocs.search(query, 6) : repos.cadernoDocs.listActive(6)
        ]);
        if (!cancelled) setResults({ hortas, canteiros, wiki, docs });
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'A pesquisa falhou.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 140);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [open, query, repos]);

  const items = useMemo<CommandItem[]>(() => {
    const quick = QUICK_ACTIONS
      .filter(action => matches(query, action.label, action.meta))
      .map(action => ({
        id: `quick:${action.id}`,
        group: 'Ações rápidas',
        label: action.label,
        meta: action.meta,
        icon: action.icon,
        run: () => onQuickAction(action.id)
      }));
    const hortas = results.hortas.map(horta => ({
      id: `horta:${horta.id}`,
      group: 'Hortas',
      label: horta.nome,
      meta: horta.localizacao || HORTA_TIPO_LABELS[horta.tipo],
      icon: '🌿',
      run: () => onNavigate('hortas', { hortaId: horta.id })
    }));
    const canteiros = results.canteiros.map(canteiro => ({
      id: `canteiro:${canteiro.id}`,
      group: 'Canteiros',
      label: canteiro.nome,
      meta: canteiro.codigo ? `Código ${canteiro.codigo}` : 'Canteiro',
      icon: '🪴',
      run: () => onNavigate('hortas', { hortaId: canteiro.hortaId, canteiroId: canteiro.id })
    }));
    const wiki = results.wiki.map(plant => ({
      id: `wiki:${plant.id}`,
      group: 'Wiki',
      label: plant.nomeComum,
      meta: plant.nomeCientifico || plant.familia || 'Planta',
      icon: '📖',
      run: () => onNavigate('wiki', { wikiQuery: plant.nomeComum })
    }));
    const docs = results.docs.map(doc => ({
      id: `doc:${doc.id}`,
      group: 'Caderno',
      label: doc.titulo,
      meta: doc.tags.join(' · ') || 'Documento',
      icon: '📚',
      run: () => onNavigate('caderno', { cadernoQuery: doc.titulo })
    }));
    return [...quick, ...hortas, ...canteiros, ...wiki, ...docs];
  }, [query, results, onNavigate, onQuickAction]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    setActiveIndex(index => Math.min(index, Math.max(0, items.length - 1)));
  }, [items.length]);

  useEffect(() => {
    if (!open) return;
    document.getElementById(`command-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  function execute(item: CommandItem): void {
    haptic(8);
    item.run();
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(index => items.length ? (index + 1) % items.length : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(index => items.length ? (index - 1 + items.length) % items.length : 0);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[activeIndex];
      if (item) execute(item);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  }

  const groups = [...new Set(items.map(item => item.group))];

  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-left text-sm text-rd-muted transition hover:bg-white/10 hover:text-rd-text"
        aria-label="Abrir Command Palette"
      >
        <span aria-hidden="true">🔎</span>
        <span className="hidden sm:inline">Comandos e pesquisa…</span>
        <kbd className="ml-auto hidden rounded border border-white/10 bg-black/30 px-1.5 py-0.5 text-[10px] font-bold sm:inline">Ctrl/⌘ K</kbd>
      </button>

      <Modal open={open} title="Command Palette" onClose={onClose}>
        <div className="grid gap-3">
          <input
            className="min-h-12 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-rd-text outline-none transition placeholder:text-rd-muted/60 focus:border-rd-primary"
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Saltar para horta, canteiro, planta, documento ou ação…"
            autoFocus
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls="command-results"
            aria-autocomplete="list"
            aria-activedescendant={items.length ? `command-option-${activeIndex}` : undefined}
          />

          {loading ? <div className="grid gap-2"><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div> : null}
          {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 p-3 text-sm text-red-200">{error}</p> : null}
          {!loading && !items.length && !error ? <p className="rounded-lg border border-dashed border-white/10 p-4 text-sm text-rd-muted">Sem resultados para “{query.trim()}”.</p> : null}

          <div id="command-results" role="listbox" aria-label="Resultados de comandos" className="grid max-h-[55vh] gap-3 overflow-y-auto">
            {groups.map(group => (
              <section key={group}>
                <h3 className="mb-1 px-1 text-[10px] font-black uppercase tracking-[0.16em] text-rd-muted">{group}</h3>
                <div className="grid gap-0.5">
                  {items.map((item, index) => item.group === group ? (
                    <button
                      key={item.id}
                      id={`command-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => execute(item)}
                      className={`flex min-h-12 items-center gap-3 rounded-lg px-2 text-left transition ${index === activeIndex ? 'bg-rd-primary/15 text-rd-text' : 'text-rd-muted hover:bg-white/5 hover:text-rd-text'}`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-black/25" aria-hidden="true">{item.icon}</span>
                      <span className="min-w-0 flex-1">
                        <HighlightedText text={item.label} query={query} className="block truncate text-sm font-semibold" />
                        <span className="block truncate text-[11px] text-rd-muted">{item.meta}</span>
                      </span>
                      <span className="text-[10px] text-rd-muted">↵</span>
                    </button>
                  ) : null)}
                </div>
              </section>
            ))}
          </div>
          <p className="text-center text-[10px] text-rd-muted">↑↓ navegar · Enter abrir · Esc fechar</p>
        </div>
      </Modal>
    </>
  );
}
