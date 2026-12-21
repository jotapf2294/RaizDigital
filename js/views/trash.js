import { DB, STORES, TRASH_RETENTION_DAYS } from '../db.js';
import { escapeHTML, showToast } from '../utils.js';

const STORE_LABELS = {
  [STORES.GARDENS]: 'Hortas',
  [STORES.BEDS]: 'Canteiros',
  [STORES.WIKI]: 'Wiki',
  [STORES.PLANTINGS]: 'Cultivos',
  [STORES.TASKS]: 'Tarefas',
  [STORES.INTERVENTIONS]: 'Intervenções',
  [STORES.HISTORY]: 'Histórico',
  [STORES.NOTES]: 'Caderno',
  [STORES.ATTACHMENTS]: 'Anexos',
  [STORES.META]: 'Configuração',
  [STORES.PEST_LOGS]: 'Diário de pragas',
  [STORES.HARVESTS]: 'Colheitas',
  [STORES.INVENTORY]: 'Inventário',
  [STORES.SOIL_LOGS]: 'Registos do solo',
  [STORES.WATER_LOGS]: 'Diário de rega e chuva',
  [STORES.COSTS]: 'Custos',
  [STORES.LEGACY]: 'Dados antigos (arquivo)'
};

function formatDate(value) {
  return new Date(value).toLocaleString('pt-PT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function groupByBatch(items) {
  const groups = new Map();
  items.forEach(item => {
    if (!groups.has(item.batchId)) groups.set(item.batchId, []);
    groups.get(item.batchId).push(item);
  });
  return [...groups.entries()].map(([batchId, records]) => ({
    batchId,
    records: records.sort((a, b) => String(a.title).localeCompare(String(b.title), 'pt')),
    deletedAt: records[0].deletedAt
  })).sort((a, b) => b.deletedAt - a.deletedAt);
}

export async function renderTrash(root) {
  root.innerHTML = '<section class="trash-view"><article class="card"><p class="muted">A carregar a lixeira…</p></article></section>';
  try {
    const groups = groupByBatch(await DB.getAll(STORES.TRASH));
    root.innerHTML = `
      <section class="trash-view">
        <div class="view-heading">
          <div><p class="eyebrow">RECUPERAÇÃO DE DADOS</p><h2>Lixeira</h2><p class="muted">Os itens apagados ficam disponíveis durante ${TRASH_RETENTION_DAYS} dias e depois são removidos automaticamente.</p></div>
          ${groups.length ? '<button class="button button-danger" type="button" data-action="empty-trash">Esvaziar lixeira</button>' : ''}
        </div>
        ${groups.length ? groups.map(group => `
          <article class="card trash-group">
            <div class="trash-group__heading">
              <div><h3>${escapeHTML(group.records.length === 1 ? group.records[0].title : `${group.records.length} itens apagados juntos`)}</h3>
                <p class="muted">Apagado em ${escapeHTML(formatDate(group.deletedAt))}</p></div>
              <div class="trash-group__actions">
                <button class="button button-secondary" type="button" data-action="restore-trash" data-id="${escapeHTML(group.batchId)}">Restaurar</button>
                <button class="button button-quiet button-danger" type="button" data-action="delete-trash-batch" data-id="${escapeHTML(group.batchId)}">Apagar definitivamente</button>
              </div>
            </div>
            <ul class="trash-items">${group.records.map(item => `
              <li><span>${escapeHTML(item.title)}</span><small>${escapeHTML(STORE_LABELS[item.store] || item.store)} · expira ${escapeHTML(formatDate(item.deletedAt + TRASH_RETENTION_DAYS * 86400000))}</small></li>
            `).join('')}</ul>
          </article>
        `).join('') : `
          <article class="card"><div class="empty-state"><div><span class="empty-state__icon">🗑️</span><strong>A lixeira está vazia.</strong><p>Os itens apagados aparecerão aqui durante ${TRASH_RETENTION_DAYS} dias.</p></div></div></article>
        `}
      </section>
    `;

    root.onclick = async event => {
      const button = event.target.closest?.('[data-action]');
      if (!button) return;
      try {
        if (button.dataset.action === 'restore-trash') {
          const result = await DB.restoreTrashBatch(button.dataset.id);
          if (result.conflicts.length) {
            showToast(`${result.conflicts.length} item(ns) não foram restaurados porque já existem registos com o mesmo ID.`);
            return;
          }
          showToast(result.restored ? 'Itens restaurados' : 'Este grupo já não está na lixeira');
          await renderTrash(root);
        } else if (button.dataset.action === 'delete-trash-batch') {
          if (!confirm('Apagar definitivamente este grupo? Esta ação não pode ser desfeita.')) return;
          await DB.purgeTrashBatch(button.dataset.id);
          showToast('Grupo apagado definitivamente');
          await renderTrash(root);
        } else if (button.dataset.action === 'empty-trash') {
          if (!confirm('Esvaziar a lixeira e apagar definitivamente todos os itens? Esta ação não pode ser desfeita.')) return;
          await DB.emptyTrash();
          showToast('Lixeira esvaziada');
          await renderTrash(root);
        }
      } catch (error) {
        console.error(error);
        showToast(error instanceof Error ? error.message : 'Não foi possível atualizar a lixeira.');
      }
    };
  } catch (error) {
    console.error(error);
    root.innerHTML = `<article class="card"><h2>Não foi possível carregar a lixeira</h2><p class="muted">${escapeHTML(error instanceof Error ? error.message : 'Erro desconhecido')}</p></article>`;
  }
}
