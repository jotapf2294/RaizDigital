import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createBase } from '@/domain/base';
import type { AnexoMedia, CadernoDoc, CadernoPasta, Canteiro, Horta, WikiPlanta } from '@/domain/entities';
import { referenceMatches, type InternalLinkKind } from '@/domain/internal-links';
import { MediaService } from '@/media/media-service';
import { useDatabase } from '../context/DatabaseContext';
import { useAsyncData } from '../hooks/useAsyncData';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatBytes, formatDateTime } from '../lib/format';
import { haptic } from '../lib/haptic';
import { PAGE_SIZE_OPTIONS, pageNumbers } from '../lib/pagination';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { Field, controlClass } from '../components/Field';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { Modal } from '../components/Modal';
import { RevisionHistory } from '../components/RevisionHistory';
import { SkeletonList } from '../components/Skeleton';
import { useToast } from '../components/Toast';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseList(value: string): string[] {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

/** Verdadeiro se `candidateId` estiver algures por baixo de `rootId` na árvore de pastas. */
function isDescendantOf(candidateId: string, rootId: string | null, folders: CadernoPasta[]): boolean {
  if (!rootId) return false;
  const byId = new Map(folders.map(item => [item.id, item]));
  const visited = new Set<string>();
  let ancestorId: string | null = candidateId;
  while (ancestorId && !visited.has(ancestorId)) {
    if (ancestorId === rootId) return true;
    visited.add(ancestorId);
    ancestorId = byId.get(ancestorId)?.pastaPaiId ?? null;
  }
  return false;
}

/** Reduz o Markdown a texto corrido para o resumo da lista de tópicos. */
function plainSummary(markdown: string, maxLength = 220): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_~`]{1,3}/g, '')
    .replace(/^\s*[-+*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'Sem conteúdo.';
  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text;
}

/** Fixados primeiro, depois do mais recente para o mais antigo. */
function sortTopics(docs: CadernoDoc[]): CadernoDoc[] {
  return [...docs].sort((a, b) => {
    if (a.fixado !== b.fixado) return a.fixado ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

const FOLDER_ICONS = [
  '📁', '🗂️', '📂', '💬', '🧵', '🏷️',
  '🌱', '🌿', '🍅', '🥕', '🍋', '🌻',
  '🍄', '📚', '📝', '🧪', '🪴', '🌳',
  '🐛', '💧', '🌾', '🧺', '⭐', '❓'
];

type NotebookRoute =
  | { kind: 'home' }
  | { kind: 'all' }
  | { kind: 'folder'; folderId: string | null };

// ---------------------------------------------------------------------------
// FolderForm (criar / editar)
// ---------------------------------------------------------------------------

function FolderForm({ folders, folder, onCancel, onSaved }: {
  folders: CadernoPasta[];
  folder: CadernoPasta | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { repos } = useDatabase();
  const { showToast } = useToast();
  const [nome, setNome] = useState(folder?.nome ?? '');
  const [paiId, setPaiId] = useState<string | null>(folder?.pastaPaiId ?? null);
  const [icone, setIcone] = useState(folder?.icone ?? '📁');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(folder);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nome.trim()) {
      setError('Indica o nome da pasta.');
      return;
    }
    if (paiId === folder?.id) {
      setError('Uma pasta não pode ser filha de si mesma.');
      return;
    }
    // Impede ciclos (A → B → A): sobe pela cadeia de mães a partir do pai escolhido.
    if (folder && paiId) {
      const byId = new Map(folders.map(item => [item.id, item]));
      const visited = new Set<string>();
      let ancestorId: string | null = paiId;
      while (ancestorId) {
        if (ancestorId === folder.id) {
          setError('Uma pasta não pode ser filha de uma própria subpasta.');
          return;
        }
        if (visited.has(ancestorId)) break;
        visited.add(ancestorId);
        ancestorId = byId.get(ancestorId)?.pastaPaiId ?? null;
      }
    }
    setBusy(true);
    setError(null);
    try {
      if (folder) {
        await repos.cadernoPastas.update({ ...folder, nome: nome.trim(), pastaPaiId: paiId, icone: icone.trim() || '📁' });
      } else {
        await repos.cadernoPastas.create({
          ...createBase(),
          nome: nome.trim(),
          pastaPaiId: paiId,
          ordem: Date.now(),
          icone: icone.trim() || '📁'
        });
      }
      haptic(12);
      showToast(isEdit ? 'Pasta atualizada.' : 'Pasta criada.', 'success');
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível guardar a pasta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Nome *"><input className={controlClass} value={nome} onChange={event => setNome(event.target.value)} autoFocus /></Field>
      <Field label="Ícone / emoji">
        <div className="flex flex-wrap gap-1">
          {FOLDER_ICONS.map(icon => (
            <button
              key={icon}
              type="button"
              onClick={() => setIcone(icon)}
              className={`grid h-10 w-10 place-items-center rounded-lg text-lg transition ${icone === icon ? 'bg-rd-primary/20 ring-1 ring-rd-primary' : 'bg-white/5 hover:bg-white/10'}`}
            >
              {icon}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-black/25 text-xl" aria-hidden="true">{icone || '📁'}</span>
          <input className={controlClass} value={icone} maxLength={16} onChange={event => setIcone(event.target.value)} placeholder="Ou escreve o teu emoji" aria-label="Emoji personalizado da pasta" />
        </div>
      </Field>
      <Field label="Pasta mãe">
        <select className={controlClass} value={paiId ?? ''} onChange={event => setPaiId(event.target.value || null)}>
          <option value="">Sem pasta mãe (raiz)</option>
          {folders.filter(item => item.id !== folder?.id && !isDescendantOf(item.id, folder?.id ?? null, folders)).map(item => <option key={item.id} value={item.id}>{item.icone || '📁'} {item.nome}</option>)}
        </select>
      </Field>
      {error ? <p className="rounded-lg border border-rd-danger/30 bg-rd-danger/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? 'A guardar…' : isEdit ? 'Guardar alterações' : 'Criar pasta'}</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// DocForm
// ---------------------------------------------------------------------------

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
  const [pastaId, setPastaId] = useState(doc?.pastaId ?? defaultFolderId ?? null);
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
        pastaId,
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
        <select className={controlClass} value={pastaId ?? ''} onChange={event => setPastaId(event.target.value || null)}>
          <option value="">Sem pasta</option>
          {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.icone || '📁'} {folder.nome}</option>)}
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

// ---------------------------------------------------------------------------
// AttachmentItem
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Mention types & helpers
// ---------------------------------------------------------------------------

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

function MentionPreview({ mention, index, onClose, onOpen }: {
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
      aria-labelledby="mention-preview-title"
      className="rounded-xl border border-rd-primary/30 bg-rd-primary/5 p-3"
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

// ---------------------------------------------------------------------------
// TopicRow — item da lista de tópicos (estilo thread de fórum)
// ---------------------------------------------------------------------------

function TopicRow({ doc, folderName, anexoCount, selected, onOpen }: {
  doc: CadernoDoc;
  folderName: string | null;
  anexoCount: number;
  selected: boolean;
  onOpen: () => void;
}) {
  const estado = doc.fixado ? '📌' : doc.favorito ? '★' : '📝';
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${selected ? 'border-rd-primary bg-rd-primary/10 shadow-lg shadow-rd-primary/5' : 'border-white/10 bg-rd-card/60 hover:border-rd-primary/30 hover:bg-white/5'}`}
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-lg ${selected ? 'bg-rd-primary text-white' : 'bg-black/30'}`} aria-hidden="true">{estado}</span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <strong className="min-w-0 truncate">{doc.titulo}</strong>
          {doc.fixado ? <span className="rounded-full bg-rd-primary/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-rd-primary">Fixado</span> : null}
          {doc.favorito && !doc.fixado ? <span className="rounded-full bg-yellow-400/10 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-yellow-300">Favorito</span> : null}
        </span>
        <span className="line-clamp-2 text-sm leading-5 text-rd-muted">{plainSummary(doc.conteudoMd)}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-semibold text-rd-muted">
          <time dateTime={doc.updatedAt}>{formatDateTime(doc.updatedAt)}</time>
          {folderName ? <><span aria-hidden="true">·</span><span className="text-rd-primary/80">📁 {folderName}</span></> : null}
          {anexoCount > 0 ? <><span aria-hidden="true">·</span><span>📎 {anexoCount}</span></> : null}
          {doc.tags.length ? (
            <span className="flex flex-wrap gap-1">
              {doc.tags.slice(0, 4).map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-1.5 py-0.5 font-bold text-rd-green">{tag}</span>)}
              {doc.tags.length > 4 ? <span className="text-rd-muted">+{doc.tags.length - 4}</span> : null}
            </span>
          ) : null}
        </span>
      </span>
      <span className="mt-1 shrink-0 text-rd-muted transition group-hover:translate-x-0.5" aria-hidden="true">›</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// CategoryCard — cartão de categoria (pasta) na vista de fórum
// ---------------------------------------------------------------------------

function CategoryCard({ folder, childFolders, topics, onOpen, onOpenTopic, onOpenChild, onDeleteChild }: {
  folder: CadernoPasta & { documentos?: number };
  childFolders: CadernoPasta[];
  topics: CadernoDoc[];
  onOpen: () => void;
  onOpenTopic: (docId: string) => void;
  onOpenChild: (folderId: string) => void;
  onDeleteChild: (folder: CadernoPasta) => void;
}) {
  const count = folder.documentos ?? 0;
  return (
    <article className="grid min-w-0 content-start gap-2.5 overflow-hidden rounded-2xl border border-white/10 bg-rd-card/70 p-3.5 transition hover:border-rd-primary/40 hover:shadow-lg hover:shadow-rd-primary/5">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpen}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rd-primary/30 to-rd-primary/5 text-2xl transition hover:scale-105"
          aria-label={`Abrir ${folder.nome}`}
        >
          {folder.icone || '📁'}
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onOpen} className="block w-full min-w-0 text-left">
            <strong className="block truncate text-sm font-black leading-tight">{folder.nome}</strong>
          </button>
          <p className="truncate text-[10px] font-semibold text-rd-muted">
            {count} {count === 1 ? 'tópico' : 'tópicos'}
            {childFolders.length ? ` · ${childFolders.length} subpasta${childFolders.length > 1 ? 's' : ''}` : ''}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-sm text-rd-muted transition group-hover:bg-rd-primary group-hover:text-white"
        >
          ›
        </span>
      </div>

      {childFolders.length ? (
        <div className="flex min-w-0 flex-wrap gap-1">
          {childFolders.map(child => (
            <span key={child.id} className="flex min-w-0 items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold text-rd-muted">
              <button type="button" onClick={() => onOpenChild(child.id)} className="min-w-0 truncate hover:text-rd-text">{child.icone || '📁'} {child.nome}</button>
              <button type="button" onClick={() => onDeleteChild(child)} aria-label={`Apagar subpasta ${child.nome}`} className="shrink-0 text-red-300/70 hover:text-red-300">✕</button>
            </span>
          ))}
        </div>
      ) : null}

      {topics.length ? (
        <ul className="grid min-w-0 gap-0.5 border-t border-white/5 pt-1.5">
          {topics.slice(0, 3).map(topic => (
            <li key={topic.id} className="min-w-0">
              <button type="button" onClick={() => onOpenTopic(topic.id)} className="flex w-full min-w-0 items-baseline gap-1.5 rounded px-1.5 py-1 text-left transition hover:bg-white/5">
                <span className="shrink-0 text-[10px]" aria-hidden="true">{topic.fixado ? '📌' : topic.favorito ? '★' : '📄'}</span>
                <span className="min-w-0 flex-1 truncate text-[11px] font-semibold leading-tight">{topic.titulo}</span>
                <span className="shrink-0 text-[9px] tabular-nums text-rd-muted">{formatDateTime(topic.updatedAt).split(',')[0]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-white/5 pt-1.5 text-[10px] italic text-rd-muted">Sem tópicos ainda.</p>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// NotebookView
// ---------------------------------------------------------------------------

export function NotebookView({ onInternalLink }: {
  onInternalLink?: (kind: InternalLinkKind, name: string, context?: { hortaId?: string | null; canteiroId?: string | null }) => void;
}) {
  const { db, repos } = useDatabase();
  const { showToast } = useToast();
  const media = useMemo(() => new MediaService(repos.anexos), [repos.anexos]);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query);
  const [route, setRoute] = useState<NotebookRoute>({ kind: 'home' });
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [editingDoc, setEditingDoc] = useState<CadernoDoc | null | undefined>(undefined);
  const [folderModal, setFolderModal] = useState<CadernoPasta | null | undefined>(undefined);
  const [quickFilter, setQuickFilter] = useState<'all' | 'favoritos' | 'fixados'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [mention, setMention] = useState<{ kind: InternalLinkKind; name: string } | null>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPage(1);
  }, [query, route, quickFilter, pageSize]);

  const goHome = () => setRoute({ kind: 'home' });

  // Pastas com contagem de documentos + total sem pasta
  const folders = useAsyncData(async () => {
    const [list, semPasta] = await Promise.all([
      repos.cadernoPastas.listOrderedWithCounts(),
      repos.cadernoPastas.countDocsByPasta(null)
    ]);
    return { list, semPasta };
  }, []);
  const allFolders = folders.data?.list ?? [];
  const semPastaCount = folders.data?.semPasta ?? 0;
  const rootFolders = allFolders.filter(f => !f.pastaPaiId);
  const childFolders = allFolders.filter(f => Boolean(f.pastaPaiId));
  const totalTopics = allFolders.reduce((sum, folder) => sum + (folder.documentos ?? 0), 0) + semPastaCount;

  // Tópicos: pesquisa > pasta > tudo (pesquisa com debounce para não varrer a BD a cada tecla)
  const searching = debouncedQuery.trim().length > 0;
  const docs = useAsyncData(() => {
    if (searching) return repos.cadernoDocs.search(debouncedQuery);
    if (route.kind === 'folder') return repos.cadernoDocs.listByPasta(route.folderId);
    return repos.cadernoDocs.listActive(500);
  }, [debouncedQuery, route]);

  const selectedDoc = docs.data?.find(doc => doc.id === selectedDocId) ?? null;
  const folderOf = (doc: CadernoDoc) => allFolders.find(f => f.id === doc.pastaId)?.nome ?? null;

  // Contagem de anexos dos tópicos visíveis (para a lista)
  const [pageDocs, setPageDocs] = useState<CadernoDoc[]>([]);
  const anexoCounts = useAsyncData(async () => {
    const ids = new Set(pageDocs.map(doc => doc.id));
    if (!ids.size) return {} as Record<string, number>;
    const rows = await db.anexosMedia
      .where('entidadeTipo').equals('caderno_doc')
      .filter(row => ids.has(row.entidadeId) && !row.deletedAt)
      .toArray();
    return rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.entidadeId] = (acc[row.entidadeId] ?? 0) + 1;
      return acc;
    }, {});
  }, [pageDocs.map(doc => doc.id).join('|')]);

  // Filtragem, ordenação e paginação da lista
  const filtered = sortTopics((docs.data ?? []).filter(
    doc => quickFilter === 'all' || (quickFilter === 'favoritos' ? doc.favorito : doc.fixado)
  ));
  const totalDocs = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalDocs / pageSize));
  const safePage = Math.min(page, totalPages);
  const currentPageDocs = searching || route.kind !== 'home'
    ? filtered.slice((safePage - 1) * pageSize, safePage * pageSize)
    : filtered;

  useEffect(() => {
    setPageDocs(currentPageDocs);
    // currentPageDocs é derivado; a key da query cobre a mudança
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPageDocs.map(doc => doc.id).join('|')]);

  // Vista de fórum: últimos tópicos globais e agrupamento por pasta
  const recentTopics = useMemo(() => sortTopics(docs.data ?? []).slice(0, 6), [docs.data]);
  const topicsByFolder = useMemo(() => {
    const map = new Map<string, CadernoDoc[]>();
    for (const doc of docs.data ?? []) {
      if (!doc.pastaId) continue;
      const list = map.get(doc.pastaId) ?? [];
      list.push(doc);
      map.set(doc.pastaId, list);
    }
    for (const [key, list] of map) map.set(key, sortTopics(list));
    return map;
  }, [docs.data]);

  // Breadcrumb da pasta aberta
  const selectedFolder = route.kind === 'folder' && route.folderId
    ? allFolders.find(f => f.id === route.folderId) ?? null
    : null;
  const breadcrumbs = useMemo(() => {
    const chain: CadernoPasta[] = [];
    let current = selectedFolder;
    while (current) {
      chain.unshift(current);
      current = current.pastaPaiId ? allFolders.find(f => f.id === current!.pastaPaiId) ?? null : null;
    }
    return chain;
  }, [selectedFolder, allFolders]);

  const revisions = useAsyncData(() => selectedDocId ? repos.cadernoRevisoes.listByDoc(selectedDocId, 40) : Promise.resolve([]), [selectedDocId]);
  const anexos = useAsyncData(() => selectedDocId ? repos.anexos.listByEntity('caderno_doc', selectedDocId) : Promise.resolve([]), [selectedDocId]);
  const mentionIndex = useAsyncData(async () => {
    const [hortas, canteiros, wiki] = await Promise.all([
      repos.hortas.listActive(200),
      repos.canteiros.listActive(2000),
      repos.wiki.listActive(2000)
    ]);
    return { hortas, canteiros, wiki } satisfies MentionIndex;
  }, [Boolean(selectedDocId && mention)]);

  useEffect(() => {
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
      anexoCounts.reload();
      haptic(10);
      showToast(`${files.length} anexo(s) guardado(s).`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar o anexo.', 'error');
    }
  }

  async function deleteFolder(folder: CadernoPasta): Promise<void> {
    if (!confirm(`Apagar a pasta “${folder.nome}”? Os documentos e subpastas passam para a raiz.`)) return;
    try {
      const descendantIds = new Set<string>();
      const collectDescendants = (id: string) => {
        for (const child of childFolders.filter(f => f.pastaPaiId === id)) {
          if (descendantIds.has(child.id)) continue; // defesa contra ciclos legados
          descendantIds.add(child.id);
          collectDescendants(child.id);
        }
      };
      collectDescendants(folder.id);

      const docsInFolder = await repos.cadernoDocs.listByPasta(folder.id);
      for (const doc of docsInFolder) await repos.cadernoDocs.update({ ...doc, pastaId: null });

      for (const childId of descendantIds) {
        const child = allFolders.find(f => f.id === childId);
        if (child) await repos.cadernoPastas.update({ ...child, pastaPaiId: null });
      }

      await repos.cadernoPastas.softDelete(folder.id);
      if (route.kind === 'folder' && (route.folderId === folder.id || descendantIds.has(route.folderId ?? ''))) {
        setRoute({ kind: 'home' });
      }
      folders.reload();
      docs.reload();
      haptic(10);
      showToast('Pasta apagada.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar a pasta.', 'error');
    }
  }

  async function deleteAttachment(id: string): Promise<void> {
    if (!confirm('Apagar este anexo?')) return;
    try {
      await repos.anexos.softDelete(id);
      anexos.reload();
      anexoCounts.reload();
      showToast('Anexo apagado.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível apagar o anexo.', 'error');
    }
  }

  const defaultFolderId = route.kind === 'folder' ? route.folderId : null;
  const isEditingFolder = folderModal !== undefined;
  const isEditingDoc = editingDoc !== undefined;

  const filterChips = (
    <div className="flex flex-wrap gap-1">
      {(['all', 'favoritos', 'fixados'] as const).map(filter => (
        <button
          key={filter}
          type="button"
          onClick={() => setQuickFilter(filter)}
          className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${quickFilter === filter ? 'bg-rd-primary text-white' : 'bg-white/5 text-rd-muted hover:bg-white/10 hover:text-rd-text'}`}
        >
          {filter === 'all' ? 'Todas' : filter === 'favoritos' ? '★ Favoritos' : '📌 Fixados'}
        </button>
      ))}
    </div>
  );

  const pagination = totalDocs > 0 && (searching || route.kind !== 'home') ? (
    <nav aria-label="Paginação do Caderno" className="mt-2 flex flex-col gap-2 rounded-lg border border-white/10 bg-black/20 p-2 text-xs text-rd-muted">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{totalDocs} tópico{totalDocs === 1 ? '' : 's'} · página {safePage} de {totalPages}</span>
        <label className="flex items-center gap-1">
          Mostrar
          <select className="min-h-9 rounded-lg border border-white/10 bg-black/30 px-2 text-xs text-rd-text" value={pageSize} onChange={event => setPageSize(Number(event.target.value))}>
            {PAGE_SIZE_OPTIONS.map(size => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" aria-label="Página anterior" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} className="grid h-10 w-10 place-items-center rounded-lg bg-white/5 text-sm transition enabled:hover:bg-white/10 disabled:opacity-30">←</button>
        {pageNumbers(safePage, totalPages).map((value, index) => value === 'ellipsis'
          ? <span key={`ellipsis-${index}`} className="px-1">…</span>
          : (
            <button
              key={value}
              type="button"
              onClick={() => setPage(value)}
              aria-current={value === safePage ? 'page' : undefined}
              className={`grid h-10 min-w-10 place-items-center rounded-lg text-xs font-bold transition ${value === safePage ? 'bg-rd-primary text-white' : 'bg-white/5 text-rd-muted hover:bg-white/10 hover:text-rd-text'}`}
            >
              {value}
            </button>
          ))}
        <button type="button" aria-label="Página seguinte" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} className="grid h-10 w-10 place-items-center rounded-lg bg-white/5 text-sm transition enabled:hover:bg-white/10 disabled:opacity-30">→</button>
      </div>
    </nav>
  ) : null;

  const topicList = (list: CadernoDoc[], showFolder = false) => list.map(doc => (
    <TopicRow
      key={doc.id}
      doc={doc}
      folderName={showFolder ? folderOf(doc) : null}
      anexoCount={anexoCounts.data?.[doc.id] ?? 0}
      selected={selectedDocId === doc.id}
      onOpen={() => setSelectedDocId(doc.id)}
    />
  ));

  // -------------------------------------------------------------------------
  // Vista de fórum (home)
  // -------------------------------------------------------------------------
  const forumHome = (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-rd-muted"><span aria-hidden="true">⏱</span>Continuar a ler</h3>
          <button type="button" onClick={() => setRoute({ kind: 'all' })} className="text-xs font-bold text-rd-primary hover:underline">Ver todos os {totalTopics} tópicos →</button>
        </div>
        {docs.loading && !docs.data ? <SkeletonList rows={3} /> : null}
        {recentTopics.length ? (
          <div className="grid gap-2 md:grid-cols-2">
            {topicList(recentTopics.slice(0, 4), true)}
          </div>
        ) : (
          <EmptyState icon="📚" title="Caderno vazio" description="Cria a tua primeira nota ou repõe os guias práticos." action={<Button onClick={() => setEditingDoc(null)}>Novo documento</Button>} />
        )}
      </section>

      <section className="grid gap-3">
        <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-rd-muted"><span aria-hidden="true">🗂️</span>Categorias</h3>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rootFolders.map(folder => (
            <CategoryCard
              key={folder.id}
              folder={folder}
              childFolders={childFolders.filter(child => child.pastaPaiId === folder.id)}
              topics={topicsByFolder.get(folder.id) ?? []}
              onOpen={() => setRoute({ kind: 'folder', folderId: folder.id })}
              onOpenTopic={docId => setSelectedDocId(docId)}
              onOpenChild={folderId => setRoute({ kind: 'folder', folderId })}
              onDeleteChild={deleteFolder}
            />
          ))}
          <article className="grid min-w-0 gap-3 overflow-hidden rounded-2xl border border-dashed border-white/15 bg-black/10 p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/5 text-3xl" aria-hidden="true">📄</span>
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-base font-black">Sem pasta</strong>
                <p className="mt-0.5 text-xs font-semibold text-rd-muted">{semPastaCount} {semPastaCount === 1 ? 'tópico' : 'tópicos'} avulsos</p>
              </div>
            </div>
            <Button variant="secondary" onClick={() => setRoute({ kind: 'folder', folderId: null })}>Ver tópicos →</Button>
          </article>
          <article className="grid min-w-0 gap-3 overflow-hidden rounded-2xl border border-dashed border-white/15 bg-black/10 p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/5 text-3xl" aria-hidden="true">🗂️</span>
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-base font-black">Todos os tópicos</strong>
                <p className="mt-0.5 text-xs font-semibold text-rd-muted">{totalTopics} no total</p>
              </div>
            </div>
            <Button variant="secondary" onClick={() => setRoute({ kind: 'all' })}>Ver todos →</Button>
          </article>
        </div>
      </section>
    </div>
  );

  // -------------------------------------------------------------------------
  // Lista (pasta, tudo ou pesquisa)
  // -------------------------------------------------------------------------
  const showList = searching || route.kind !== 'home';
  const listTitle = searching
    ? `Resultados para “${query.trim()}”`
    : route.kind === 'all'
      ? 'Todos os tópicos'
      : route.kind === 'folder' && route.folderId === null
        ? 'Sem pasta'
        : selectedFolder?.nome ?? 'Tópicos';

  const listHeader = showList ? (
    <div className="grid gap-3">
      {route.kind === 'folder' || searching ? (
        <nav aria-label="Navegação do Caderno" className="flex flex-wrap items-center gap-1 text-xs font-semibold text-rd-muted">
          <button type="button" onClick={() => { setQuery(''); goHome(); }} className="rounded px-1.5 py-1 hover:bg-white/5 hover:text-rd-text">📚 Caderno</button>
          {breadcrumbs.map(crumb => (
            <span key={crumb.id} className="flex items-center gap-1">
              <span aria-hidden="true">›</span>
              <button type="button" onClick={() => { setQuery(''); setRoute({ kind: 'folder', folderId: crumb.id }); }} className="rounded px-1.5 py-1 hover:bg-white/5 hover:text-rd-text">{crumb.icone || '📁'} {crumb.nome}</button>
            </span>
          ))}
          {searching ? <><span aria-hidden="true">›</span><span className="rounded px-1.5 py-1 text-rd-primary">🔎 {query.trim()}</span></> : null}
          {!searching && route.kind === 'folder' && route.folderId === null ? <><span aria-hidden="true">›</span><span className="rounded px-1.5 py-1 text-rd-primary">📄 Sem pasta</span></> : null}
        </nav>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {route.kind === 'folder' && selectedFolder ? (
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rd-primary/30 to-rd-primary/5 text-2xl" aria-hidden="true">{selectedFolder.icone || '📁'}</span>
          ) : null}
          <div>
            <h3 className="text-lg font-black">{listTitle}</h3>
            <p className="text-xs font-semibold text-rd-muted">{totalDocs} tópico{totalDocs === 1 ? '' : 's'}{route.kind === 'folder' && !searching ? ' nesta pasta' : ''}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {route.kind === 'folder' ? (
            <>
              <Button variant="secondary" onClick={() => setFolderModal(selectedFolder)}>✏️ Editar pasta</Button>
              {selectedFolder ? <Button variant="ghost" onClick={() => deleteFolder(selectedFolder)}>🗑️ Apagar</Button> : null}
            </>
          ) : null}
          <Button onClick={() => setEditingDoc(null)}>＋ Documento</Button>
        </div>
      </div>

      {route.kind === 'folder' && selectedFolder && childFolders.some(child => child.pastaPaiId === selectedFolder.id) ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {childFolders.filter(child => child.pastaPaiId === selectedFolder.id).map(child => (
            <button key={child.id} type="button" onClick={() => setRoute({ kind: 'folder', folderId: child.id })} className="flex items-center gap-3 rounded-xl border border-white/10 bg-rd-card/60 p-3 text-left transition hover:border-rd-primary/40 hover:bg-white/5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/5 text-xl" aria-hidden="true">{child.icone || '📁'}</span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-sm">{child.nome}</strong>
                <span className="text-[10px] font-semibold text-rd-muted">{(child as { documentos?: number }).documentos ?? 0} tópicos</span>
              </span>
              <span className="text-rd-muted" aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      ) : null}

      {!searching ? filterChips : null}
    </div>
  ) : null;

  const listBody = showList ? (
    <div className="grid content-start gap-2">
      {docs.loading && !docs.data ? <SkeletonList rows={4} /> : null}
      {topicList(currentPageDocs, true)}
      {!docs.loading && !filtered.length ? (
        <EmptyState
          icon="📚"
          title={searching ? 'Sem resultados' : 'Sem tópicos'}
          description={searching ? 'Tenta outra palavra ou limpa a pesquisa.' : 'Cria um documento nesta pasta ou limpa o filtro.'}
          action={<Button onClick={() => setEditingDoc(null)}>Novo documento</Button>}
        />
      ) : null}
      {pagination}
    </div>
  ) : null;

  return (
    <section className="mx-auto grid max-w-7xl gap-5">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-rd-primary">Biblioteca pessoal</p>
          <h2 className="mt-1 flex items-center gap-2 text-2xl font-black"><span aria-hidden="true">📚</span>Caderno de campo</h2>
          <p className="mt-1 text-sm text-rd-muted">Fórum de categorias e tópicos com Markdown, anexos e ligações internas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setFolderModal(null)}>＋ Pasta</Button>
          <Button onClick={() => setEditingDoc(null)}>＋ Documento</Button>
        </div>
      </header>

      <div className="relative rounded-xl border border-white/10 bg-rd-card/60 p-3">
        <span className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-base" aria-hidden="true">🔎</span>
        <input className={`${controlClass} pl-10`} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Pesquisar tópicos no caderno…" />
      </div>

      {showList ? (
        <div className="grid gap-4">
          {listHeader}
          {listBody}
        </div>
      ) : forumHome}

      <Modal open={Boolean(selectedDoc)} title={selectedDoc?.titulo ?? 'Documento'} onClose={() => setSelectedDocId(null)}>
        {selectedDoc ? (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rd-primary/15 text-3xl" aria-hidden="true">{selectedDoc.fixado ? '📌' : selectedDoc.favorito ? '★' : '📄'}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-rd-muted">Caderno <span className="text-rd-primary">/ {folderOf(selectedDoc) ?? 'Sem pasta'}</span></p>
                <p className="mt-1 text-[11px] text-rd-muted">Atualizado {formatDateTime(selectedDoc.updatedAt)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-1">
                <Button variant="ghost" onClick={toggleFavorito} aria-label="Alternar favorito">{selectedDoc.favorito ? '★' : '☆'}</Button>
                <Button variant="ghost" onClick={toggleFixado} aria-label="Alternar fixado">{selectedDoc.fixado ? '📌' : '📍'}</Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1">{selectedDoc.tags.map(tag => <span key={tag} className="rounded-full bg-rd-green/10 px-2 py-0.5 text-[10px] font-bold text-rd-green">{tag}</span>)}</div>

            <div className="flex flex-wrap gap-1">
              <Button variant="secondary" onClick={() => setEditingDoc(selectedDoc)}>✏️ Editar</Button>
              <Button variant="danger" onClick={deleteDoc}>🗑️ Apagar</Button>
            </div>

            <section>
              <h3 className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-rd-muted"><span aria-hidden="true">📝</span>Conteúdo</h3>
              <div className="rounded-lg border border-white/5 bg-black/20 p-3">
                <MarkdownPreview markdown={selectedDoc.conteudoMd || '_Sem conteúdo._'} onInternalLink={(kind, name) => setMention({ kind, name })} />
              </div>
            </section>

            <MentionPreview
              mention={mention}
              index={mentionIndex.data ?? { hortas: [], canteiros: [], wiki: [] }}
              onClose={() => setMention(null)}
              onOpen={onInternalLink}
            />

            <section className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-rd-muted"><span aria-hidden="true">📎</span>Anexos ({anexos.data?.length ?? 0})</h3>
                <Button variant="secondary" onClick={() => attachmentInput.current?.click()}>＋ Anexo</Button>
                <input ref={attachmentInput} type="file" accept="image/*,.pdf,application/pdf" multiple className="hidden" onChange={uploadAttachments} />
              </div>
              {anexos.data?.map(anexo => <AttachmentItem key={anexo.id} anexo={anexo} onDelete={deleteAttachment} />)}
              {!anexos.loading && !anexos.data?.length ? <p className="rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-rd-muted">Sem anexos. PDFs e imagens ficam guardados localmente.</p> : null}
            </section>

            <details className="rounded-lg border border-white/10 bg-black/20">
              <summary className="cursor-pointer px-3 py-2 text-xs font-black uppercase tracking-wide text-rd-muted">🕘 Histórico e comparação ({revisions.data?.length ?? 0})</summary>
              <div className="border-t border-white/10 p-3">
                <RevisionHistory title={selectedDoc.titulo} revisions={revisions.data ?? []} />
              </div>
            </details>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={isEditingFolder}
        title={folderModal && folderModal !== null ? 'Editar pasta' : 'Nova pasta'}
        onClose={() => setFolderModal(undefined)}
      >
        {isEditingFolder ? (
          <FolderForm
            folders={allFolders}
            folder={folderModal ?? null}
            onCancel={() => setFolderModal(undefined)}
            onSaved={() => { setFolderModal(undefined); folders.reload(); }}
          />
        ) : null}
      </Modal>

      <Modal open={isEditingDoc} title={editingDoc ? 'Editar documento' : 'Novo documento'} onClose={() => setEditingDoc(undefined)}>
        {isEditingDoc ? (
          <DocForm
            doc={editingDoc ?? null}
            folders={allFolders}
            defaultFolderId={defaultFolderId}
            onCancel={() => setEditingDoc(undefined)}
            onSaved={saved => {
              setEditingDoc(undefined);
              setSelectedDocId(saved.id);
              docs.reload();
              folders.reload();
              revisions.reload();
            }}
          />
        ) : null}
      </Modal>
    </section>
  );
}
