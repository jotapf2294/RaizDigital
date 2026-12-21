import { DB, DB_VERSION, STORES, initDB } from './db.js';
import { convertLegacyData, isLegacyBackup } from './legacy.js';

const FORMAT = 'raizdigital-full-backup';
const FORMAT_VERSION = 1;
const ENCRYPTED_FORMAT = 'raizdigital-encrypted-backup';
const ENCRYPTED_FORMAT_VERSION = 1;
const PBKDF2_ITERATIONS = 310000;
const TAG = '__raizdigitalBackupType';
const STORE_INTRODUCED_IN = Object.freeze({
  [STORES.TRASH]: 7,
  [STORES.PEST_LOGS]: 8,
  [STORES.HARVESTS]: 9,
  [STORES.INVENTORY]: 9,
  [STORES.SOIL_LOGS]: 9,
  [STORES.WATER_LOGS]: 10,
  [STORES.COSTS]: 10,
  [STORES.LEGACY]: 11
});

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== 'string' || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new Error('O backup contém um anexo codificado de forma inválida.');
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function encodeValue(value, seen = new WeakSet()) {
  if (value === undefined) return { [TAG]: 'undefined' };
  if (typeof value === 'bigint') return { [TAG]: 'bigint', value: value.toString() };
  if (typeof value === 'number' && !Number.isFinite(value)) return { [TAG]: 'number', value: String(value) };
  if (typeof value === 'symbol' || typeof value === 'function') {
    throw new Error('Há um valor que não pode ser incluído num backup JSON.');
  }
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) throw new Error('Foi encontrado um ciclo de dados que não pode ser serializado para JSON.');

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error('Foi encontrada uma data inválida nos dados locais.');
    return { [TAG]: 'date', value: value.toISOString() };
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    const bytes = new Uint8Array(await value.arrayBuffer());
    const file = typeof File !== 'undefined' && value instanceof File;
    return {
      [TAG]: file ? 'file' : 'blob',
      type: value.type,
      base64: bytesToBase64(bytes),
      ...(file ? { name: value.name, lastModified: value.lastModified } : {})
    };
  }
  if (value instanceof ArrayBuffer) {
    return { [TAG]: 'arraybuffer', base64: bytesToBase64(new Uint8Array(value)) };
  }
  if (ArrayBuffer.isView(value)) {
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return { [TAG]: 'typedarray', type: value.constructor.name, base64: bytesToBase64(bytes) };
  }

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const encoded = [];
      for (const item of value) encoded.push(await encodeValue(item, seen));
      return encoded;
    }
    if (value instanceof Map) {
      const entries = [];
      for (const [key, item] of value.entries()) entries.push([await encodeValue(key, seen), await encodeValue(item, seen)]);
      return { [TAG]: 'map', entries };
    }
    if (value instanceof Set) {
      const values = [];
      for (const item of value.values()) values.push(await encodeValue(item, seen));
      return { [TAG]: 'set', values };
    }
    const entries = [];
    for (const [key, item] of Object.entries(value)) entries.push([key, await encodeValue(item, seen)]);
    return Object.fromEntries(entries);
  } finally {
    seen.delete(value);
  }
}

async function decodeValue(value) {
  if (Array.isArray(value)) return Promise.all(value.map(decodeValue));
  if (!value || typeof value !== 'object') return value;
  const type = value[TAG];
  if (type === 'undefined') return undefined;
  if (type === 'bigint') return BigInt(value.value);
  if (type === 'number') {
    if (value.value === 'NaN') return Number.NaN;
    if (value.value === 'Infinity') return Number.POSITIVE_INFINITY;
    if (value.value === '-Infinity') return Number.NEGATIVE_INFINITY;
    throw new Error('O backup contém um valor numérico inválido.');
  }
  if (type === 'date') {
    const date = new Date(value.value);
    if (Number.isNaN(date.getTime())) throw new Error('O backup contém uma data inválida.');
    return date;
  }
  if (type === 'blob' || type === 'file') {
    const bytes = base64ToBytes(value.base64);
    if (type === 'file' && typeof File !== 'undefined') {
      return new File([bytes], value.name || 'ficheiro', { type: value.type || '', lastModified: Number(value.lastModified) || 0 });
    }
    return new Blob([bytes], { type: value.type || '' });
  }
  if (type === 'arraybuffer') return base64ToBytes(value.base64).buffer;
  if (type === 'typedarray') {
    const bytes = base64ToBytes(value.base64);
    const constructors = {
      Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
      Int32Array, Uint32Array, Float32Array, Float64Array, DataView,
      ...(typeof BigInt64Array !== 'undefined' ? { BigInt64Array } : {}),
      ...(typeof BigUint64Array !== 'undefined' ? { BigUint64Array } : {})
    };
    const Constructor = constructors[value.type];
    if (!Constructor) throw new Error(`O backup contém um tipo de dados não suportado: ${value.type}.`);
    const copy = bytes.slice().buffer;
    return value.type === 'DataView' ? new DataView(copy) : new Constructor(copy);
  }
  if (type === 'map') {
    if (!Array.isArray(value.entries)) throw new Error('O backup contém um mapa inválido.');
    const entries = await Promise.all(value.entries.map(async ([key, item]) => [await decodeValue(key), await decodeValue(item)]));
    return new Map(entries);
  }
  if (type === 'set') {
    if (!Array.isArray(value.values)) throw new Error('O backup contém um conjunto inválido.');
    return new Set(await Promise.all(value.values.map(decodeValue)));
  }
  const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await decodeValue(item)]));
  return Object.fromEntries(entries);
}

function canonicalise(value) {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalise(value[key])]));
}

async function sha256(value) {
  if (!globalThis.crypto?.subtle) throw new Error('Este navegador não disponibiliza verificação SHA-256 segura.');
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalise(value)));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function backupFileName(date = new Date()) {
  const stamp = date.toISOString().replace(/[:.]/g, '-');
  return `raizdigital-backup-${stamp}.json`;
}

function encryptedFileName(fileName) {
  return fileName.replace(/\.json$/i, '-encrypted.json');
}

async function deriveEncryptionKey(passphrase, salt, usage, iterations = PBKDF2_ITERATIONS) {
  if (!globalThis.crypto?.subtle) throw new Error('Este navegador não disponibiliza encriptação segura.');
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

function validatePassphrase(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length < 12) {
    throw new Error('Usa uma palavra-passe com pelo menos 12 caracteres.');
  }
}

function withoutChecksum(backup) {
  return Object.fromEntries(Object.entries(backup).filter(([key]) => key !== 'checksum'));
}

export async function createBackup() {
  await initDB();
  const source = await DB.getAllStores(Object.values(STORES));
  const stores = {};
  for (const storeName of Object.values(STORES)) {
    stores[storeName] = await Promise.all(source[storeName].map(record => encodeValue(record)));
  }

  const exportedAt = new Date().toISOString();
  const backup = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    schemaVersion: DB_VERSION,
    exportedAt,
    stores
  };
  backup.checksum = { algorithm: 'SHA-256', value: await sha256(backup) };

  return {
    blob: new Blob([JSON.stringify(backup)], { type: 'application/json' }),
    fileName: backupFileName(new Date(exportedAt)),
    exportedAt,
    storeCounts: Object.fromEntries(Object.values(STORES).map(name => [name, stores[name].length])),
    totalRecords: Object.values(stores).reduce((total, records) => total + records.length, 0)
  };
}

export async function createEncryptedBackup(passphrase) {
  validatePassphrase(passphrase);
  if (!globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle) {
    throw new Error('Este navegador não disponibiliza encriptação segura.');
  }
  const backup = await createBackup();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(`${ENCRYPTED_FORMAT}:${ENCRYPTED_FORMAT_VERSION}`);
  const key = await deriveEncryptionKey(passphrase, salt, 'encrypt');
  const plaintext = await backup.blob.arrayBuffer();
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, plaintext);
  const envelope = {
    format: ENCRYPTED_FORMAT,
    formatVersion: ENCRYPTED_FORMAT_VERSION,
    encryption: {
      algorithm: 'AES-GCM-256',
      kdf: 'PBKDF2-SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv)
    },
    ciphertext: bytesToBase64(new Uint8Array(ciphertext))
  };
  return {
    blob: new Blob([JSON.stringify(envelope)], { type: 'application/json' }),
    fileName: encryptedFileName(backup.fileName),
    exportedAt: backup.exportedAt,
    storeCounts: backup.storeCounts,
    totalRecords: backup.totalRecords
  };
}

function validateStoreRecords(storeName, records) {
  const ids = new Set();
  records.forEach(record => {
    if (!record || Array.isArray(record) || typeof record !== 'object' || record.id === null || record.id === undefined
      || !['string', 'number'].includes(typeof record.id)) {
      throw new Error(`Foi encontrado um registo inválido na área “${storeName}”.`);
    }
    const key = `${typeof record.id}:${record.id}`;
    if (ids.has(key)) throw new Error(`O backup contém IDs repetidos na área “${storeName}”.`);
    ids.add(key);
    if (storeName === STORES.ATTACHMENTS && !(record.blob instanceof Blob)) {
      throw new Error('Um anexo do backup não contém os seus dados binários.');
    }
    if (storeName === STORES.PEST_LOGS && (!Array.isArray(record.photos)
      || record.photos.some(photo => !photo || typeof photo !== 'object' || !(photo.blob instanceof Blob)))) {
      throw new Error('Um registo de pragas contém uma fotografia inválida.');
    }
  });
}

function legacyRecord(record, fallbackId) {
  if (!record || Array.isArray(record) || typeof record !== 'object') {
    throw new Error('O backup antigo contém um registo inválido.');
  }
  return { ...record, id: record.id ?? fallbackId };
}

function parseLegacyBackup(backup) {
  const converted = convertLegacyData(backup);
  const stores = Object.fromEntries(Object.values(STORES).map(name => [name, []]));
  stores[STORES.WIKI] = (Array.isArray(backup.wiki) ? backup.wiki : [])
    .map((record, index) => legacyRecord(record, `legacy-wiki-${index}`));
  stores[STORES.GARDENS] = converted.gardens;
  stores[STORES.PLANTINGS] = converted.plantings;
  stores[STORES.HARVESTS] = converted.harvests;
  stores[STORES.HISTORY] = converted.history;
  stores[STORES.LEGACY] = converted.legacy;

  Object.values(STORES).forEach(storeName => {
    if (!Array.isArray(backup[storeName]) || stores[storeName].length) return;
    stores[storeName] = backup[storeName].map((record, index) => legacyRecord(record, `legacy-${storeName}-${index}`));
  });

  Object.entries(stores).forEach(([storeName, records]) => validateStoreRecords(storeName, records));
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: DB_VERSION,
    encrypted: false,
    legacy: true,
    stores,
    storeCounts: Object.fromEntries(Object.values(STORES).map(name => [name, stores[name].length])),
    totalRecords: Object.values(stores).reduce((total, records) => total + records.length, 0)
  };
}

export async function parseBackup(text, passphrase = '') {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error('O ficheiro não contém um JSON válido.');
  }
  if (!backup || Array.isArray(backup) || typeof backup !== 'object') throw new Error('A estrutura do backup é inválida.');
  if (isLegacyBackup(backup)) return parseLegacyBackup(backup);
  let encrypted = false;
  if (backup.format === ENCRYPTED_FORMAT) {
    if (backup.formatVersion !== ENCRYPTED_FORMAT_VERSION
      || backup.encryption?.algorithm !== 'AES-GCM-256'
      || backup.encryption?.kdf !== 'PBKDF2-SHA-256'
      || !Number.isInteger(backup.encryption.iterations)
      || backup.encryption.iterations < 100000
      || backup.encryption.iterations > 1000000) {
      throw new Error('Formato ou parâmetros de encriptação não suportados.');
    }
    if (typeof passphrase !== 'string' || !passphrase.length) {
      throw new Error('Este backup está encriptado. Introduz a palavra-passe para o validar.');
    }
    const salt = base64ToBytes(backup.encryption.salt);
    const iv = base64ToBytes(backup.encryption.iv);
    const ciphertext = base64ToBytes(backup.ciphertext);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) {
      throw new Error('O backup encriptado está incompleto ou malformado.');
    }
    try {
      const additionalData = new TextEncoder().encode(`${ENCRYPTED_FORMAT}:${ENCRYPTED_FORMAT_VERSION}`);
      const key = await deriveEncryptionKey(passphrase, salt, 'decrypt', backup.encryption.iterations);
      const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData }, key, ciphertext);
      backup = JSON.parse(new TextDecoder().decode(plaintext));
      encrypted = true;
    } catch {
      throw new Error('Não foi possível desencriptar o backup. Confirma a palavra-passe e a integridade do ficheiro.');
    }
  }
  if (!backup || Array.isArray(backup) || typeof backup !== 'object') throw new Error('A estrutura do backup é inválida.');
  if (backup.format !== FORMAT || backup.formatVersion !== FORMAT_VERSION) {
    throw new Error('Formato de backup não reconhecido ou versão não suportada.');
  }
  if (!Number.isInteger(backup.schemaVersion) || backup.schemaVersion < 1 || backup.schemaVersion > DB_VERSION) {
    throw new Error(`Versão de dados não suportada por esta aplicação (backup ${backup.schemaVersion ?? 'desconhecida'}, aplicação ${DB_VERSION}).`);
  }
  if (!Number.isFinite(Date.parse(backup.exportedAt))) throw new Error('A data de criação do backup é inválida.');
  if (backup.checksum?.algorithm !== 'SHA-256' || !/^[a-f0-9]{64}$/i.test(backup.checksum.value || '')) {
    throw new Error('O backup não contém uma assinatura de integridade válida.');
  }

  const storeNames = Object.values(STORES).sort();
  const backupStoreNames = Object.keys(backup.stores || {}).sort();
  const expectedStoreNames = storeNames.filter(name => (STORE_INTRODUCED_IN[name] || 1) <= backup.schemaVersion);
  if (expectedStoreNames.length !== backupStoreNames.length
    || expectedStoreNames.some((name, index) => name !== backupStoreNames[index])) {
    throw new Error('O backup não contém todas as áreas de dados esperadas para a sua versão.');
  }
  const expectedChecksum = await sha256(withoutChecksum(backup));
  if (expectedChecksum !== backup.checksum.value.toLowerCase()) {
    throw new Error('A verificação de integridade falhou. O ficheiro pode estar incompleto ou alterado; nenhum dado foi importado.');
  }

  const stores = {};
  for (const storeName of storeNames) {
    if (!Object.prototype.hasOwnProperty.call(backup.stores, storeName)) {
      stores[storeName] = [];
      continue;
    }
    if (!Array.isArray(backup.stores[storeName])) throw new Error(`A lista de dados “${storeName}” está inválida.`);
    stores[storeName] = await Promise.all(backup.stores[storeName].map(decodeValue));
    validateStoreRecords(storeName, stores[storeName]);
  }

  return {
    exportedAt: backup.exportedAt,
    schemaVersion: backup.schemaVersion,
    encrypted,
    stores,
    storeCounts: Object.fromEntries(storeNames.map(name => [name, stores[name].length])),
    totalRecords: Object.values(stores).reduce((total, records) => total + records.length, 0)
  };
}

export async function restoreBackup(backup, mode) {
  if (!backup?.stores || !['merge', 'replace'].includes(mode)) throw new Error('Modo de restauro inválido.');
  await initDB();
  await DB.restoreAllStores(backup.stores, mode === 'replace');
}
