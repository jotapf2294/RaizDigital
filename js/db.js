import { convertLegacyData, LEGACY_STORES } from './legacy.js';

export const DB_NAME = 'RaizDigitalDB';
export const DB_VERSION = 11;
export const TRASH_RETENTION_DAYS = 30;

export const STORES = Object.freeze({
  META: 'meta',
  GARDENS: 'gardens',
  BEDS: 'beds',
  WIKI: 'wiki',
  PLANTINGS: 'plantings',
  TASKS: 'tasks',
  INTERVENTIONS: 'interventions',
  HISTORY: 'history',
  NOTES: 'notes',
  ATTACHMENTS: 'attachments',
  TRASH: 'trash',
  PEST_LOGS: 'pest_logs',
  HARVESTS: 'harvests',
  INVENTORY: 'inventory',
  SOIL_LOGS: 'soil_logs',
  WATER_LOGS: 'water_logs',
  COSTS: 'costs',
  LEGACY: 'legacy'
});

let database;

function putIfMissing(store, record) {
  const existing = store.get(record.id);
  existing.onsuccess = () => {
    if (!existing.result) store.put(record);
  };
}

export function initDB() {
  if (database) return Promise.resolve(database);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = event => {
      const db = event.target.result;
      const transaction = event.target.transaction;
      Object.values(STORES).forEach(storeName => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      });

      const legacyStoreNames = LEGACY_STORES.filter(storeName => db.objectStoreNames.contains(storeName));
      if (legacyStoreNames.length) {
        const legacyData = {};
        const storesToRead = [...legacyStoreNames, STORES.WIKI];
        let remaining = storesToRead.length;
        storesToRead.forEach(storeName => {
          const request = transaction.objectStore(storeName).getAll();
          request.onsuccess = () => {
            legacyData[storeName] = request.result;
            remaining -= 1;
            if (remaining !== 0) return;

            const converted = convertLegacyData(legacyData);
            const gardens = transaction.objectStore(STORES.GARDENS);
            const plantings = transaction.objectStore(STORES.PLANTINGS);
            const harvests = transaction.objectStore(STORES.HARVESTS);
            const history = transaction.objectStore(STORES.HISTORY);
            const legacy = transaction.objectStore(STORES.LEGACY);
            converted.gardens.forEach(record => putIfMissing(gardens, record));
            converted.plantings.forEach(record => putIfMissing(plantings, record));
            converted.harvests.forEach(record => putIfMissing(harvests, record));
            converted.history.forEach(record => putIfMissing(history, record));
            converted.legacy.forEach(record => legacy.put(record));
            legacyStoreNames.forEach(name => db.deleteObjectStore(name));
          };
        });
      }
    };

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const openedDatabase = request.result;
      database = openedDatabase;
      openedDatabase.onversionchange = () => {
        openedDatabase.close();
        if (database === openedDatabase) database = undefined;
      };
      resolve(openedDatabase);
    };
  });
}

function execute(storeName, mode, operation) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = operation(store);

    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error || request.error);
  });
}

function newId() {
  return crypto.randomUUID();
}

function deletedRecordTitle(storeName, record) {
  return record.title || record.nome || record.name || record.pestName || record.cropName || record.itemName || record.description
    || record.action || record.plantName || record.nome_planta
    || (record.id ?? storeName);
}

function uniqueRecords(records) {
  return [...new Map(records.map(record => [JSON.stringify([record.store, typeof record.id, record.id]), record])).values()];
}

function queueRecoverableDeletes(transaction, records, batchId, deletedAt) {
  const trash = transaction.objectStore(STORES.TRASH);
  records.forEach(record => {
    const store = transaction.objectStore(record.store);
    if (record.store === STORES.TRASH) {
      store.delete(record.id);
      return;
    }
    const request = store.get(record.id);
    request.onsuccess = () => {
      if (!request.result) return;
      trash.put({
        id: newId(),
        batchId,
        store: record.store,
        recordId: record.id,
        title: deletedRecordTitle(record.store, request.result),
        deletedAt,
        data: request.result
      });
      store.delete(record.id);
    };
  });
}

export const DB = {
  getAll(storeName) {
    return execute(storeName, 'readonly', store => store.getAll());
  },

  getAllStores(storeNames = Object.values(STORES)) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeNames, 'readonly');
      const records = {};
      storeNames.forEach(storeName => {
        const request = transaction.objectStore(storeName).getAll();
        request.onsuccess = () => {
          records[storeName] = request.result;
        };
        request.onerror = () => reject(request.error);
      });
      transaction.oncomplete = () => resolve(records);
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível ler os dados locais'));
    });
  },

  get(storeName, id) {
    return execute(storeName, 'readonly', store => store.get(id));
  },

  put(storeName, value) {
    if (!value || typeof value !== 'object' || value.id === undefined || value.id === null) {
      return Promise.reject(new Error(`Item inválido para ${storeName}`));
    }
    return execute(storeName, 'readwrite', store => store.put(value));
  },

  add(storeName, value) {
    if (!value || typeof value !== 'object' || value.id === undefined || value.id === null) {
      return Promise.reject(new Error(`Item inválido para ${storeName}`));
    }
    return execute(storeName, 'readwrite', store => store.add(value));
  },

  delete(storeName, id) {
    return DB.deleteBatch([{ store: storeName, id }]);
  },

  deleteBatch(records) {
    const recordsToDelete = uniqueRecords(records);
    if (!recordsToDelete.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const storeNames = [...new Set([...recordsToDelete.map(record => record.store), STORES.TRASH])];
      const transaction = database.transaction(storeNames, 'readwrite');
      const batchId = newId();
      const deletedAt = Date.now();
      queueRecoverableDeletes(transaction, recordsToDelete, batchId, deletedAt);
      transaction.oncomplete = () => resolve(batchId);
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível remover os registos'));
    });
  },

  restoreTrashBatch(batchId) {
    return new Promise((resolve, reject) => {
      const readTransaction = database.transaction(STORES.TRASH, 'readonly');
      const request = readTransaction.objectStore(STORES.TRASH).getAll();
      let items = [];
      request.onsuccess = () => {
        items = request.result.filter(item => item.batchId === batchId);
      };
      request.onerror = () => reject(request.error);
      readTransaction.onabort = () => reject(readTransaction.error || new Error('Não foi possível consultar a lixeira'));
      readTransaction.oncomplete = () => {
        if (!items.length) {
          resolve({ restored: 0, conflicts: [] });
          return;
        }
        if (items.some(item => !Object.values(STORES).includes(item.store) || item.store === STORES.TRASH)) {
          reject(new Error('A lixeira contém um registo inválido.'));
          return;
        }
        const storeNames = [...new Set([STORES.TRASH, ...items.map(item => item.store)])];
        const restoreTransaction = database.transaction(storeNames, 'readwrite');
        const trashStore = restoreTransaction.objectStore(STORES.TRASH);
        const conflicts = [];
        let remaining = items.length;
        let result = { restored: 0, conflicts: [] };
        items.forEach(item => {
          const currentRequest = restoreTransaction.objectStore(item.store).get(item.recordId);
          currentRequest.onsuccess = () => {
            if (currentRequest.result) conflicts.push(item.title);
            remaining -= 1;
            if (remaining !== 0) return;
            if (conflicts.length) {
              result = { restored: 0, conflicts };
              return;
            }
            items.forEach(restoreItem => {
              restoreTransaction.objectStore(restoreItem.store).put(restoreItem.data);
              trashStore.delete(restoreItem.id);
            });
            result = { restored: items.length, conflicts: [] };
          };
        });
        restoreTransaction.oncomplete = () => resolve(result);
        restoreTransaction.onabort = () => reject(restoreTransaction.error || new Error('Não foi possível recuperar os registos apagados'));
      };
    });
  },

  purgeTrashBatch(batchId) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORES.TRASH, 'readwrite');
      const store = transaction.objectStore(STORES.TRASH);
      const request = store.getAll();
      let count = 0;
      request.onsuccess = () => {
        request.result.filter(item => item.batchId === batchId).forEach(item => {
          store.delete(item.id);
          count += 1;
        });
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(count);
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível apagar os registos definitivamente'));
    });
  },

  purgeExpiredTrash() {
    const cutoff = Date.now() - TRASH_RETENTION_DAYS * 86400000;
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORES.TRASH, 'readwrite');
      const store = transaction.objectStore(STORES.TRASH);
      const request = store.getAll();
      let count = 0;
      request.onsuccess = () => {
        request.result.filter(item => item.deletedAt < cutoff).forEach(item => {
          store.delete(item.id);
          count += 1;
        });
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(count);
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível limpar os itens expirados'));
    });
  },

  emptyTrash() {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORES.TRASH, 'readwrite');
      const store = transaction.objectStore(STORES.TRASH);
      const countRequest = store.count();
      countRequest.onsuccess = () => store.clear();
      countRequest.onerror = () => reject(countRequest.error);
      transaction.oncomplete = () => resolve(countRequest.result);
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível esvaziar a lixeira'));
    });
  },

  writeBatch({ puts = [], deletes = [] }) {
    if (!puts.length && !deletes.length) return Promise.resolve();
    const uniqueDeletes = uniqueRecords(deletes);
    return new Promise((resolve, reject) => {
      const storeNames = [...new Set([
        ...puts.map(record => record.store),
        ...uniqueDeletes.map(record => record.store),
        ...(uniqueDeletes.length ? [STORES.TRASH] : [])
      ])];
      const transaction = database.transaction(storeNames, 'readwrite');
      puts.forEach(record => transaction.objectStore(record.store).put(record.value));
      if (uniqueDeletes.length) queueRecoverableDeletes(transaction, uniqueDeletes, newId(), Date.now());
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível guardar os registos'));
    });
  },

  restoreAllStores(records, replace = false) {
    const storeNames = Object.keys(records);
    if (!storeNames.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeNames, 'readwrite');
      storeNames.forEach(storeName => {
        const store = transaction.objectStore(storeName);
        if (replace) store.clear();
        records[storeName].forEach(record => store.put(record));
      });
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível restaurar os dados locais'));
    });
  },

  clear(storeName) {
    return execute(storeName, 'readwrite', store => store.clear());
  }
};
