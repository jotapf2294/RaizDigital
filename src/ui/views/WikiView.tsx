import { useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import type { WikiPlanta } from '@/domain/entities';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatDate } from '../lib/format';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Field, controlClass } from '../components/Field';
import { Modal } from '../components/Modal';

function parseList(value: string): string[] {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function WikiForm({ plant, onCancel, onSaved }: { plant: WikiPlanta | null; onCancel: () => void; onSaved: (plant: WikiPlanta) => void }) {
  const { repos } = useDatabase();
  const [nomeComum, setNomeComum] = useState(plant?.nomeComum ?? '');
  const [nomeCientifico, setNomeCientifico] = useState(plant?.nomeCientifico ?? '');
  const [familia, setFamilia] = useState(plant?.familia ?? '');
  const [categoria, setCategoria] = useState(plant?.categoria ?? '');
  const [ciclo, setCiclo] = useState(plant?.ciclo ?? '');
  const [descricao, setDescricao] = useState(plant?.descricao ?? '');
  const [epocaSementeira, setEpocaSementeira] = useState(plant?.epocaSementeira ?? '');
  const [epocaPlantacao, setEpocaPlantacao] = useState(plant?.epocaPlantacao ?? '');
  const [espacamento, setEspacamento] = useState(plant?.espacamento ?? '');
  const [luz, setLuz] = useState(plant?.luz ?? '');
  const [rega, setRega] = useState(plant?.rega ?? '');
  const [solo, setSolo] = useState(plant?.solo ?? '');
  const [ph, setPh] = useState(plant?.ph ?? '');
  const [tags, setTags] = useState((plant?.tags ?? []).join(', '));
  const [fontes, setFontes] = useState((plant?.fontes ?? []).join('\n'));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nomeComum.trim()) {
      setError('Indica o nome comum da planta.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entity: WikiPlanta = {
        ...(plant ?? createBase()),
        nomeComum: nomeComum.trim(),
        nomeCientifico: nomeCientifico.trim() || null,
        familia: familia.trim() || null,
        categoria: categoria.trim() || null,
        ciclo: ciclo.trim() || null,
        descricao: descricao.trim(),
        epocaSementeira: epocaSementeira.trim() || null,
        epocaPlantacao: epocaPlantacao.trim() || null,
        espacamento: espacamento.trim() || null,
        luz: luz.trim() || null,
        rega: rega.trim() || null,
        solo: solo.trim() || null,
        ph: ph.trim() || null,
        tags: parseList(tags),
        fontes: parseList(fontes)
      };
      const saved = await repos.wiki.saveWithRevision(entity, 'local', plant ? 'Edição na Wiki' : 'Criação na Wiki');
      onSaved(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar a ficha.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome comum *"><input className={controlClass} value={nomeComum} onChange={event => setNomeComum(event.target.value)} autoFocus /></Field>
        <Field label="Nome científico"><input className={controlClass} value={nomeCientifico} onChange={event => setNomeCientifico(event.target.value)} /></Field>
        <Field label="Família"><input className={controlClass} value={familia} onChange={event => setFamilia(event.target.value)} /></Field>
        <Field label="Categoria"><input className={controlClass} value={categoria} onChange={event => setCategoria(event.target.value)} /></Field>
        <Field label="Ciclo"><input className={controlClass} value={ciclo} onChange={event => setCiclo(event.target.value)} /></Field>
        <Field label="pH"><input className={controlClass} value={ph} onChange={event => setPh(event.target.value)} /></Field>
      </div>
      <Field label="Descrição"><textarea className={controlClass} rows={4} value={descricao} onChange={event => setDescricao(event.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sementeira"><input className={controlClass} value={epocaSementeira} onChange={event => setEpocaSementeira(event.target.value)} /></Field>
        <Field label="Plantação"><input className={controlClass} value={epocaPlantacao} onChange={event => setEpocaPlantacao(event.target.value)} /></Field>
        <Field label="Espaçamento"><input className={controlClass} value={espacamento} onChange={event => setEspacamento(event.target.value)} /></Field>
        <Field label="Luz"><input className={controlClass} value={luz} onChange={event => setLuz(event.target.value)} /></Field>
        <Field label="Rega"><input className={controlClass} value={rega} onChange={event => setRega(event.target.value)} /></Field>
        <Field label="Solo"><input className={controlClass} value={solo} onChange={event => setSolo(event.target.value)} /></Field>
      </div>
      <Field label="Tags" hint="Separadas por vírgulas."><input className={controlClass} value={tags} onChange={event => setTags(event.target.value)} /></Field>
      <Field label="Fontes" hint="Uma por linha ou separadas por vírgulas."><textarea className={controlClass} rows={3} value={fontes} onChange={event => setFontes(event.target.value)} /></Field>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : plant ? 'Guardar alterações' : 'Criar ficha'}</Button>
      </div>
    </form>
  );
}

export function WikiView() {
  const { repos } = useDatabase();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<WikiPlanta | null | undefined>(undefined);
  const plants = useAsyncData(() => query.trim() ? repos.wiki.search(query) : repos.wiki.listActive(100), [query]);
  const selected = plants.data?.find(item => item.id === selectedId) ?? null;
  const revisions = useAsyncData(() => selectedId ? repos.wikiRevisoes.listByPlanta(selectedId, 8) : Promise.resolve([]), [selectedId]);

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Referência de cultivo</p>
          <h2 className="mt-1 text-2xl font-black">Wiki botânica</h2>
          <p className="mt-1 text-sm text-rd-muted">Pesquisa por prefixo em nomes, família, descrição e tags.</p>
        </div>
        <Button onClick={() => setEditing(null)}>＋ Nova planta</Button>
      </header>

      <div className="rounded-xl border border-white/10 bg-rd-card/60 p-3">
        <input className={controlClass} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Pesquisar tomate, solanaceae, rega…" />
      </div>

      {plants.error ? <div className="rounded-xl border border-rd-danger/30 bg-rd-danger/10 p-4 text-sm text-red-200">{plants.error.message}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid content-start gap-2">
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
              {plant.descricao ? <p className="mt-2 line-clamp-2 text-sm text-rd-muted">{plant.descricao}</p> : null}
              {plant.tags.length ? <div className="mt-2 flex flex-wrap gap-1">{plant.tags.slice(0, 5).map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div> : null}
            </button>
          ))}
          {!plants.loading && !plants.data?.length ? <EmptyState icon="📖" title="Nenhuma ficha encontrada" description="Cria uma planta ou ajusta a pesquisa." action={<Button onClick={() => setEditing(null)}>Nova planta</Button>} /> : null}
        </div>

        <aside className="grid content-start gap-3">
          {selected ? (
            <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black">{selected.nomeComum}</h3>
                  <p className="text-xs italic text-rd-muted">{selected.nomeCientifico || 'Sem nome científico'}</p>
                </div>
                <Button variant="secondary" onClick={() => setEditing(selected)}>Editar</Button>
              </div>
              <dl className="mt-4 grid gap-2 text-sm">
                {[
                  ['Família', selected.familia],
                  ['Categoria', selected.categoria],
                  ['Ciclo', selected.ciclo],
                  ['Sementeira', selected.epocaSementeira],
                  ['Plantação', selected.epocaPlantacao],
                  ['Espaçamento', selected.espacamento],
                  ['Luz', selected.luz],
                  ['Rega', selected.rega],
                  ['Solo', selected.solo],
                  ['pH', selected.ph]
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-2 last:border-0">
                    <dt className="text-rd-muted">{label}</dt>
                    <dd className="text-right font-medium">{value || '—'}</dd>
                  </div>
                ))}
              </dl>
              {selected.descricao ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-rd-muted">{selected.descricao}</p> : null}
              <div className="mt-3 flex flex-wrap gap-1">{selected.tags.map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div>
              <div className="mt-5">
                <h4 className="text-xs font-black uppercase tracking-wide text-rd-muted">Revisões</h4>
                <div className="mt-2 grid gap-1 text-xs text-rd-muted">
                  {revisions.data?.length ? revisions.data.map(revision => (
                    <div key={revision.id} className="flex justify-between gap-2 rounded bg-black/20 px-2 py-1">
                      <span>v{revision.versao} · {revision.motivo || 'Sem motivo'}</span>
                      <span>{formatDate(revision.createdAt)}</span>
                    </div>
                  )) : <span>Sem revisões.</span>}
                </div>
              </div>
            </article>
          ) : (
            <EmptyState icon="🌿" title="Seleciona uma ficha" description="Os detalhes e revisões aparecem aqui." />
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
              plants.reload();
              revisions.reload();
            }}
          />
        ) : null}
      </Modal>
    </section>
  );
}
