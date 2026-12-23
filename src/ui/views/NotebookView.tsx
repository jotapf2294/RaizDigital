import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import type { AnexoMedia, CadernoDoc, CadernoPasta, Canteiro, Horta, WikiPlanta } from '@/domain/entities';
import { referenceMatches, type InternalLinkKind } from '@/domain/internal-links';
import { MediaService } from '@/media/media-service';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { formatBytes, formatDateTime } from '../lib/format';
import { haptic } from '../lib/haptic';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Field, controlClass } from '../components/Field';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { Modal } from '../components/Modal';
import { RevisionHistory } from '../components/RevisionHistory';
import { SkeletonList } from '../components/Skeleton';
import { useToast } from '../components/Toast';

function parseList(value: string): string[] {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function FolderForm({ folders, onCancel, onSaved }: { folders: CadernoPasta[]; onCancel: () => void; onSaved: () => void }) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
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
      await repos.cadernoPastas.create({ ...createBase(), nome: nome.trim(), pastaPaiId: paiId || null, ordem: Date.now() });
      haptic(12);
      showToast('Pasta criada.', 'success');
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
  const { showToast } = useToast();
  const [titulo, setTitulo] = useState(doc?.titulo ?? '');
  const [conteudoMd, setConteudoMd] = useState(doc?.conteudoMd ?? '');
  const [tags, setTags] = useState((doc?.tags ?? []).join(', '));
  const [pastaId, setPastaId] = useState(doc?.pastaId ?? defaultFolderId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function insert(snippet: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = conteudoMd.slice(0, start) + snippet + conteudoMd.slice(end);
    setConteudoMd(next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  }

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
        tags: parseList(tags),
        favorito: doc?.favorito ?? false,
        fixado: doc?.fixado ?? false
      };
      const saved = await repos.cadernoDocs.saveWithRevision(entity, 'local', doc ? 'Edição no caderno' : 'Criação no caderno');
      haptic(12);
      showToast('Documento guardado.', 'success');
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
      <div className="flex flex-wrap gap-1">
        <Button variant="ghost" onClick={() => insert('- [ ] ')}>Checklist</Button>
        <Button variant="ghost" onClick={() => insert('\n| Coluna | Valor |\n| --- | --- |\n|  |  |\n')}>Tabela</Button>
        <Button variant="ghost" onClick={() => insert('\n> [!NOTE]\n> Texto do aviso\n')}>Callout</Button>
        <Button variant="ghost" onClick={() => insert('## Título\n')}>Título</Button>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Field label="Markdown">
          <textarea ref={textareaRef} className={`${controlClass} min-h-[360px] font-mono text-xs`} value={conteudoMd} onChange={event => setConteudoMd(event.target.value)} placeholder="Escreve Markdown. Usa [[Planta]] ou #Horta para ligações internas." />
        </Field>
        <div className="grid gap-1">
          <span className="text-xs font-semibold text-rd-muted">Pré-visualização</span>
          <div className="min-h-[360px] overflow-auto rounded-lg border border-white/10 bg-black/20 p-3">
            <MarkdownPreview markdown={conteudoMd || '_Sem conteúdo._'} />
          </div>
        </div>
      </div>
      <Field label="Tags" hint="Separadas por vírgulas."><input className={controlClass} value={tags} onChange={event => setTags(event.target.value)} /></Field>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : doc ? 'Guardar alterações' : 'Criar documento'}</Button>
      </div>
    </form>
  );
}

function AttachmentItem({ anexo, onDelete }: { anexo: AnexoMedia; onDelete: (id: string) => void }) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const isImage = anexo.tipoMime.startsWith('image/');

  useEffect(() => {
    if (!isImage) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(anexo.thumbnail ?? anexo.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [anexo, isImage]);

  function download() {
    const url = URL.createObjectURL(anexo.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = anexo.nomeOriginal;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-black/20 p-2">
      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-white/5 text-xl">
        {previewUrl ? <img src={previewUrl} alt="" className="h-full w-full object-cover" /> : '📄'}
      </div>
      <div className="min-w-0 flex-1">
        <strong className="block truncate text-xs">{anexo.nomeOriginal}</strong>
        <span className="text-[10px] text-rd-muted">{anexo.tipoMime} · {formatBytes(anexo.tamanhoBytes)}</span>
      </div>
      <Button variant="ghost" onClick={download}>Abrir</Button>
      <Button variant="danger" onClick={() => onDelete(anexo.id)}>Apagar</Button>
    </div>
  );
}

interface MentionIndex {
  hortas: Horta[];
  canteiros: Canteiro[];
  wiki: WikiPlanta[];
}

interface MentionTarget {
  title: string;
  subtitle: string;
  detail: string;
  actionLabel: string;
  context?: { hortaId?: string | null; canteiroId?: string | null };
}

function resolveMention(kind: InternalLinkKind, name: string, index: MentionIndex): MentionTarget {
  if (kind === 'wiki') {
    const plant = index.wiki.find(item => referenceMatches(item.nomeComum, name) || referenceMatches(item.nomeCientifico ?? '', name));
    if (plant) {
      return {
        title: plant.nomeComum,
        subtitle: `Wiki · ${plant.familia ?? plant.categoria ?? 'Planta'}`,
        detail: [plant.nomeCientifico, plant.faseLunarSementeira ? `Sementeira: ${plant.faseLunarSementeira}` : null, plant.faseLunarPoda ? `Poda: ${plant.faseLunarPoda}` : null].filter(Boolean).join(' · ') || 'Sem detalhe adicional.',
        actionLabel: 'Abrir Wiki'
      };
    }
  }
  if (kind === 'hash') {
    const canteiro = index.canteiros.find(item => referenceMatches(item.nome, name) || referenceMatches(item.codigo ?? '', name));
    if (canteiro) {
      const horta = index.hortas.find(item => item.id === canteiro.hortaId);
      return {
        title: canteiro.nome,
        subtitle: `Canteiro${horta ? ` · ${horta.nome}` : ''}`,
        detail: [canteiro.codigo, canteiro.tipoSolo, canteiro.areaM2 !== null ? `${canteiro.areaM2} m²` : null].filter(Boolean).join(' · ') || 'Sem detalhe adicional.',
        actionLabel: 'Abrir Hortas',
        context: { hortaId: canteiro.hortaId, canteiroId: canteiro.id }
      };
    }
    const horta = index.hortas.find(item => referenceMatches(item.nome, name));
    if (horta) {
      return {
        title: horta.nome,
        subtitle: `Horta · ${horta.tipo}`,
        detail: [horta.localizacao, horta.areaM2 !== null ? `${horta.areaM2} m²` : null].filter(Boolean).join(' · ') || 'Sem localização.',
        actionLabel: 'Abrir Hortas',
        context: { hortaId: horta.id }
      };
    }
  }
  if (kind === 'tarefa') {
    return {
      title: `@${name}`,
      subtitle: 'Menção de tarefa',
      detail: 'As tarefas são derivadas no Início a partir da lua, da Wiki e do estado das Hortas.',
      actionLabel: 'Abrir Início'
    };
  }
  return {
    title: name,
    subtitle: 'Referência não encontrada',
    detail: 'Abre o canal correspondente para procurar ou criar o registo.',
    actionLabel: 'Abrir canal'
  };
}

function MentionDrawer({ mention, index, onClose, onOpen }: {
  mention: { kind: InternalLinkKind; name: string } | null;
  index: MentionIndex;
  onClose: () => void;
  onOpen?: (kind: InternalLinkKind, name: string, context?: { hortaId?: string | null; canteiroId?: string | null }) => void;
}) {
  useEffect(() => {
    if (!mention) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [mention, onClose]);

  if (!mention) return null;
  const target = resolveMention(mention.kind, mention.name, index);
  const open = () => {
    onOpen?.(mention.kind, mention.name, target.context);
    onClose();
  };
  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="mention-preview-title"
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[80] rounded-xl border border-white/10 bg-rd-card/95 p-4 shadow-2xl shadow-black/50 backdrop-blur md:bottom-6 md:left-auto md:right-6 md:w-96"
    >
      <p className="text-[10px] font-black uppercase tracking-[0.16em] text-rd-primary">Pré-visualização</p>
      <h3 id="mention-preview-title" className="mt-1 text-lg font-black">{target.title}</h3>
      <p className="mt-0.5 text-xs font-semibold text-rd-muted">{target.subtitle}</p>
      <p className="mt-2 text-sm leading-6 text-rd-muted">{target.detail}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Fechar</Button>
        <Button onClick={open} autoFocus>{target.actionLabel}</Button>
      </div>
    </aside>
  );
}

export function NotebookView({ focusQuery = '', onInternalLink, createDocSignal = 0 }: {
  focusQuery?: string;
  onInternalLink?: (kind: InternalLinkKind, name: string, context?: { hortaId?: string | null; canteiroId?: string | null }) => void;
  createDocSignal?: number;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const media = useMemo(() => new MediaService(repos.anexos), [repos.anexos]);
  const [query, setQuery] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null | undefined>(undefined);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [editingDoc, setEditingDoc] = useState<CadernoDoc | null | undefined>(undefined);
  const [folderModal, setFolderModal] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [quickFilter, setQuickFilter] = useState<'all' | 'favoritos' | 'fixados'>('all');
  const [mention, setMention] = useState<{ kind: InternalLinkKind; name: string } | null>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusQuery) setQuery(focusQuery);
  }, [focusQuery]);

  useEffect(() => {
    if (createDocSignal > 0) setEditingDoc(null);
  }, [createDocSignal]);

  const folders = useAsyncData(() => repos.cadernoPastas.listOrdered(), []);
  const docs = useAsyncData(() => {
    if (query.trim()) return repos.cadernoDocs.search(query);
    if (selectedFolderId === undefined) return repos.cadernoDocs.listActive(100);
    return repos.cadernoDocs.listByPasta(selectedFolderId);
  }, [query, selectedFolderId]);
  const selectedDoc = docs.data?.find(doc => doc.id === selectedDocId) ?? null;
  const visibleDocs = (docs.data ?? []).filter(doc => quickFilter === 'all' || (quickFilter === 'favoritos' ? doc.favorito : doc.fixado));
  const revisions = useAsyncData(() => selectedDocId ? repos.cadernoRevisoes.listByDoc(selectedDocId, 40) : Promise.resolve([]), [selectedDocId]);
  const anexos = useAsyncData(() => selectedDocId ? repos.anexos.listByEntity('caderno_doc', selectedDocId) : Promise.resolve([]), [selectedDocId]);
  const mentionIndex = useAsyncData(async () => {
    const [hortas, canteiros, wiki] = await Promise.all([
      repos.hortas.listActive(200),
      repos.canteiros.listActive(2000),
      repos.wiki.listActive(2000)
    ]);
    return { hortas, canteiros, wiki } satisfies MentionIndex;
  }, []);

  useEffect(() => {
    setHistoryOpen(false);
    setMention(null);
  }, [selectedDocId]);

  async function toggleFavorito(): Promise<void> {
    if (!selectedDoc) return;
    try {
      await repos.cadernoDocs.toggleFavorito(selectedDoc.id);
      docs.reload();
      haptic(8);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível alterar o favorito.', 'error');
    }
  }

  async function toggleFixado(): Promise<void> {
    if (!selectedDoc) return;
    try {
      await repos.cadernoDocs.toggleFixado(selectedDoc.id);
      docs.reload();
      haptic(8);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível alterar o destaque.', 'error');
    }
  }

  async function deleteDoc(): Promise<void> {
    if (!selectedDoc || !confirm(`Apagar “${selectedDoc.titulo}”?`)) return;
    try {
      await repos.cadernoDocs.softDelete(selectedDoc.id);
      setSelectedDocId(null);
      docs.reload();
      showToast('Documento movido para soft-delete.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar o documento.', 'error');
    }
  }

  async function uploadAttachments(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (!selectedDoc || !files.length) return;
    try {
      for (const file of files) {
        await media.save({ entidadeTipo: 'caderno_doc', entidadeId: selectedDoc.id, file, nomeOriginal: file.name });
      }
      anexos.reload();
      haptic(10);
      showToast(`${files.length} anexo(s) guardado(s).`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar o anexo.', 'error');
    }
  }

  async function deleteAttachment(id: string): Promise<void> {
    if (!confirm('Apagar este anexo?')) return;
    try {
      await repos.anexos.softDelete(id);
      anexos.reload();
      showToast('Anexo apagado.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar o anexo.', 'error');
    }
  }

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Biblioteca pessoal</p>
          <h2 className="mt-1 text-2xl font-black">Caderno de campo</h2>
          <p className="mt-1 text-sm text-rd-muted">Documentos, guias e notas com Markdown, anexos e ligações internas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setFolderModal(true)}>＋ Pasta</Button>
          <Button onClick={() => setEditingDoc(null)}>＋ Documento</Button>
        </div>
      </header>

      <div className="rounded-xl border border-white/10 bg-rd-card/60 p-3">
        <input className={controlClass} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Pesquisar no caderno…" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_400px]">
        <aside className="grid content-start gap-2">
          <button type="button" onClick={() => setSelectedFolderId(undefined)} className={`min-h-11 rounded-lg px-3 text-left text-sm font-semibold ${selectedFolderId === undefined ? 'bg-rd-primary/15 text-rd-primary' : 'text-rd-muted hover:bg-white/5'}`}>Todas as notas</button>
          <button type="button" onClick={() => setSelectedFolderId(null)} className={`min-h-11 rounded-lg px-3 text-left text-sm font-semibold ${selectedFolderId === null ? 'bg-rd-primary/15 text-rd-primary' : 'text-rd-muted hover:bg-white/5'}`}>Sem pasta</button>
          {folders.data?.map(folder => (
            <button key={folder.id} type="button" onClick={() => setSelectedFolderId(folder.id)} className={`min-h-11 rounded-lg px-3 text-left text-sm font-semibold ${selectedFolderId === folder.id ? 'bg-rd-primary/15 text-rd-primary' : 'text-rd-muted hover:bg-white/5'}`}>📁 {folder.nome}</button>
          ))}
        </aside>

        <div className="grid content-start gap-2">
          <div className="flex flex-wrap gap-1">
            {(['all', 'favoritos', 'fixados'] as const).map(filter => (
              <Button key={filter} variant={quickFilter === filter ? 'primary' : 'ghost'} onClick={() => setQuickFilter(filter)}>
                {filter === 'all' ? 'Todas' : filter === 'favoritos' ? '★ Favoritos' : '📌 Fixados'}
              </Button>
            ))}
          </div>
          {docs.loading && !docs.data ? <SkeletonList rows={3} /> : null}
          {visibleDocs.map(doc => (
            <button key={doc.id} type="button" onClick={() => setSelectedDocId(doc.id)} className={`rounded-xl border p-4 text-left transition ${selectedDocId === doc.id ? 'border-rd-primary bg-rd-primary/10' : 'border-white/10 bg-rd-card/60 hover:bg-white/5'}`}>
              <div className="flex items-start justify-between gap-2">
                <strong className="min-w-0 truncate">{doc.fixado ? '📌 ' : ''}{doc.favorito ? '★ ' : ''}{doc.titulo}</strong>
                <span className="shrink-0 text-[10px] text-rd-muted">{formatDateTime(doc.updatedAt)}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-rd-muted">{doc.conteudoMd || 'Sem conteúdo.'}</p>
              {doc.tags.length ? <div className="mt-2 flex flex-wrap gap-1">{doc.tags.slice(0, 5).map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div> : null}
            </button>
          ))}
          {!docs.loading && !visibleDocs.length ? <EmptyState icon="📚" title="Sem documentos" description="Cria uma nota, muda de pasta ou limpa o filtro." action={<Button onClick={() => setEditingDoc(null)}>Novo documento</Button>} /> : null}
        </div>

        <aside className="grid content-start gap-3">
          {selectedDoc ? (
            <article className="rounded-xl border border-white/10 bg-rd-card/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-black">{selectedDoc.titulo}</h3>
                  <p className="text-xs text-rd-muted">Atualizado {formatDateTime(selectedDoc.updatedAt)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" onClick={toggleFavorito} aria-label="Alternar favorito">{selectedDoc.favorito ? '★' : '☆'}</Button>
                  <Button variant="ghost" onClick={toggleFixado} aria-label="Alternar fixado">{selectedDoc.fixado ? '📌' : '📍'}</Button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">{selectedDoc.tags.map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div>
              <div className="mt-4 rounded-lg border border-white/5 bg-black/20 p-3">
                <MarkdownPreview markdown={selectedDoc.conteudoMd || '_Sem conteúdo._'} onInternalLink={(kind, name) => setMention({ kind, name })} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                <Button variant="secondary" onClick={() => setEditingDoc(selectedDoc)}>Editar</Button>
                <Button variant="secondary" onClick={() => attachmentInput.current?.click()}>＋ Anexo</Button>
                <Button variant="danger" onClick={deleteDoc}>Apagar</Button>
                <input ref={attachmentInput} type="file" accept="image/*,.pdf,application/pdf" multiple className="hidden" onChange={uploadAttachments} />
              </div>

              <section className="mt-4 grid gap-2">
                <h4 className="text-xs font-black uppercase tracking-wide text-rd-muted">Anexos ({anexos.data?.length ?? 0})</h4>
                {anexos.data?.map(anexo => <AttachmentItem key={anexo.id} anexo={anexo} onDelete={deleteAttachment} />)}
                {!anexos.loading && !anexos.data?.length ? <p className="text-xs text-rd-muted">Sem anexos. PDFs e imagens ficam guardados localmente.</p> : null}
              </section>

              <div className="mt-4 border-t border-white/10 pt-3">
                <Button variant="ghost" onClick={() => setHistoryOpen(value => !value)}>{historyOpen ? 'Esconder histórico' : 'Ver histórico'}</Button>
                {historyOpen ? <div className="mt-3"><RevisionHistory title={selectedDoc.titulo} revisions={revisions.data ?? []} /></div> : null}
              </div>
            </article>
          ) : (
            <EmptyState icon="📝" title="Seleciona um documento" description="O conteúdo, anexos e revisões aparecem aqui." />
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

      <MentionDrawer
        mention={mention}
        index={mentionIndex.data ?? { hortas: [], canteiros: [], wiki: [] }}
        onClose={() => setMention(null)}
        onOpen={onInternalLink}
      />
    </section>
  );
}
