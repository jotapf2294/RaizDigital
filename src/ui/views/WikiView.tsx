import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { WikiPlanta } from '@/domain/entities';
import { exportWikiCsv, exportWikiJson, importWikiCsv, importWikiJson, uniqueWikiIds } from '@/domain/wiki-transfer';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatDate } from '../lib/format';
import { haptic } from '../lib/haptic';
import { PAGE_SIZE_OPTIONS, pageNumbers } from '../lib/pagination';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { HighlightedText } from '../components/HighlightedText';
import { Modal } from '../components/Modal';
import { RevisionHistory } from '../components/RevisionHistory';
import { SkeletonList } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { WikiForm } from './wiki/WikiForm';

function download(fileName: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wikiIcon(category: string | null | undefined): string {
  const value = (category ?? '').toLocaleLowerCase('pt-PT');
  if (/citrino/.test(value)) return '🍋';
  if (/frute|árvore|arvore/.test(value)) return '🌳';
  if (/arbusto/.test(value)) return '🌿';
  if (/aromát|aromat/.test(value)) return '🌿';
  if (/medicinal/.test(value)) return '🌼';
  if (/cobertura|leguminosa/.test(value)) return '🍀';
  if (/trepadeira/.test(value)) return '🌱';
  if (/fungo/.test(value)) return '🍄';
  if (/hortícola|horticola/.test(value)) return '🥬';
  return '📖';
}

function Detail({ label, value }: { label: string; value: string | number | string[] | null | undefined }) {
  const text = Array.isArray(value) ? value.join(', ') : value;
  return (
    <div className="min-w-0 rounded-lg border border-white/5 bg-black/20 px-2.5 py-2">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-rd-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm">{text === null || text === undefined || text === '' ? '—' : String(text)}</dd>
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: string; children: string }) {
  return <h3 className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-rd-muted"><span aria-hidden="true">{icon}</span>{children}</h3>;
}

export function WikiView({ focusQuery = '' }: { focusQuery?: string }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query);
  const [categoria, setCategoria] = useState('');
  const [familia, setFamilia] = useState('');
  const [ciclo, setCiclo] = useState('');
  const [luz, setLuz] = useState('');
  const [faseLunar, setFaseLunar] = useState('');
  const [tag, setTag] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<WikiPlanta | null | undefined>(undefined);
  const [transferError, setTransferError] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusQuery) setQuery(focusQuery);
  }, [focusQuery]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, categoria, familia, ciclo, luz, faseLunar, tag, pageSize]);

  const plants = useAsyncData(() => repos.wiki.listFiltered({
    query: debouncedQuery,
    categorias: categoria ? [categoria] : [],
    familias: familia ? [familia] : [],
    ciclos: ciclo ? [ciclo] : [],
    luz: luz ? [luz] : [],
    fasesLunares: faseLunar ? [faseLunar] : [],
    tags: tag ? [tag] : []
  }), [debouncedQuery, categoria, familia, ciclo, luz, faseLunar, tag]);
  const facets = useAsyncData(() => repos.wiki.facets(), []);
  const selected = plants.data?.find(plant => plant.id === selectedId) ?? null;
  const revisions = useAsyncData(
    () => selectedId ? repos.wikiRevisoes.listByPlanta(selectedId, 40) : Promise.resolve([]),
    [selectedId]
  );
  const totalPlants = plants.data?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalPlants / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = plants.data?.slice((safePage - 1) * pageSize, safePage * pageSize) ?? [];

  function reloadAll(): void {
    plants.reload();
    facets.reload();
    revisions.reload();
  }

  function clearFilters(): void {
    setQuery('');
    setCategoria('');
    setFamilia('');
    setCiclo('');
    setLuz('');
    setFaseLunar('');
    setTag('');
  }

  async function duplicateSelected(): Promise<void> {
    if (!selected) return;
    try {
      const copy = await repos.wiki.duplicate(selected.id);
      setSelectedId(copy.id);
      reloadAll();
      haptic(10);
      showToast('Ficha duplicada.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível duplicar.', 'error');
    }
  }

  async function deleteSelected(): Promise<void> {
    if (!selected || !confirm(`Apagar “${selected.nomeComum}”? Pode ser restaurada a partir da base de dados, mas sai das listas ativas.`)) return;
    try {
      await repos.wiki.softDelete(selected.id);
      setSelectedId(null);
      reloadAll();
      haptic(12);
      showToast('Ficha movida para soft-delete.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar.', 'error');
    }
  }

  function exportJson(): void {
    const records = plants.data ?? [];
    if (!records.length) {
      setTransferError('Não há fichas para exportar com os filtros atuais.');
      return;
    }
    download(`raiz-digital-wiki-${Date.now()}.json`, exportWikiJson(records), 'application/json');
    showToast(`${records.length} ficha(s) exportada(s) em JSON.`, 'success');
  }

  function exportCsv(): void {
    const records = plants.data ?? [];
    if (!records.length) {
      setTransferError('Não há fichas para exportar com os filtros atuais.');
      return;
    }
    download(`raiz-digital-wiki-${Date.now()}.csv`, `\uFEFF${exportWikiCsv(records)}`, 'text/csv;charset=utf-8');
    showToast(`${records.length} ficha(s) exportada(s) em CSV.`, 'success');
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setTransferError(null);
    try {
      const text = await file.text();
      const records = file.name.toLocaleLowerCase('pt-PT').endsWith('.csv') ? importWikiCsv(text) : importWikiJson(text);
      uniqueWikiIds(records);
      const total = await repos.wiki.importMany(records, 'import');
      reloadAll();
      haptic(12);
      showToast(`${total} ficha(s) importada(s).`, 'success');
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : 'Não foi possível importar o ficheiro.');
    }
  }

  const activeFilters = [categoria, familia, ciclo, luz, faseLunar, tag].filter(Boolean).length;

  return (
    <section className="mx-auto grid min-w-0 max-w-7xl gap-4">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Referência de cultivo</p>
          <h2 className="mt-1 flex items-center gap-2 text-2xl font-black"><span aria-hidden="true">📖</span>Wiki botânica</h2>
          <p className="mt-1 max-w-2xl text-sm text-rd-muted">Pesquisa, filtra e abre cada ficha numa janela central com toda a informação.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setEditing(null)}>＋ Nova planta</Button>
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-white/10 bg-white/5 px-3 text-sm font-semibold text-rd-muted transition hover:bg-white/10 hover:text-rd-text">Dados ▾</summary>
            <div className="absolute right-0 z-20 mt-1 grid w-48 gap-1 rounded-lg border border-white/10 bg-rd-panel p-2 shadow-2xl shadow-black/40">
              <button type="button" onClick={exportJson} className="rounded-md px-2 py-2 text-left text-sm hover:bg-white/5">⬇ Exportar JSON</button>
              <button type="button" onClick={exportCsv} className="rounded-md px-2 py-2 text-left text-sm hover:bg-white/5">⬇ Exportar CSV</button>
              <button type="button" onClick={() => importInput.current?.click()} className="rounded-md px-2 py-2 text-left text-sm hover:bg-white/5">⬆ Importar</button>
            </div>
          </details>
          <input ref={importInput} type="file" accept=".json,.csv,application/json,text/csv" className="hidden" onChange={importFile} />
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { icon: '📖', label: 'Na vista', value: plants.data?.length ?? 0 },
          { icon: '🏷️', label: 'Categorias', value: facets.data?.categorias.length ?? 0 },
          { icon: '🧬', label: 'Famílias', value: facets.data?.familias.length ?? 0 },
          { icon: '🌙', label: 'Fases', value: facets.data?.fasesLunares.length ?? 0 }
        ].map(item => (
          <div key={item.label} className="flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border border-white/10 bg-rd-card/50 p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-black/25 text-lg" aria-hidden="true">{item.icon}</span>
            <span className="min-w-0">
              <strong className="block text-lg font-black leading-5">{item.value}</strong>
              <span className="block truncate text-[10px] font-bold uppercase tracking-wide text-rd-muted">{item.label}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="min-w-0 rounded-xl border border-white/10 bg-rd-card/60 p-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base" aria-hidden="true">🔎</span>
            <input className="min-h-11 w-full rounded-lg border border-white/10 bg-black/30 pl-9 pr-3 text-sm outline-none focus:border-rd-primary" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Pesquisa rápida por nome, família, praga ou tag…" />
          </div>
          <Button variant={filtersOpen ? 'primary' : 'secondary'} onClick={() => setFiltersOpen(value => !value)}>⚙ Filtros{activeFilters ? ` (${activeFilters})` : ''}</Button>
          <Button variant="ghost" onClick={clearFilters}>Limpar</Button>
        </div>

        {filtersOpen ? (
          <div className="mt-3 grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-2 xl:grid-cols-3">
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={categoria} onChange={event => setCategoria(event.target.value)} aria-label="Filtrar por categoria">
              <option value="">Todas as categorias</option>
              {facets.data?.categorias.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={familia} onChange={event => setFamilia(event.target.value)} aria-label="Filtrar por família">
              <option value="">Todas as famílias</option>
              {facets.data?.familias.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={ciclo} onChange={event => setCiclo(event.target.value)} aria-label="Filtrar por ciclo">
              <option value="">Todos os ciclos</option>
              {facets.data?.ciclos.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={luz} onChange={event => setLuz(event.target.value)} aria-label="Filtrar por luz">
              <option value="">Toda a luz</option>
              {facets.data?.luz.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={faseLunar} onChange={event => setFaseLunar(event.target.value)} aria-label="Filtrar por fase lunar">
              <option value="">Todas as fases</option>
              {facets.data?.fasesLunares.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={tag} onChange={event => setTag(event.target.value)} aria-label="Filtrar por tag">
              <option value="">Todas as tags</option>
              {facets.data?.tags.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
        ) : null}
      </div>

      {transferError ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{transferError}</p> : null}
      {plants.error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{plants.error.message}</p> : null}

      <div className="grid min-w-0 gap-2 md:grid-cols-2 2xl:grid-cols-3">
        {plants.loading && !plants.data ? <div className="md:col-span-2 2xl:col-span-3"><SkeletonList rows={5} /></div> : null}
        {pageItems.map(plant => (
          <button
            key={plant.id}
            type="button"
            onClick={() => setSelectedId(plant.id)}
            className="group flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-rd-card/60 p-3 text-left transition hover:border-white/20 hover:bg-white/5"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/25 text-xl" aria-hidden="true">{wikiIcon(plant.categoria)}</span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-start justify-between gap-2">
                <span className="min-w-0">
                  <strong className="block truncate text-base">{query.trim() ? <HighlightedText text={plant.nomeComum} query={query} /> : plant.nomeComum}</strong>
                  <span className="mt-0.5 block truncate text-xs italic text-rd-muted">{plant.nomeCientifico || 'Sem nome científico'}</span>
                </span>
                <span className="shrink-0 rounded-full bg-white/5 px-2 py-1 text-[10px] font-bold text-rd-muted">{plant.familia || 'Sem família'}</span>
              </span>
              <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-rd-muted">
                {plant.categoria ? <span className="truncate">{plant.categoria}</span> : null}
                {plant.faseLunarSementeira || plant.faseLunarIdeal ? <span>🌙 {plant.faseLunarSementeira || plant.faseLunarIdeal}</span> : null}
                {plant.diasAteColheita !== null ? <span>⏱ {plant.diasAteColheita} dias</span> : null}
              </span>
              {plant.tags.length ? <span className="mt-2 flex flex-wrap gap-1">{plant.tags.slice(0, 4).map(tagValue => <span key={tagValue} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tagValue}</span>)}</span> : null}
            </span>
            <span className="shrink-0 text-rd-muted transition group-hover:translate-x-0.5" aria-hidden="true">›</span>
          </button>
        ))}
        {!plants.loading && !plants.data?.length ? <div className="md:col-span-2 2xl:col-span-3"><EmptyState icon="📖" title="Nenhuma ficha encontrada" description="Cria uma planta ou ajusta os filtros." action={<Button onClick={() => setEditing(null)}>Nova planta</Button>} /></div> : null}
      </div>

      {totalPlants > 0 ? (
        <nav aria-label="Paginação da Wiki" className="flex flex-col gap-2 rounded-xl border border-white/10 bg-rd-card/40 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-rd-muted">
            <span>{totalPlants} ficha(s) · página {safePage} de {totalPages}</span>
            <label className="flex items-center gap-1">
              Mostrar
              <select className="min-h-9 rounded-lg border border-white/10 bg-black/30 px-2 text-xs text-rd-text" value={pageSize} onChange={event => setPageSize(Number(event.target.value))}>
                {PAGE_SIZE_OPTIONS.map(size => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button variant="secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>← Anterior</Button>
            {pageNumbers(safePage, totalPages).map((value, index) => value === 'ellipsis'
              ? <span key={`ellipsis-${index}`} className="px-1 text-rd-muted">…</span>
              : (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPage(value)}
                  aria-current={value === safePage ? 'page' : undefined}
                  className={`grid h-11 min-w-11 place-items-center rounded-lg text-xs font-bold transition ${value === safePage ? 'bg-rd-primary text-white' : 'bg-white/5 text-rd-muted hover:bg-white/10 hover:text-rd-text'}`}
                >
                  {value}
                </button>
              ))}
            <Button variant="secondary" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Seguinte →</Button>
          </div>
        </nav>
      ) : null}

      <Modal open={Boolean(selected)} title={selected?.nomeComum ?? 'Ficha da Wiki'} onClose={() => setSelectedId(null)}>
        {selected ? (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rd-primary/15 text-3xl" aria-hidden="true">{wikiIcon(selected.categoria)}</span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-rd-muted">Wiki <span className="text-rd-primary">/ {selected.categoria || 'Ficha'}</span></p>
                <p className="truncate text-sm italic text-rd-muted">{selected.nomeCientifico || 'Sem nome científico'}</p>
                <p className="mt-1 text-[11px] text-rd-muted">Família {selected.familia || 'não indicada'} · Atualizado {formatDate(selected.updatedAt)}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">{selected.tags.map(tagValue => <span key={tagValue} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tagValue}</span>)}</div>

            <div className="flex flex-wrap gap-1">
              <Button variant="secondary" onClick={() => setEditing(selected)}>✏️ Editar</Button>
              <Button variant="secondary" onClick={duplicateSelected}>⧉ Duplicar</Button>
              <Button variant="danger" onClick={deleteSelected}>🗑️ Apagar</Button>
            </div>

            {selected.descricao ? <p className="whitespace-pre-wrap rounded-lg bg-black/20 p-3 text-sm leading-6 text-rd-muted">{selected.descricao}</p> : null}

            <section>
              <SectionTitle icon="📋">Identificação e calendário</SectionTitle>
              <dl className="grid gap-2 sm:grid-cols-2">
                <Detail label="Família" value={selected.familia} />
                <Detail label="Categoria" value={selected.categoria} />
                <Detail label="Ciclo" value={selected.ciclo} />
                <Detail label="Luz" value={selected.luz} />
                <Detail label="Sementeira" value={selected.epocaSementeira} />
                <Detail label="Plantação" value={selected.epocaPlantacao} />
                <Detail label="Espaçamento" value={selected.espacamento} />
                <Detail label="Germinação" value={selected.germinacao} />
                <Detail label="Dias até colheita" value={selected.diasAteColheita} />
              </dl>
            </section>

            <section>
              <SectionTitle icon="🌱">Cultivo</SectionTitle>
              <dl className="grid gap-2 sm:grid-cols-2">
                <Detail label="Solo" value={selected.solo} />
                <Detail label="pH" value={selected.ph} />
                <Detail label="Rega base" value={selected.rega} />
                <Detail label="Adubação" value={selected.adubacaoRecomendada} />
                <Detail label="Fase · sementeira" value={selected.faseLunarSementeira ?? selected.faseLunarIdeal} />
                <Detail label="Fase · poda" value={selected.faseLunarPoda} />
                <Detail label="Fase · colheita" value={selected.faseLunarColheita} />
              </dl>
            </section>

            <section>
              <SectionTitle icon="🔗">Relações</SectionTitle>
              <dl className="grid gap-2 sm:grid-cols-2">
                <Detail label="Companheirismo" value={selected.companheirismo} />
                <Detail label="Pragas e doenças" value={selected.pragas} />
                <Detail label="Fontes" value={selected.fontes} />
              </dl>
            </section>

            <details className="rounded-lg border border-white/10 bg-black/20">
              <summary className="cursor-pointer px-3 py-2 text-xs font-black uppercase tracking-wide text-rd-muted">🕘 Histórico e comparação ({revisions.data?.length ?? 0})</summary>
              <div className="border-t border-white/10 p-3">
                <RevisionHistory title={selected.nomeComum} revisions={revisions.data ?? []} />
              </div>
            </details>
          </div>
        ) : null}
      </Modal>

      <Modal open={editing !== undefined} title={editing ? 'Editar ficha' : 'Nova planta'} onClose={() => setEditing(undefined)}>
        {editing !== undefined ? (
          <WikiForm
            plant={editing}
            onCancel={() => setEditing(undefined)}
            onSaved={saved => {
              setEditing(undefined);
              setSelectedId(saved.id);
              reloadAll();
            }}
          />
        ) : null}
      </Modal>
    </section>
  );
}
