import { DB, STORES } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const CATEGORIES = ['Cultivo', 'Solo e compostagem', 'Pragas e doenças', 'Ferramentas', 'Planeamento', 'Receitas', 'Outros'];

function parseList(value) {
  return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderAttachment(attachment, editable = false) {
  return `
    <div class="attachment-item" data-attachment-id="${escapeHTML(attachment.id)}">
      <span class="attachment-item__icon" aria-hidden="true">📎</span>
      <span class="attachment-item__name">${escapeHTML(attachment.name)}</span>
      <span class="attachment-item__size">${formatBytes(attachment.size || 0)}</span>
      ${editable
        ? `<button class="button button-quiet button-danger" type="button" data-action="remove-attachment" data-id="${escapeHTML(attachment.id)}">Remover</button>`
        : `<button class="button button-secondary" type="button" data-action="download-attachment" data-id="${escapeHTML(attachment.id)}">Transferir</button>`}
    </div>
  `;
}

function renderEditor(note = null, attachments = []) {
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">CADERNO PESSOAL</p><h2>${note ? 'Editar tópico' : 'Novo tópico'}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <form class="note-form" data-id="${escapeHTML(note?.id || '')}">
      <label class="form-field"><span>Título *</span><input name="title" value="${escapeHTML(note?.title || '')}" maxlength="160" required placeholder="Ex.: Calendário de sementeiras"></label>
      <div class="wiki-form-grid">
        <label class="form-field"><span>Categoria</span><input name="category" list="note-categories" value="${escapeHTML(note?.category || 'Outros')}" required><datalist id="note-categories">${CATEGORIES.map(category => `<option value="${category}"></option>`).join('')}</datalist></label>
        <label class="form-field"><span>Tags (separadas por vírgulas)</span><input name="tags" value="${escapeHTML((note?.tags || []).join(', '))}" placeholder="tomate, rega, verão"></label>
      </div>
      <label class="form-field note-content-field"><span>Informação</span><textarea name="content" rows="10" placeholder="Guarda aqui notas, passos, listas ou referências importantes.">${escapeHTML(note?.content || '')}</textarea></label>
      <label class="form-field"><span>Adicionar documentos ou ficheiros</span><input name="files" type="file" multiple><small>Os ficheiros ficam guardados neste dispositivo e podem ser transferidos offline.</small></label>
      ${attachments.length ? `<div class="attachment-list"><h3>Ficheiros anexados</h3>${attachments.map(file => renderAttachment(file, true)).join('')}</div>` : ''}
      <div class="dialog-actions">
        <button class="button button-secondary" type="button" data-action="close-dialog">Cancelar</button>
        <button class="button button-primary" type="submit">Guardar tópico</button>
      </div>
    </form>
  `;
}

function renderDetails(note, attachments) {
  return `
    <div class="dialog-heading">
      <div><p class="eyebrow">${escapeHTML(note.category)}</p><h2>${escapeHTML(note.title)}</h2><p class="muted">Atualizado em ${escapeHTML(new Date(note.updatedAt || note.createdAt).toLocaleString('pt-PT'))}</p></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="Fechar">×</button>
    </div>
    <div class="tag-list">${(note.tags || []).map(tag => `<button class="tag tag-button" type="button" data-action="filter-tag" data-tag="${escapeHTML(tag)}">${escapeHTML(tag)}</button>`).join('')}</div>
    <div class="note-detail-content">${escapeHTML(note.content || 'Sem texto neste tópico.')}</div>
    <section class="attachment-list">
      <h3>Documentos e ficheiros (${attachments.length})</h3>
      ${attachments.length ? attachments.map(file => renderAttachment(file)).join('') : '<p class="muted">Não há anexos neste tópico.</p>'}
    </section>
    <div class="dialog-actions">
      <button class="button button-danger" type="button" data-action="delete-note" data-id="${escapeHTML(note.id)}">Apagar tópico</button>
      <button class="button button-primary" type="button" data-action="edit-note" data-id="${escapeHTML(note.id)}">Editar tópico</button>
    </div>
  `;
}

function renderList(notes, attachments, category, tag, query) {
  const filtered = notes.filter(note => {
    const tags = Array.isArray(note.tags) ? note.tags : [];
    if (category && note.category !== category) return false;
    if (tag && !tags.includes(tag)) return false;
    if (!query) return true;
    return [note.title, note.category, note.content, ...tags]
      .join(' ').toLocaleLowerCase('pt-PT').includes(query);
  }).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

  if (!filtered.length) {
    return `<div class="empty-state card"><div><span class="empty-state__icon">📚</span><strong>${notes.length ? 'Não encontrei tópicos com estes filtros.' : 'O teu caderno ainda está vazio.'}</strong><p class="muted">${notes.length ? 'Experimenta outra pesquisa, categoria ou tag.' : 'Cria um tópico e começa a guardar conhecimento importante.'}</p></div></div>`;
  }

  const groups = new Map();
  filtered.forEach(note => {
    const categoryName = note.category || 'Outros';
    if (!groups.has(categoryName)) groups.set(categoryName, []);
    groups.get(categoryName).push(note);
  });

  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-PT')).map(([name, group]) => `
    <section class="wiki-category">
      <header class="wiki-category__heading"><h2>${escapeHTML(name)}</h2><span class="badge">${group.length}</span></header>
      <div class="library-grid">${group.map(note => {
        const noteAttachments = attachments.filter(file => file.noteId === note.id);
        const excerpt = (note.content || '').trim().slice(0, 200);
        return `
          <article class="library-card card">
            <div class="library-card__heading"><div><p class="eyebrow">${escapeHTML(note.category || 'Outros')}</p><h3>${escapeHTML(note.title)}</h3></div><span class="library-date">${escapeHTML(new Date(note.updatedAt || note.createdAt).toLocaleDateString('pt-PT'))}</span></div>
            <p class="library-excerpt">${escapeHTML(excerpt || 'Sem texto; consulta os ficheiros anexados.')}${(note.content || '').length > 200 ? '…' : ''}</p>
            <div class="tag-list">${(note.tags || []).map(item => `<button class="tag tag-button" type="button" data-action="filter-tag" data-tag="${escapeHTML(item)}">${escapeHTML(item)}</button>`).join('')}</div>
            <p class="library-attachment-count">${noteAttachments.length ? `📎 ${noteAttachments.length} ficheiro(s)` : 'Sem anexos'}</p>
            <div class="wiki-card__actions">
              <button class="button button-secondary" type="button" data-action="view-note" data-id="${escapeHTML(note.id)}">Abrir tópico</button>
              <button class="button button-quiet" type="button" data-action="edit-note" data-id="${escapeHTML(note.id)}">Editar</button>
              <button class="button button-quiet button-danger" type="button" data-action="delete-note" data-id="${escapeHTML(note.id)}">Apagar</button>
            </div>
          </article>
        `;
      }).join('')}</div>
    </section>
  `).join('');
}

export async function renderLibrary(root) {
  let notes = await DB.getAll(STORES.NOTES);
  let attachments = await DB.getAll(STORES.ATTACHMENTS);
  const removedAttachmentIds = new Set();
  root.innerHTML = `
    <section class="library-view">
      <div class="view-heading">
        <div><p class="eyebrow">BIBLIOTECA PESSOAL · OFFLINE</p><h2>O meu caderno</h2><p class="muted">Tópicos, notas e documentos guardados localmente neste dispositivo.</p></div>
        <button class="button button-primary" type="button" data-action="new-note">＋ Novo tópico</button>
      </div>
      <div class="wiki-filters card">
        <label class="filter-field"><span>Pesquisar</span><input id="note-search" type="search" placeholder="Título, texto ou tag"></label>
        <label class="filter-field"><span>Categoria</span><select id="note-category"><option value="">Todas</option></select></label>
        <label class="filter-field"><span>Tag</span><select id="note-tag"><option value="">Todas</option></select></label>
        <span class="wiki-count" id="note-count"></span>
      </div>
      <div id="note-list"></div>
      <dialog class="app-dialog" id="note-dialog"><div class="dialog-content" id="note-dialog-content"></div></dialog>
    </section>
  `;

  const list = root.querySelector('#note-list');
  const dialog = root.querySelector('#note-dialog');
  const dialogContent = root.querySelector('#note-dialog-content');
  const categoryFilter = root.querySelector('#note-category');
  const tagFilter = root.querySelector('#note-tag');
  const search = root.querySelector('#note-search');

  function populateFilters() {
    const categories = [...new Set(notes.map(note => note.category || 'Outros'))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    const tags = [...new Set(notes.flatMap(note => Array.isArray(note.tags) ? note.tags : []))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
    categoryFilter.innerHTML = '<option value="">Todas</option>' + categories.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
    tagFilter.innerHTML = '<option value="">Todas</option>' + tags.map(value => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
  }

  function refreshList() {
    list.innerHTML = renderList(notes, attachments, categoryFilter.value, tagFilter.value, search.value.trim().toLocaleLowerCase('pt-PT'));
    root.querySelector('#note-count').textContent = `${notes.length} tópico(s)`;
  }

  function openEditor(note = null) {
    removedAttachmentIds.clear();
    const existing = attachments.filter(file => file.noteId === note?.id);
    dialogContent.innerHTML = renderEditor(note, existing);
    if (!dialog.open) dialog.showModal();
  }

  function downloadAttachment(attachment) {
    if (!attachment?.blob) {
      showToast('O conteúdo deste ficheiro não está disponível.');
      return;
    }
    const url = URL.createObjectURL(attachment.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.name || 'documento';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function deleteNote(note) {
    const noteAttachments = attachments.filter(file => file.noteId === note.id);
    if (!confirm(`Apagar o tópico “${note.title}” e os ${noteAttachments.length} ficheiro(s) anexado(s)? Poderão ser recuperados pela Lixeira durante 30 dias.`)) return;
    await DB.deleteBatch([
      { store: STORES.NOTES, id: note.id },
      ...noteAttachments.map(file => ({ store: STORES.ATTACHMENTS, id: file.id }))
    ]);
    notes = notes.filter(item => item.id !== note.id);
    attachments = attachments.filter(file => file.noteId !== note.id);
    populateFilters();
    refreshList();
    if (dialog.open) dialog.close();
    showToast('Tópico e anexos apagados');
  }

  root.oninput = event => {
    if (event.target === search) refreshList();
  };
  root.onchange = event => {
    if (event.target === categoryFilter || event.target === tagFilter) refreshList();
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    const note = notes.find(item => String(item.id) === button.dataset.id);
    switch (button.dataset.action) {
      case 'new-note':
        openEditor();
        break;
      case 'view-note':
        if (note) {
          dialogContent.innerHTML = renderDetails(note, attachments.filter(file => file.noteId === note.id));
          dialog.showModal();
        }
        break;
      case 'edit-note':
        if (note) openEditor(note);
        break;
      case 'delete-note':
        if (note) {
          try {
            await deleteNote(note);
          } catch (error) {
            console.error(error);
            showToast('Não foi possível apagar o tópico e os seus anexos.');
          }
        }
        break;
      case 'remove-attachment':
        removedAttachmentIds.add(button.dataset.id);
        button.closest('.attachment-item')?.remove();
        showToast('O anexo será removido ao guardar o tópico.');
        break;
      case 'download-attachment':
        downloadAttachment(attachments.find(file => String(file.id) === button.dataset.id));
        break;
      case 'filter-tag':
        tagFilter.value = button.dataset.tag;
        refreshList();
        if (dialog.open) dialog.close();
        break;
      case 'close-dialog':
        dialog.close();
        removedAttachmentIds.clear();
        break;
    }
  };
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('.note-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const id = form.dataset.id || crypto.randomUUID();
    const previous = notes.find(note => String(note.id) === id);
    const now = Date.now();
    const note = {
      ...(previous || {}),
      id,
      title: values.title.trim(),
      category: values.category.trim() || 'Outros',
      tags: parseList(values.tags),
      content: values.content.trim(),
      createdAt: previous?.createdAt || now,
      updatedAt: now
    };
    const selectedFiles = [...form.elements.namedItem('files').files];
    const fileRecords = selectedFiles.map(file => ({
      store: STORES.ATTACHMENTS,
      value: {
        id: crypto.randomUUID(),
        noteId: id,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        blob: file,
        createdAt: now
      }
    }));
    const deletes = [...removedAttachmentIds].map(attachmentId => ({ store: STORES.ATTACHMENTS, id: attachmentId }));

    try {
      await DB.writeBatch({
        puts: [{ store: STORES.NOTES, value: note }, ...fileRecords],
        deletes
      });
      notes = await DB.getAll(STORES.NOTES);
      attachments = await DB.getAll(STORES.ATTACHMENTS);
      removedAttachmentIds.clear();
      populateFilters();
      refreshList();
      dialog.close();
      showToast(previous ? 'Tópico atualizado' : 'Tópico guardado no caderno');
    } catch (error) {
      console.error(error);
      showToast(error?.name === 'QuotaExceededError'
        ? 'Não há espaço local suficiente para guardar estes ficheiros.'
        : 'Não foi possível guardar o tópico e os seus ficheiros.');
    }
  };

  populateFilters();
  refreshList();
}
