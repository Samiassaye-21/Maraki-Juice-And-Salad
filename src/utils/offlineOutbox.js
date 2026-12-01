const DB_NAME = 'maraki_erp_sync_db';
const DB_VERSION = 1;
const STORE_OUTBOX = 'sync_outbox';
const STORE_EXCEPTIONS = 'sync_exceptions';

let authPaused = false;
let isDraining = false;
let retryTimer = null;
let currentExecutor = null;
const listeners = new Set();

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: 'idempotencyKey' });
      }
      if (!db.objectStoreNames.contains(STORE_EXCEPTIONS)) {
        db.createObjectStore(STORE_EXCEPTIONS, { keyPath: 'idempotencyKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore(storeName) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putInStore(storeName, item) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOutboxSnapshot() {
  const [outbox, exceptions] = await Promise.all([
    getAllFromStore(STORE_OUTBOX),
    getAllFromStore(STORE_EXCEPTIONS)
  ]);
  outbox.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  exceptions.sort((a, b) => (b.failedAt || 0) - (a.failedAt || 0));
  return {
    pendingCount: outbox.length,
    authPaused,
    outbox,
    exceptions
  };
}

async function notifyListeners() {
  const snap = await getOutboxSnapshot();
  listeners.forEach(fn => {
    try {
      fn(snap);
    } catch {}
  });
}

export function subscribeOutbox(listener) {
  listeners.add(listener);
  getOutboxSnapshot().then(snap => listener(snap));
  return () => listeners.delete(listener);
}

export function registerOutboxExecutor(executor) {
  currentExecutor = executor;
}

export function classifySyncError(error) {
  const msg = String(error?.message || error?.error_description || error || '');
  const status = Number(error?.status || error?.code || 0);

  if (status === 401 || /jwt|unauthorized|invalid_token|expired/i.test(msg)) {
    return 'auth_expired';
  }
  if (
    /SHIFT_CLOSED|INSUFFICIENT_STOCK|MENU_ITEM_NOT_FOUND|INVALID_SETTLEMENT_AMOUNT|ADARI_ACCOUNT_NOT_FOUND|SHIFT_NOT_FOUND/i.test(msg) ||
    (status >= 400 && status < 500 && status !== 408 && status !== 429)
  ) {
    return 'terminal_conflict';
  }
  return 'retryable';
}

export async function enqueueMutation(rpcName, payload, meta = {}) {
  const idempotencyKey =
    payload?.p_idempotency_key ||
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

  const record = {
    idempotencyKey,
    rpcName,
    payload: { ...payload, p_idempotency_key: idempotencyKey },
    meta,
    attempts: 0,
    createdAt: Date.now()
  };

  await putInStore(STORE_OUTBOX, record);
  await notifyListeners();
  return drainOutbox();
}

export async function drainOutbox(executor = currentExecutor) {
  if (isDraining || authPaused || !executor) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  isDraining = true;
  let lastResult = null;

  try {
    const snap = await getOutboxSnapshot();
    for (const item of snap.outbox) {
      if (authPaused) break;
      try {
        const res = await executor(item.rpcName, item.payload);
        if (res?.error) {
          throw res.error;
        }
        await deleteFromStore(STORE_OUTBOX, item.idempotencyKey);
        lastResult = res?.data ?? res;
      } catch (err) {
        const kind = classifySyncError(err);
        if (kind === 'auth_expired') {
          authPaused = true;
          break;
        }
        if (kind === 'terminal_conflict') {
          await deleteFromStore(STORE_OUTBOX, item.idempotencyKey);
          await putInStore(STORE_EXCEPTIONS, {
            ...item,
            error: String(err?.message || err),
            failedAt: Date.now()
          });
          continue; // Never block subsequent valid orders
        }
        // Retryable: increment attempts & schedule backoff, stop FIFO head
        const nextAttempts = (item.attempts || 0) + 1;
        await putInStore(STORE_OUTBOX, { ...item, attempts: nextAttempts, lastError: String(err?.message || err) });
        const delayMs = Math.min(30000, 1000 * Math.pow(2, Math.min(5, nextAttempts)));
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(() => drainOutbox(executor), delayMs);
        break;
      }
    }
  } finally {
    isDraining = false;
    await notifyListeners();
  }

  return lastResult;
}

export async function pauseOutboxForAuth() {
  authPaused = true;
  await notifyListeners();
}

export async function resumeOutbox() {
  authPaused = false;
  await notifyListeners();
  return drainOutbox();
}

export async function dismissSyncException(idempotencyKey) {
  await deleteFromStore(STORE_EXCEPTIONS, idempotencyKey);
  await notifyListeners();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    drainOutbox();
  });
}
