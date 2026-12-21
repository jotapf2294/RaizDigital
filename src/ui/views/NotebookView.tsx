import { useState, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import type { CadernoDoc, CadernoPasta } from '@/domain/entities';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatDateTime } from '../lib/format';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Field, controlClass } from '../components/Field';
import { Modal } from '../components/Modal';

function parseList(value: string): string[] {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function FolderForm({ folders, onCancel, onSaved }: { folders: CadernoPasta[]; onCancel: () => void; onSaved: () => void }) {
  const { repos } = useDatabase();
  const [nome, setNome] = useState('');
  const [paiId, setPaiId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nome.trim()) {
      setError('Indica o nome da pasta.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await repos.cadernoPastas.create({
        ...createBase(),
        nome: nome.trim(),
        pastaPaiId: paiId || null,
        ordem: Date.now()
      });
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível criar a pasta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Nome *"><input className={controlClass} value={nome} onChange={event => setNome(event.target.value)} autoFocus /></Field>
      <Field label="Pasta mãe">
        <select className={controlClass} value={paiId} onChange={event => setPaiId(event.target.value)}>
          <option value="">Sem pasta mãe</option>
          {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.nome}</option>)}
        </select>
      </Field>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A criar…' : 'Criar pasta'}</Button>
      </div>
    </form>
  );
}

function DocForm({ doc, folders, defaultFolderId, onCancel, onSaved }: {
  doc: CadernoDoc | null;
  folders: CadernoPasta[];
  defaultFolderId: string | null;
  onCancel: () => void;
  onSaved: (doc: CadernoDoc) => void;
}) {
  const { repos } = useDatabase();
  const [titulo, setTitulo] = useState(doc?.titulo ?? '');
  const [conteudoMd, setConteudoMd] = useState(doc?.conteudoMd ?? '');
  const [tags, setTags] = useState((doc?.tags ?? []).join(', '));
  const [pastaId, setPastaId] = useState(doc?.pastaId ?? defaultFolderId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!titulo.trim()) {
      setError('Indica o título do documento.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entity: CadernoDoc = {
        ...(doc ?? createBase()),
        pastaId: pastaId || null,
        titulo: titulo.trim(),
        conteudoMd,
        tags: parseList(tags)
      };
      const saved = await repos.cadernoDocs.saveWithRevision(entity, 'local', doc ? 'Edição no caderno' : 'Criação no caderno');
      onSaved(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar o documento.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Título *"><input className={controlClass} value={titulo} onChange={event => setTitulo(event.target.value)} autoFocus /></Field>
      <Field label="Pasta">
        <select className={controlClass} value={pastaId} onChange={event => setPastaId(event.target.value)}>
          <option value="">Sem pasta</option>
          {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.nome}</option>)}
        </select>
      </Field>
      <Field label="Conteúdo"><textarea className={controlClass} rows={12} value={conteudoMd} onChange={event => setConteudoMd(event.target.value)} placeholder="Markdown simples, listas, medidas, observações…" /></Field>
      <Field label="Tags" hint="Separadas por vírgulas."><input className={controlClass} value={tags} onChange={event => setTags(event.target.value)} /></Field>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : doc ? 'Guardar alterações' : 'Criar documento'}</Button>
      </div>
    </form>
  );
}

export function NotebookView() {
  const { repos } = useDatabase();
  const [query, setQuery] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null | undefined>(undefined);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [editingDoc, setEditingDoc] = useState<CadernoDoc | null | undefined>(undefined);
  const [folderModal, setFolderModal] = useState(false);

  const folders = useAsyncData(() => repos.cadernoPastas.listOrdered(), []);
  const docs = useAsyncData(() => {
    if (query.trim()) return repos.cadernoDocs.search(query);
    if (selectedFolderId === undefined) return repos.cadernoDocs.listActive(100);
    return repos.cadernoDocs.listByPasta(selectedFolderId);
  }, [query, selectedFolderId]);
  const selectedDoc = docs.data?.find(doc => doc.id === selectedDocId) ?? null;
  const revisions = useAsyncData(() => selectedDocId ? repos.cadernoRevisoes.listByDoc(selectedDocId, 6) : Promise.resolve([]), [selectedDocId]);

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Biblioteca pessoal</p>
          <h2 className="mt-1 text-2xl font-black">Caderno</h2>
          <p className="mt-1 text-sm text-rd-muted">Pastas, documentos e pesquisa por prefixo, tudo local.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setFolderModal(true)}>＋ Pasta</Button>
          <Button onClick={() => setEditingDoc(null)}>＋ Documento</Button>
        </div>
      </header>

      <div className="rounded-xl border border-white/10 bg-rd-card/60 p-3">
        <input className={controlClass} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Pesquisar no caderno…" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_360px]">
        <aside className="grid content-start gap-2">
          <button type="button" onClick={() => setSelectedFolderId(undefined)} className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${selectedFolderId === undefined ? 'bg-rd-primary/15 text-rd-primary' : 'text-rd-muted hover:bg-white/5'}`}>Todas as notas</button>
          <button type="button" onClick={() => setSelectedFolderId(null)} className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${selectedFolderId === null ? 'bg-rd-primary/15 text-rd-primary' : 'text-rd-muted hover:bg-white/5'}`}>Sem pasta</button>
          {folders.data?.map(folder => (
            <button key={folder.id} type="button" onClick={() => setSelectedFolderId(folder.id)} className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${selectedFolderId === folder.id ? 'bg-rd-primary/15 text-rd-primary' : 'text-rd-muted hover:bg-white/5'}`}>📁 {folder.nome}</button>
          ))}
        </aside>

        <div className="grid content-start gap-2">
          {docs.data?.map(doc => (
            <button key={doc.id} type="button" onClick={() => setSelectedDocId(doc.id)} className={`rounded-xl border p-4 text-left transition ${selectedDocId === doc.id ? 'border-rd-primary bg-rd-primary/10' : 'border-white/10 bg-rd-card/60 hover:bg-white/5'}`}>
              <div className="flex items-start justify-between gap-2">
                <strong>{doc.titulo}</strong>
                <span className="text-[10px] text-rd-muted">{formatDateTime(doc.updatedAt)}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-rd-muted">{doc.conteudoMd || 'Sem conteúdo.'}</p>
              {doc.tags.length ? <div className="mt-2 flex flex-wrap gap-1">{doc.tags.slice(0, 5).map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div> : null}
            </button>
          ))}
          {!docs.loading && !docs.data?.length ? <EmptyState icon="📚" title="Sem documentos" description="Cria uma nota ou muda de pasta." action={<Button onClick={() => setEditingDoc(null)}>Novo documento</Button>} /> : null}
        </div>

        <aside className="grid content-start gap-3">
          {selectedDoc ? (
            <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black">{selectedDoc.titulo}</h3>
                  <p className="text-xs text-rd-muted">Atualizado {formatDateTime(selectedDoc.updatedAt)}</p>
                </div>
                <Button variant="secondary" onClick={() => setEditingDoc(selectedDoc)}>Editar</Button>
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-rd-muted">{selectedDoc.conteudoMd || 'Sem conteúdo.'}</p>
              <div className="mt-3 flex flex-wrap gap-1">{selectedDoc.tags.map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div>
              <div className="mt-5">
                <h4 className="text-xs font-black uppercase tracking-wide text-rd-muted">Revisões</h4>
                <div className="mt-2 grid gap-1 text-xs text-rd-muted">
                  {revisions.data?.length ? revisions.data.map(revision => (
                    <div key={revision.id} className="flex justify-between gap-2 rounded bg-black/20 px-2 py-1">
                      <span>v{revision.versao} · {revision.motivo || 'Sem motivo'}</span>
                      <span>{formatDateTime(revision.createdAt)}</span>
                    </div>
                  )) : <span>Sem revisões.</span>}
                </div>
              </div>
            </article>
          ) : (
            <EmptyState icon="📝" title="Seleciona um documento" description="O conteúdo e as revisões aparecem aqui." />
          )}
        </aside>
      </div>

      <Modal open={folderModal} title="Nova pasta" onClose={() => setFolderModal(false)}>
        {folderModal ? <FolderForm folders={folders.data ?? []} onCancel={() => setFolderModal(false)} onSaved={() => { setFolderModal(false); folders.reload(); }} /> : null}
      </Modal>

      <Modal open={editingDoc !== undefined} title={editingDoc ? 'Editar documento' : 'Novo documento'} onClose={() => setEditingDoc(undefined)}>
        {editingDoc !== undefined ? (
          <DocForm
            doc={editingDoc}
            folders={folders.data ?? []}
            defaultFolderId={typeof selectedFolderId === 'string' ? selectedFolderId : null}
            onCancel={() => setEditingDoc(undefined)}
            onSaved={saved => {
              setEditingDoc(undefined);
              setSelectedDocId(saved.id);
              docs.reload();
              revisions.reload();
            }}
          />
        ) : null}
      </Modal>
    </section>
  );
}
