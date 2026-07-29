const DB = 'speed-guard-db';
const STORE = 'packages';
const INDEX_KEY = 'package-index-meta';
const INDEX_URL = '/data/packages/index.v1.json';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PACKAGE_SCHEMA_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function get(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function put(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

function dataKey(id) { return `package:${id}`; }
function metaKey(id) { return `package-meta:${id}`; }

function assertString(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Campo ${field} non valido`);
}

export function validatePackageIndex(index) {
  if (index?.schemaVersion !== 1 || !Array.isArray(index.packages)) throw new Error('Indice pacchetti non valido');
  const ids = new Set();
  for (const entry of index.packages) {
    ['id', 'label', 'coverage', 'url', 'version', 'lastUpdated', 'source', 'sourceUrl', 'license', 'checksumSha256'].forEach((field) => assertString(entry[field], field));
    if (ids.has(entry.id)) throw new Error(`Pacchetto duplicato nell'indice: ${entry.id}`);
    if (!/^[a-f0-9]{64}$/.test(entry.checksumSha256)) throw new Error(`Checksum non valido per ${entry.id}`);
    if (!Number.isInteger(entry.recordCount) || entry.recordCount < 0) throw new Error(`Conteggio non valido per ${entry.id}`);
    ids.add(entry.id);
  }
  return index;
}

export function validateCameraPackage(pkg, expected) {
  if (pkg?.schemaVersion !== PACKAGE_SCHEMA_VERSION || !Array.isArray(pkg.items)) throw new Error('Schema pacchetto non valido');
  ['id', 'label', 'coverage', 'version', 'lastUpdated', 'source', 'sourceUrl', 'license', 'attribution'].forEach((field) => assertString(pkg[field], field));
  if (pkg.directionConvention !== 'controlled_traffic') throw new Error('Convenzione direzione non valida');
  if (expected && (pkg.id !== expected.id || pkg.version !== expected.version || pkg.items.length !== expected.recordCount)) {
    throw new Error('Il pacchetto non corrisponde all’indice');
  }
  const ids = new Set();
  for (const [position, item] of pkg.items.entries()) {
    ['id', 'type', 'roadName', 'country', 'source', 'lastUpdated'].forEach((field) => assertString(item[field], `items[${position}].${field}`));
    if (ids.has(item.id)) throw new Error(`Record duplicato: ${item.id}`);
    if (!Number.isFinite(item.latitude) || item.latitude < -90 || item.latitude > 90) throw new Error(`Latitudine non valida: ${item.id}`);
    if (!Number.isFinite(item.longitude) || item.longitude < -180 || item.longitude > 180) throw new Error(`Longitudine non valida: ${item.id}`);
    if (item.direction !== null && (!Number.isFinite(item.direction) || item.direction < 0 || item.direction >= 360)) throw new Error(`Direzione non valida: ${item.id}`);
    if (item.speedLimit !== null && (!Number.isInteger(item.speedLimit) || item.speedLimit <= 0 || item.speedLimit > 300)) throw new Error(`Limite non valido: ${item.id}`);
    ids.add(item.id);
  }
  return pkg;
}

async function sha256(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function fetchIndex() {
  const response = await fetch(INDEX_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error('Download indice pacchetti non riuscito');
  return validatePackageIndex(await response.json());
}

export async function loadPackageIndex({ refresh = false } = {}) {
  const cached = await get(INDEX_KEY);
  if (!refresh && cached?.index) return cached.index;
  try {
    const index = await fetchIndex();
    await put(INDEX_KEY, { index, checkedAt: new Date().toISOString() });
    return index;
  } catch (error) {
    if (cached?.index) return cached.index;
    throw error;
  }
}

async function download(entry) {
  const response = await fetch(entry.url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Download di ${entry.label} non riuscito`);
  const bytes = await response.arrayBuffer();
  const checksum = await sha256(bytes);
  if (checksum !== entry.checksumSha256) throw new Error(`Checksum di ${entry.label} non valido`);
  let pkg;
  try { pkg = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error(`JSON di ${entry.label} non valido`); }
  return validateCameraPackage(pkg, entry);
}

async function saveAtomically(entry, pkg, extraMeta = {}) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const now = new Date().toISOString();
    store.put(pkg, dataKey(entry.id));
    store.put({ ...extraMeta, packageId: entry.id, version: entry.version, downloadedAt: now, itemCount: pkg.items.length }, metaKey(entry.id));
    tx.oncomplete = () => resolve(pkg);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Salvataggio pacchetto annullato'));
  });
}

export async function downloadPackage(packageId) {
  const index = await loadPackageIndex({ refresh: true });
  const entry = index.packages.find((item) => item.id === packageId);
  if (!entry) throw new Error('Pacchetto non presente nell’indice');
  const pkg = await download(entry);
  return saveAtomically(entry, pkg, { lastManualUpdateAt: new Date().toISOString() });
}

export async function loadCameraPackage(packageId) {
  const index = await loadPackageIndex();
  const id = packageId || index.packages[0]?.id;
  if (!id) throw new Error('Nessun pacchetto disponibile');
  const local = await get(dataKey(id));
  if (local) return validateCameraPackage(local);
  const entry = index.packages.find((item) => item.id === id);
  if (!entry) throw new Error('Pacchetto non presente nell’indice');
  return saveAtomically(entry, await download(entry));
}

export async function getPackageStates() {
  const index = await loadPackageIndex();
  return Promise.all(index.packages.map(async (entry) => ({ ...entry, localMeta: await get(metaKey(entry.id)) })));
}

export async function autoUpdatePackages({ online = navigator.onLine, force = false } = {}) {
  const cached = (await get(INDEX_KEY)) || {};
  const due = force || !cached.checkedAt || Date.now() - Date.parse(cached.checkedAt) >= WEEK_MS;
  if (!online) return { status: 'offline', updated: false };
  if (!due) return { status: 'not-due', updated: false };
  try {
    const index = await loadPackageIndex({ refresh: true });
    let updated = false;
    for (const entry of index.packages) {
      const localMeta = await get(metaKey(entry.id));
      if (localMeta && localMeta.version !== entry.version) {
        await saveAtomically(entry, await download(entry), { lastAutoUpdateAt: new Date().toISOString() });
        updated = true;
      }
    }
    return { status: updated ? 'updated' : 'current', updated };
  } catch (error) {
    await put(INDEX_KEY, { ...cached, checkedAt: new Date().toISOString(), lastError: error.message });
    return { status: 'failed', updated: false, error };
  }
}

export async function getMeta(packageId) {
  const index = await loadPackageIndex();
  const id = packageId || index.packages[0]?.id;
  return (await get(metaKey(id))) || {};
}
