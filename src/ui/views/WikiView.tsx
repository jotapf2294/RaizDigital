import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { WikiPlanta } from '@/domain/entities';
import { exportWikiCsv, exportWikiJson, importWikiCsv, importWikiJson, uniqueWikiIds } from '@/domain/wiki-transfer';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatDate } from '../lib/format';
import { haptic } from '../lib/haptic';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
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

function Detail({ label, value }: { label: string; value: string | number | string[] | null | undefined }) {
  const text = Array.isArray(value) ? value.join(', ') : value;
  return (
    <div className="rounded-lg border border-white/5 bg-black/20 px-2.5 py-2">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-rd-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{text === null || text === undefined || text === '' ? '—' : String(text)}</dd>
    </div>
  );
}

export function WikiView({ focusQuery = '' }: { focusQuery?: string }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [categoria, setCategoria] = useState('');
  const [familia, setFamilia] = useState('');
  const [ciclo, setCiclo] = useState('');
  const [luz, setLuz] = useState('');
  const [faseLunar, setFaseLunar] = useState('');
  const [tag, setTag] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<WikiPlanta | null | undefined>(undefined);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusQuery) setQuery(focusQuery);
  }, [focusQuery]);

  const plants = useAsyncData(() => repos.wiki.listFiltered({
    query,
    categorias: categoria ? [categoria] : [],
    familias: familia ? [familia] : [],
    ciclos: ciclo ? [ciclo] : [],
    luz: luz ? [luz] : [],
    fasesLunares: faseLunar ? [faseLunar] : [],
    tags: tag ? [tag] : []
  }), [query, categoria, familia, ciclo, luz, faseLunar, tag]);
  const facets = useAsyncData(() => repos.wiki.facets(), []);
  const selected = plants.data?.find(plant => plant.id === selectedId) ?? null;
  const revisions = useAsyncData(
    () => selectedId ? repos.wikiRevisoes.listByPlanta(selectedId, 40) : Promise.resolve([]),
    [selectedId]
  );

  useEffect(() => {
    setHistoryOpen(false);
  }, [selectedId]);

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

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Referência de cultivo</p>
          <h2 className="mt-1 text-2xl font-black">Wiki botânica</h2>
          <p className="mt-1 max-w-2xl text-sm text-rd-muted">Árvores, arbustos, hortícolas, aromáticas, medicinais, fungos, trepadeiras e coberturas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportJson}>Exportar JSON</Button>
          <Button variant="secondary" onClick={exportCsv}>Exportar CSV</Button>
          <Button variant="secondary" onClick={() => importInput.current?.click()}>Importar</Button>
          <Button onClick={() => setEditing(null)}>＋ Nova planta</Button>
          <input ref={importInput} type="file" accept=".json,.csv,application/json,text/csv" className="hidden" onChange={importFile} />
        </div>
      </header>

      <div className="grid gap-2 rounded-xl border border-white/10 bg-rd-card/60 p-3 md:grid-cols-2 xl:grid-cols-4">
        <input className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-3 text-sm outline-none focus:border-rd-primary md:col-span-2" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Pesquisa rápida por prefixo…" />
        <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={categoria} onChange={event => setCategoria(event.target.value)}>
          <option value="">Todas as categorias</option>
          {facets.data?.categorias.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={familia} onChange={event => setFamilia(event.target.value)}>
          <option value="">Todas as famílias</option>
          {facets.data?.familias.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={ciclo} onChange={event => setCiclo(event.target.value)}>
          <option value="">Todos os ciclos</option>
          {facets.data?.ciclos.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={luz} onChange={event => setLuz(event.target.value)}>
          <option value="">Toda a luz</option>
          {facets.data?.luz.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={faseLunar} onChange={event => setFaseLunar(event.target.value)}>
          <option value="">Todas as fases</option>
          {facets.data?.fasesLunares.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className="min-h-11 rounded-lg border border-white/10 bg-black/30 px-2 text-sm" value={tag} onChange={event => setTag(event.target.value)}>
          <option value="">Todas as tags</option>
          {facets.data?.tags.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <div className="flex items-center justify-between gap-2 md:col-span-2 xl:col-span-4">
          <span className="text-xs text-rd-muted">{plants.data?.length ?? 0} ficha(s)</span>
          <Button variant="ghost" onClick={clearFilters}>Limpar filtros</Button>
        </div>
      </div>

      {transferError ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{transferError}</p> : null}
      {plants.error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{plants.error.message}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="grid content-start gap-2">
          {plants.loading && !plants.data ? <SkeletonList rows={4} /> : null}
          {plants.data?.map(plant => (
            <button
              key={plant.id}
              type="button"
              onClick={() => setSelectedId(plant.id)}
              className={`rounded-xl border p-4 text-left transition ${selectedId === plant.id ? 'border-rd-primary bg-rd-primary/10' : 'border-white/10 bg-rd-card/60 hover:bg-white/5'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <strong className="text-base">{plant.nomeComum}</strong>
                  <p className="mt-0.5 text-xs italic text-rd-muted">{plant.nomeCientifico || 'Sem nome científico'}</p>
                </div>
                <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] font-bold text-rd-muted">{plant.familia || 'Sem família'}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-rd-muted">
                {plant.categoria ? <span>{plant.categoria}</span> : null}
                {plant.faseLunarSementeira || plant.faseLunarIdeal ? <span>🌙 {plant.faseLunarSementeira || plant.faseLunarIdeal}</span> : null}
                {plant.diasAteColheita !== null ? <span>⏱ {plant.diasAteColheita} dias</span> : null}
              </div>
              {plant.tags.length ? <div className="mt-2 flex flex-wrap gap-1">{plant.tags.slice(0, 5).map(tagValue => <span key={tagValue} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tagValue}</span>)}</div> : null}
            </button>
          ))}
          {!plants.loading && !plants.data?.length ? <EmptyState icon="📖" title="Nenhuma ficha encontrada" description="Cria uma planta ou ajusta os filtros." action={<Button onClick={() => setEditing(null)}>Nova planta</Button>} /> : null}
        </div>

        <aside className="grid content-start gap-3">
          {selected ? (
            <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black">{selected.nomeComum}</h3>
                  <p className="text-xs italic text-rd-muted">{selected.nomeCientifico || 'Sem nome científico'}</p>
                  <p className="mt-1 text-[11px] text-rd-muted">Atualizado {formatDate(selected.updatedAt)}</p>
                </div>
                <div className="flex flex-wrap justify-end gap-1">
                  <Button variant="secondary" onClick={() => setEditing(selected)}>Editar</Button>
                  <Button variant="secondary" onClick={duplicateSelected}>Duplicar</Button>
                  <Button variant="danger" onClick={deleteSelected}>Apagar</Button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1">
                {selected.tags.map(tagValue => <span key={tagValue} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tagValue}</span>)}
              </div>

              <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                <Detail label="Família" value={selected.familia} />
                <Detail label="Categoria" value={selected.categoria} />
                <Detail label="Ciclo" value={selected.ciclo} />
                <Detail label="Fase · sementeira" value={selected.faseLunarSementeira ?? selected.faseLunarIdeal} />
                <Detail label="Fase · poda" value={selected.faseLunarPoda} />
                <Detail label="Fase · colheita" value={selected.faseLunarColheita} />
                <Detail label="Luz" value={selected.luz} />
                <Detail label="Solo" value={selected.solo} />
                <Detail label="pH" value={selected.ph} />
                <Detail label="Rega base" value={selected.rega} />
                <Detail label="Adubação" value={selected.adubacaoRecomendada} />
                <Detail label="Espaçamento" value={selected.espacamento} />
                <Detail label="Germinação" value={selected.germinacao} />
                <Detail label="Dias até colheita" value={selected.diasAteColheita} />
                <Detail label="Sementeira" value={selected.epocaSementeira} />
                <Detail label="Plantação" value={selected.epocaPlantacao} />
                <Detail label="Companheirismo" value={selected.companheirismo} />
                <Detail label="Pragas" value={selected.pragas} />
              </dl>

              {selected.descricao ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-rd-muted">{selected.descricao}</p> : null}

              <div className="mt-4 border-t border-white/10 pt-3">
                <Button variant="ghost" onClick={() => setHistoryOpen(value => !value)}>{historyOpen ? 'Esconder histórico' : 'Ver histórico e comparação'}</Button>
                {historyOpen ? <div className="mt-3"><RevisionHistory title={selected.nomeComum} revisions={revisions.data ?? []} /></div> : null}
              </div>
            </article>
          ) : (
            <EmptyState icon="🌿" title="Seleciona uma ficha" description="Os detalhes, revisões e comparação aparecem aqui." />
          )}
        </aside>
      </div>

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
