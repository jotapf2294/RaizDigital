import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const CATEGORIES = ['Sementes', 'Fertilizante', 'Substrato', 'Ferramentas', 'Outro'];

function todayValue() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function formatDate(value) {
  if (!value) return 'Sem data';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getStockStates(item) {
  const today = todayValue();
  const expiry = item.expiryDate || '';
  const daysUntilExpiry = expiry ? Math.ceil((new Date(`${expiry}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000) : null;
  const states = [];
  if (daysUntilExpiry !== null && daysUntilExpiry < 0) states.push({ label: 'Expirado', className: 'inventory-status--expired', kind: 'expired' });
  else if (daysUntilExpiry !== null && daysUntilExpiry <= 30) states.push({ label: daysUntilExpiry === 0 ? 'Expira hoje' : `Expira em ${daysUntilExpiry} d`, className: 'inventory-status--expiring', kind: 'expiring' });
  if (Number(item.lowStockThreshold) > 0 && Number(item.quantity) <= Number(item.lowStockThreshold)) {
    states.push({ label: 'Stock baixo', className: 'inventory-status--low', kind: 'low' });
  }
  return states.length ? states : [{ label: 'Em stock', className: 'inventory-status--ok', kind: 'ok' }];
}

function renderForm(item) {
  return `
    <article class="card inventory-form-card">
      <h3>${item ? 'Editar artigo' : 'Adicionar ao inventário'}</h3>
      <form class="record-form" id="inventory-form" data-id="${escapeHTML(item?.id || '')}">
        <div class="wiki-form-grid">
          <label class="form-field"><span>Artigo *</span><input name="itemName" maxlength="120" required value="${escapeHTML(item?.itemName || '')}" placeholder="Ex.: sementes de tomate"></label>
          <label class="form-field"><span>Categoria</span><select name="category">${CATEGORIES.map(category => `<option value="${category}"${(item?.category || 'Sementes') === category ? ' selected' : ''}>${category}</option>`).join('')}</select></label>
          <label class="form-field"><span>Quantidade *</span><input name="quantity" type="number" min="0" step="any" required value="${item ? escapeHTML(item.quantity) : '0'}"></label>
          <label class="form-field"><span>Unidade</span><input name="unit" maxlength="30" value="${escapeHTML(item?.unit || 'unidades')}" placeholder="Ex.: embalagens, kg, L"></label>
          <label class="form-field"><span>Alerta de stock baixo</span><input name="lowStockThreshold" type="number" min="0" step="any" value="${escapeHTML(item?.lowStockThreshold ?? 0)}"><small class="form-help">Usa 0 para não definir um limite.</small></label>
          <label class="form-field"><span>Validade (opcional)</span><input name="expiryDate" type="date" value="${escapeHTML(item?.expiryDate || '')}"></label>
          <label class="form-field"><span>Data de compra (opcional)</span><input name="purchaseDate" type="date" value="${escapeHTML(item?.purchaseDate || '')}"></label>
          <label class="form-field form-field--wide"><span>Notas</span><textarea name="notes" rows="2" maxlength="2000" placeholder="Marca, variedade ou local onde está guardado">${escapeHTML(item?.notes || '')}</textarea></label>
        </div>
        <div class="dialog-actions">
          ${item ? '<button class="button button-secondary" type="button" data-action="cancel-inventory-edit">Cancelar</button>' : ''}
          <button class="button button-primary" type="submit">${item ? 'Guardar alterações' : 'Adicionar artigo'}</button>
        </div>
      </form>
    </article>
  `;
}

export async function renderInventory(root, { embedded = false } = {}) {
  let items;
  try {
    items = await DB.getAll(STORES.INVENTORY);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar o inventário</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
    return;
  }

  let editingItem = null;
  function render() {
    const states = items.flatMap(item => getStockStates(item));
    const lowCount = states.filter(state => state.kind === 'low').length;
    const expiredCount = states.filter(state => state.kind === 'expired').length;
    const expiringCount = states.filter(state => state.kind === 'expiring').length;
    const sorted = [...items].sort((a, b) => String(a.itemName).localeCompare(String(b.itemName), 'pt'));
    root.innerHTML = `
      <section class="inventory-view">
        ${embedded ? '' : `<div class="view-heading">
          <div><p class="eyebrow">SEMENTES E MATERIAIS</p><h2>Inventário</h2><p class="muted">Acompanha quantidades, alertas de stock e validades; os dados ficam guardados neste dispositivo.</p></div>
        </div>`}
        <div class="inventory-summary">
          <article class="card inventory-summary__item"><span>Artigos</span><strong>${items.length}</strong></article>
          <article class="card inventory-summary__item"><span>Stock baixo</span><strong>${lowCount}</strong></article>
          <article class="card inventory-summary__item"><span>Validade próxima</span><strong>${expiringCount}</strong></article>
          <article class="card inventory-summary__item"><span>Expirados</span><strong>${expiredCount}</strong></article>
        </div>
        ${renderForm(editingItem)}
        <div class="record-list">
          ${sorted.length ? sorted.map(item => {
            const states = getStockStates(item);
            return `
              <article class="card record-card">
                <div class="record-card__heading">
                  <div><p class="eyebrow">${escapeHTML(item.category || 'Outro')}</p><h3>${escapeHTML(item.itemName || 'Artigo sem nome')}</h3>
                    <p class="muted">${escapeHTML(new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 }).format(Number(item.quantity) || 0))} ${escapeHTML(item.unit || '')} · ${item.expiryDate ? `Validade: ${escapeHTML(formatDate(item.expiryDate))}` : 'Sem validade registada'}</p></div>
                  <div class="record-card__actions">
                    ${states.map(state => `<span class="inventory-status ${state.className}">${escapeHTML(state.label)}</span>`).join('')}
                    <button class="button button-quiet" type="button" data-action="edit-inventory" data-id="${escapeHTML(item.id)}">Editar</button>
                    <button class="button button-quiet button-danger" type="button" data-action="delete-inventory" data-id="${escapeHTML(item.id)}">Apagar</button>
                  </div>
                </div>
                ${item.lowStockThreshold > 0 ? `<p class="record-card__meta">Alerta quando chegar a ${escapeHTML(item.lowStockThreshold)} ${escapeHTML(item.unit || '')}</p>` : ''}
                ${item.notes ? `<p class="record-card__notes">${escapeHTML(item.notes)}</p>` : ''}
              </article>
            `;
          }).join('') : '<article class="card"><div class="empty-state"><div><span class="empty-state__icon">📦</span><strong>O inventário está vazio.</strong><p class="muted">Adiciona sementes, fertilizantes ou materiais para controlar o stock.</p></div></div></article>'}
        </div>
      </section>
    `;
  }

  render();
  root.onsubmit = async event => {
    const form = event.target;
    if (!form.matches('#inventory-form')) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const quantity = Number(values.quantity);
    const lowStockThreshold = Number(values.lowStockThreshold);
    if (!Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(lowStockThreshold) || lowStockThreshold < 0) {
      showToast('Verifica que as quantidades são números válidos e não negativos.');
      return;
    }
    const previous = items.find(item => String(item.id) === form.dataset.id);
    const now = Date.now();
    try {
      await DB.put(STORES.INVENTORY, {
        ...(previous || {}),
        id: previous?.id || crypto.randomUUID(),
        itemName: values.itemName.trim(),
        category: values.category,
        quantity,
        unit: values.unit.trim() || 'unidades',
        lowStockThreshold,
        expiryDate: values.expiryDate,
        purchaseDate: values.purchaseDate,
        notes: values.notes.trim(),
        createdAt: previous?.createdAt || now,
        updatedAt: now
      });
      items = await DB.getAll(STORES.INVENTORY);
      editingItem = null;
      render();
      showToast(previous ? 'Artigo atualizado' : 'Artigo adicionado ao inventário');
    } catch (error) {
      console.error(error);
      showToast(error instanceof Error ? error.message : 'Não foi possível guardar o artigo.');
    }
  };
  root.onclick = async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'cancel-inventory-edit') {
      editingItem = null;
      render();
      return;
    }
    const item = items.find(record => String(record.id) === button.dataset.id);
    if (button.dataset.action === 'edit-inventory' && item) {
      editingItem = item;
      render();
    } else if (button.dataset.action === 'delete-inventory' && item) {
      if (!confirm(`Apagar “${item.itemName}”? Poderá ser recuperado pela Lixeira durante ${TRASH_RETENTION_DAYS} dias.`)) return;
      try {
        await DB.delete(STORES.INVENTORY, item.id);
        items = await DB.getAll(STORES.INVENTORY);
        editingItem = null;
        render();
        showToast('Artigo movido para a Lixeira');
      } catch (error) {
        console.error(error);
        showToast('Não foi possível apagar o artigo.');
      }
    }
  };
}
