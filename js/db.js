export const DB_NAME = 'RaizDigitalDB';
export const DB_VERSION = 6;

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
  ATTACHMENTS: 'attachments'
});

let database;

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

      if (db.objectStoreNames.contains('zonas')) {
        const oldZones = transaction.objectStore('zonas').getAll();
        oldZones.onsuccess = () => {
          const gardens = transaction.objectStore(STORES.GARDENS);
          oldZones.result.forEach(zone => {
            const existing = gardens.get(zone.id);
            existing.onsuccess = () => {
              if (!existing.result) {
                gardens.add({
                  ...zone,
                  category: zone.tipo || 'Horta',
                  areaM2: zone.area_m2 || 0,
                  tags: [],
                  migratedFrom: 'zonas-v1'
                });
              }
            };
          });
        };
      }
    };

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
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
    if (!value || typeof value !== 'object' || !value.id) {
      return Promise.reject(new Error(`Item inválido para ${storeName}`));
    }
    return execute(storeName, 'readwrite', store => store.put(value));
  },

  add(storeName, value) {
    if (!value || typeof value !== 'object' || !value.id) {
      return Promise.reject(new Error(`Item inválido para ${storeName}`));
    }
    return execute(storeName, 'readwrite', store => store.add(value));
  },

  delete(storeName, id) {
    return execute(storeName, 'readwrite', store => store.delete(id));
  },

  deleteBatch(records) {
    if (!records.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const storeNames = [...new Set(records.map(record => record.store))];
      const transaction = database.transaction(storeNames, 'readwrite');
      records.forEach(record => transaction.objectStore(record.store).delete(record.id));
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('Não foi possível remover os registos'));
    });
  },

  writeBatch({ puts = [], deletes = [] }) {
    if (!puts.length && !deletes.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const storeNames = [...new Set([
        ...puts.map(record => record.store),
        ...deletes.map(record => record.store)
      ])];
      const transaction = database.transaction(storeNames, 'readwrite');
      puts.forEach(record => transaction.objectStore(record.store).put(record.value));
      deletes.forEach(record => transaction.objectStore(record.store).delete(record.id));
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
