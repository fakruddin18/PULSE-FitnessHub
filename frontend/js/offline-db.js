/**
 * Pulse Fitness Hub - Account-Specific IndexedDB Offline Storage & Sync Engine
 *
 * Security guarantees:
 *   - Stores cached fitness data and pending operations strictly partitioned by userId.
 *   - Never stores passwords, password hashes, session cookies, or auth tokens.
 *   - Never auto-authenticates a user from cached account metadata.
 *   - Never uploads one account's queued operations under another account's session.
 */
(function(global) {
  'use strict';

  const DB_NAME = 'pulse_fitness_offline_v1';
  const DB_VERSION = 1;
  const OFFLINE_UNLOCK_KEY = 'pulse_offline_unlocked_uid';
  const RETRY_DELAYS_MS = [2000, 5000, 15000, 30000, 60000, 120000];
  const HEALTH_TIMEOUT_MS = 4000;
  const PERIODIC_SYNC_MS = 15000;

  let dbInstance = null;
  let dbOpenPromise = null;
  let idbUnavailable = false;
  let seqCounter = Date.now();

  function generateUUID() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function createTempId() {
    return `local_${generateUUID()}`;
  }

  function isTempId(id) {
    return typeof id === 'string' && id.startsWith('local_');
  }

  function nextSeq() {
    seqCounter += 1;
    return seqCounter;
  }

  function escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return String(text ?? '').replace(/[&<>"']/g, (m) => map[m]);
  }

  function openDB() {
    if (idbUnavailable) return Promise.resolve(null);
    if (dbInstance) return Promise.resolve(dbInstance);
    if (dbOpenPromise) return dbOpenPromise;

    if (!global.indexedDB) {
      idbUnavailable = true;
      return Promise.resolve(null);
    }

    dbOpenPromise = new Promise((resolve) => {
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = (event) => {
          const db = event.target.result;

          // Non-sensitive metadata about previously authenticated accounts
          if (!db.objectStoreNames.contains('accounts')) {
            db.createObjectStore('accounts', { keyPath: 'userId' });
          }

          // Account-isolated cached fitness data
          if (!db.objectStoreNames.contains('account_cache')) {
            const cacheStore = db.createObjectStore('account_cache', { keyPath: ['userId', 'key'] });
            cacheStore.createIndex('by_user', 'userId', { unique: false });
          }

          // Persistent offline operations queue (ordered strictly by [userId, seq])
          if (!db.objectStoreNames.contains('sync_queue')) {
            const queueStore = db.createObjectStore('sync_queue', { keyPath: 'operationId' });
            queueStore.createIndex('by_user_seq', ['userId', 'seq'], { unique: false });
            queueStore.createIndex('by_user_status', ['userId', 'status'], { unique: false });
          }

          // Temp local ID -> real MySQL ID mapping (isolated per account & entity type)
          if (!db.objectStoreNames.contains('id_map')) {
            const mapStore = db.createObjectStore('id_map', { keyPath: ['userId', 'entityType', 'tempId'] });
            mapStore.createIndex('by_user', 'userId', { unique: false });
          }
        };

        req.onsuccess = (event) => {
          dbInstance = event.target.result;
          dbInstance.onversionchange = () => {
            dbInstance.close();
            dbInstance = null;
            dbOpenPromise = null;
          };
          resolve(dbInstance);
        };

        req.onerror = () => {
          console.warn('[PulseOfflineDB] IndexedDB open failed; offline persistence disabled.');
          idbUnavailable = true;
          dbOpenPromise = null;
          resolve(null);
        };

        req.onblocked = () => {
          console.warn('[PulseOfflineDB] IndexedDB upgrade blocked by another tab.');
          // Allow a later call to retry after the other tab closes its database connection.
          dbOpenPromise = null;
          resolve(null);
        };
      } catch (err) {
        console.warn('[PulseOfflineDB] IndexedDB error:', err.message);
        idbUnavailable = true;
        dbOpenPromise = null;
        resolve(null);
      }
    });

    return dbOpenPromise;
  }

  function idbRequest(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
    });
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }

  // Only allow safe non-sensitive fields into accounts metadata store
  function sanitizeAccountMeta(user) {
    return {
      userId: String(user.id),
      displayName: String(user.displayName || (user.profile && user.profile.name) || 'Pulse User').slice(0, 80),
      email: String(user.email || '').slice(0, 255),
      lastOnlineAuthAt: new Date().toISOString(),
      hasCachedData: true
    };
  }

  const PulseOfflineDB = {
    generateUUID,
    createTempId,
    isTempId,
    open: openDB,

    // --- Offline-access session marker (tab-scoped, NEVER auto-authenticates) ---
    getOfflineUnlockedUserId() {
      try {
        return global.sessionStorage ? global.sessionStorage.getItem(OFFLINE_UNLOCK_KEY) : null;
      } catch {
        return null;
      }
    },

    setOfflineUnlockedUserId(userId) {
      try {
        if (!global.sessionStorage) return;
        if (userId) {
          global.sessionStorage.setItem(OFFLINE_UNLOCK_KEY, String(userId));
        } else {
          global.sessionStorage.removeItem(OFFLINE_UNLOCK_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    },

    clearOfflineUnlock() {
      this.setOfflineUnlockedUserId(null);
    },

    // --- Non-sensitive account metadata ---
    async saveAccountMeta(user) {
      if (!user || !user.id) return false;
      const db = await openDB();
      if (!db) return false;
      const tx = db.transaction('accounts', 'readwrite');
      const store = tx.objectStore('accounts');
      const existing = await idbRequest(store.get(String(user.id))).catch(() => null);
      const record = {
        ...(existing || {}),
        ...sanitizeAccountMeta(user)
      };
      store.put(record);
      await txDone(tx);
      return true;
    },

    async touchLastSynced(userId) {
      if (!userId) return;
      const db = await openDB();
      if (!db) return;
      const tx = db.transaction('accounts', 'readwrite');
      const store = tx.objectStore('accounts');
      const existing = await idbRequest(store.get(String(userId))).catch(() => null);
      if (existing) {
        existing.lastSyncedAt = new Date().toISOString();
        store.put(existing);
        await txDone(tx);
      }
    },

    async getAccountMeta(userId) {
      if (!userId) return null;
      const db = await openDB();
      if (!db) return null;
      const tx = db.transaction('accounts', 'readonly');
      return (await idbRequest(tx.objectStore('accounts').get(String(userId)))) || null;
    },

    async getMostRecentCachedAccount() {
      const db = await openDB();
      if (!db) return null;
      const tx = db.transaction('accounts', 'readonly');
      const all = (await idbRequest(tx.objectStore('accounts').getAll())) || [];
      if (all.length === 0) return null;
      all.sort((a, b) => String(b.lastOnlineAuthAt || '').localeCompare(String(a.lastOnlineAuthAt || '')));
      return all[0];
    },

    // --- Account-isolated cache (strictly keyed by [userId, key]) ---
    async setCache(userId, key, value) {
      if (!userId || !key) return false;
      const db = await openDB();
      if (!db) return false;
      const tx = db.transaction('account_cache', 'readwrite');
      tx.objectStore('account_cache').put({
        userId: String(userId),
        key: String(key),
        value,
        updatedAt: new Date().toISOString()
      });
      await txDone(tx);
      return true;
    },

    async setCacheBatch(userId, entries) {
      if (!userId || !Array.isArray(entries) || entries.length === 0) return false;
      const db = await openDB();
      if (!db) return false;
      const uid = String(userId);
      const now = new Date().toISOString();
      const tx = db.transaction('account_cache', 'readwrite');
      const store = tx.objectStore('account_cache');
      for (const [key, value] of entries) {
        if (key !== undefined && value !== undefined) {
          store.put({ userId: uid, key: String(key), value, updatedAt: now });
        }
      }
      await txDone(tx);
      return true;
    },

    async getCache(userId, key) {
      if (!userId || !key) return null;
      const db = await openDB();
      if (!db) return null;
      const tx = db.transaction('account_cache', 'readonly');
      const rec = await idbRequest(tx.objectStore('account_cache').get([String(userId), String(key)]));
      return rec ? rec.value : null;
    },

    async getAllCacheForUser(userId) {
      if (!userId) return {};
      const db = await openDB();
      if (!db) return {};
      const tx = db.transaction('account_cache', 'readonly');
      const idx = tx.objectStore('account_cache').index('by_user');
      const rows = (await idbRequest(idx.getAll(String(userId)))) || [];
      const out = {};
      for (const row of rows) {
        out[row.key] = row.value;
      }
      return out;
    },

    // --- Temp ID <-> Server ID mapping ---
    async setIdMapping(userId, entityType, tempId, serverId) {
      if (!userId || !entityType || !tempId || serverId === undefined || serverId === null) return;
      const db = await openDB();
      if (!db) return;
      const tx = db.transaction('id_map', 'readwrite');
      tx.objectStore('id_map').put({
        userId: String(userId),
        entityType: String(entityType),
        tempId: String(tempId),
        serverId: String(serverId),
        mappedAt: new Date().toISOString()
      });
      await txDone(tx);
    },

    async resolveId(userId, entityType, maybeTempId) {
      if (!isTempId(maybeTempId)) return maybeTempId;
      const db = await openDB();
      if (!db) return null;
      const tx = db.transaction('id_map', 'readonly');
      const rec = await idbRequest(
        tx.objectStore('id_map').get([String(userId), String(entityType), String(maybeTempId)])
      );
      return rec ? rec.serverId : null;
    },

    // --- Persistent sync operations queue ---
    async enqueueOperation({ operationId, userId, type, payload, tempId = null, targetTempId = null, lastError = null, status = 'pending' }) {
      if (!userId || !type) throw new Error('Operation requires userId and type.');
      const db = await openDB();
      if (!db) throw new Error('Offline storage is unavailable in this browser.');

      const op = {
        operationId: operationId || generateUUID(),
        userId: String(userId),
        seq: nextSeq(),
        type: String(type),
        payload: payload !== undefined ? JSON.parse(JSON.stringify(payload)) : {},
        tempId: tempId ? String(tempId) : null,
        targetTempId: targetTempId ? String(targetTempId) : null,
        createdAt: new Date().toISOString(),
        status,
        attempts: 0,
        nextRetryAt: 0,
        lastError
      };

      const tx = db.transaction('sync_queue', 'readwrite');
      tx.objectStore('sync_queue').put(op);
      await txDone(tx);
      return op;
    },

    async getOperationsForUser(userId) {
      if (!userId) return [];
      const db = await openDB();
      if (!db) return [];
      const uid = String(userId);
      const tx = db.transaction('sync_queue', 'readonly');
      const idx = tx.objectStore('sync_queue').index('by_user_seq');
      const range = global.IDBKeyRange.bound([uid, 0], [uid, Number.MAX_SAFE_INTEGER]);
      const rows = (await idbRequest(idx.getAll(range))) || [];
      rows.sort((a, b) => a.seq - b.seq);
      return rows;
    },

    async updateOperation(op) {
      if (!op || !op.operationId) return;
      const db = await openDB();
      if (!db) return;
      const tx = db.transaction('sync_queue', 'readwrite');
      tx.objectStore('sync_queue').put(op);
      await txDone(tx);
    },

    async deleteOperation(operationId) {
      if (!operationId) return;
      const db = await openDB();
      if (!db) return;
      const tx = db.transaction('sync_queue', 'readwrite');
      tx.objectStore('sync_queue').delete(String(operationId));
      await txDone(tx);
    },

    async getQueueCounts(userId) {
      const ops = await this.getOperationsForUser(userId);
      let pending = 0;
      let failed = 0;
      let syncing = 0;
      let lastError = null;
      for (const op of ops) {
        if (op.status === 'failed') {
          failed += 1;
          lastError = op.lastError || lastError;
        } else if (op.status === 'syncing') {
          syncing += 1;
        } else {
          pending += 1;
        }
      }
      return { total: ops.length, pending, failed, syncing, lastError };
    }
  };

  // ============================================================================
  // Automatic Synchronization Engine & Unobtrusive Status UI
  // ============================================================================
  const syncState = {
    status: 'hidden', // 'hidden' | 'offline' | 'pending' | 'syncing' | 'synced' | 'error'
    pendingCount: 0,
    failedCount: 0,
    lastError: null,
    lastSyncedAt: null,
    backendReachable: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    isSyncing: false
  };

  let activeSyncPromise = null;
  let periodicTimer = null;
  let retryTimer = null;
  let uiPopoverOpen = false;

  function getVerifiedUserId() {
    if (!global.PulseAuth || typeof global.PulseAuth.isServerVerified !== 'function') return null;
    if (!global.PulseAuth.isServerVerified()) return null;
    const uid = global.PulseAuth.getUserId();
    return uid ? String(uid) : null;
  }

  function getActiveAccountUserId() {
    if (global.PulseAuth && global.PulseAuth.getUserId()) {
      return String(global.PulseAuth.getUserId());
    }
    if (global.pulseStore && global.pulseStore.remote && global.pulseStore.remote.active && global.pulseStore.remote.user) {
      return String(global.pulseStore.remote.user.id);
    }
    return null;
  }

  function isNetworkOrTransientError(err) {
    if (!err) return true;
    const status = Number(err.status || 0);
    if (status === 0) return true; // Fetch/network/abort failure
    if (status === 408 || status === 429 || status >= 500) return true;
    return false;
  }

  function entityTypeForOp(type) {
    if (type.startsWith('workout.')) return 'workout';
    if (type.startsWith('customWorkout.')) return 'customWorkout';
    if (type.startsWith('meal.')) return 'meal';
    if (type.startsWith('customFood.')) return 'customFood';
    return null;
  }

  function isCreateOp(type) {
    return type === 'workout.add' || type === 'meal.add' || type === 'customWorkout.create';
  }

  async function checkBackendReachable() {
    if (!global.PulseAPI || typeof global.fetch !== 'function') return false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS) : null;

    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {})
      });
      if (timer) clearTimeout(timer);
      const reachable = res.ok;
      syncState.backendReachable = reachable;
      return reachable;
    } catch {
      if (timer) clearTimeout(timer);
      syncState.backendReachable = false;
      return false;
    }
  }

  async function dispatchOperation(op) {
    const api = global.PulseAPI;
    if (!api) throw new Error('API client is not ready.');

    const uid = op.userId;
    const opId = op.operationId;
    const p = op.payload || {};
    const entityType = entityTypeForOp(op.type);

    // Resolve temporary ID to real MySQL ID when editing/deleting an offline-created record
    let resolvedId = p.id;
    if (op.targetTempId || isTempId(p.id)) {
      const target = op.targetTempId || p.id;
      const mapped = await PulseOfflineDB.resolveId(uid, entityType, target);
      if (!mapped) {
        const depErr = new Error('Waiting for parent record to synchronize first.');
        depErr.isDependencyMissing = true;
        throw depErr;
      }
      resolvedId = mapped;
    }

    switch (op.type) {
      case 'water.add':
        return await api.addWater(p.amount, p.date, opId);
      case 'steps.add':
        return await api.addSteps(p.steps, p.date, opId);
      case 'workout.add':
        return await api.addWorkout(p, opId);
      case 'workout.delete':
        return await api.deleteWorkout(resolvedId, opId);
      case 'customWorkout.create':
        return await api.createCustomWorkout(p, opId);
      case 'customWorkout.update':
        return await api.updateCustomWorkout(resolvedId, p, opId);
      case 'customWorkout.delete':
        return await api.deleteCustomWorkout(resolvedId, opId);
      case 'meal.add':
        return await api.addMeal(p, opId);
      case 'meal.edit':
        return await api.updateMeal(resolvedId, p, opId);
      case 'meal.delete':
        return await api.deleteMeal(resolvedId, opId);
      case 'customFood.save':
        return await api.saveCustomFood(p, opId);
      case 'goals.update':
        return await api.updateGoals(p, opId);
      case 'profile.update':
        return await api.updateProfile(p, opId);
      case 'preferences.update':
        return await api.updatePreferences(p, opId);
      default:
        throw new Error(`Unsupported sync operation type: ${op.type}`);
    }
  }

  function scheduleBackoffRetry(delayMs) {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      PulseSync.syncNow({ manual: false });
    }, Math.max(1000, delayMs));
  }

  async function refreshStatusUI(explicitState = null) {
    const uid = getActiveAccountUserId();
    if (!uid) {
      syncState.status = 'hidden';
      syncState.pendingCount = 0;
      syncState.failedCount = 0;
      syncState.lastError = null;
      renderSyncPill();
      return;
    }

    const counts = await PulseOfflineDB.getQueueCounts(uid);
    const meta = await PulseOfflineDB.getAccountMeta(uid);
    syncState.pendingCount = counts.pending + counts.syncing;
    syncState.failedCount = counts.failed;
    syncState.lastError = counts.lastError;
    if (meta && meta.lastSyncedAt) syncState.lastSyncedAt = meta.lastSyncedAt;

    if (explicitState) {
      syncState.status = explicitState;
    } else if (syncState.isSyncing) {
      syncState.status = 'syncing';
    } else if (!syncState.backendReachable || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      syncState.status = 'offline';
    } else if (counts.failed > 0) {
      syncState.status = 'error';
    } else if (counts.pending + counts.syncing > 0) {
      syncState.status = 'pending';
    } else {
      syncState.status = 'synced';
    }

    renderSyncPill();
  }

  async function runSyncLoop({ manual = false } = {}) {
    const uid = getVerifiedUserId();
    if (!uid) {
      // Never upload operations without an active server-verified session for this exact account
      await refreshStatusUI();
      return { synced: 0, skipped: true, reason: 'unauthenticated' };
    }

    const ops = await PulseOfflineDB.getOperationsForUser(uid);
    if (ops.length === 0) {
      const reachable = manual ? await checkBackendReachable() : syncState.backendReachable;
      if (reachable) {
        await PulseOfflineDB.touchLastSynced(uid);
      }
      await refreshStatusUI();
      return { synced: 0, pending: 0 };
    }

    // Confirm backend is actually reachable (navigator.onLine is only a hint)
    const reachable = await checkBackendReachable();
    if (!reachable) {
      await refreshStatusUI('offline');
      return { synced: 0, pending: ops.length, reason: 'offline' };
    }

    syncState.isSyncing = true;
    await refreshStatusUI('syncing');

    let syncedCount = 0;
    let earliestRetryMs = null;
    const blockedTempIds = new Set();

    try {
      for (const op of ops) {
        // Double-check ownership & active session before EVERY request
        const currentVerifiedUid = getVerifiedUserId();
        if (!currentVerifiedUid || currentVerifiedUid !== op.userId) {
          break;
        }

        // Skip operations dependent on a failed/unmapped offline create
        if (op.targetTempId && blockedTempIds.has(op.targetTempId)) {
          continue;
        }

        // Permanent failures stay queued for user review; only an explicit
        // manual retry should send them again. Transient failures use backoff.
        if (!manual && op.status === 'failed' && !op.nextRetryAt) {
          if (isCreateOp(op.type) && op.tempId) blockedTempIds.add(op.tempId);
          // Preserve queue order: later operations must not pass this failure.
          break;
        }

        // Respect backoff window on automatic runs (manual retries run immediately)
        if (!manual && op.status === 'failed' && op.nextRetryAt && Date.now() < op.nextRetryAt) {
          const wait = op.nextRetryAt - Date.now();
          if (earliestRetryMs === null || wait < earliestRetryMs) earliestRetryMs = wait;
          if (isCreateOp(op.type) && op.tempId) blockedTempIds.add(op.tempId);
          // Do not let newer operations overtake an older operation in backoff.
          break;
        }

        op.status = 'syncing';
        await PulseOfflineDB.updateOperation(op);

        try {
          const res = await dispatchOperation(op);

          // Record temp -> real MySQL ID mapping if this operation created a record offline
          const entityType = entityTypeForOp(op.type);
          const serverId = res && res.data && res.data.id !== undefined ? String(res.data.id) : null;
          if (op.tempId && entityType && serverId) {
            await PulseOfflineDB.setIdMapping(op.userId, entityType, op.tempId, serverId);
            if (global.pulseStore && typeof global.pulseStore.replaceTempId === 'function') {
              global.pulseStore.replaceTempId(entityType, op.tempId, res.data);
            }
          }

          await PulseOfflineDB.deleteOperation(op.operationId);
          syncedCount += 1;
        } catch (err) {
          // Expired session: stop immediately without discarding pending data
          if (err && Number(err.status) === 401) {
            op.status = 'pending';
            op.lastError = 'Session expired. Sign in again to synchronize.';
            await PulseOfflineDB.updateOperation(op);
            global.dispatchEvent(new CustomEvent('pulse:unauthorized', { detail: { source: 'sync' } }));
            break;
          }

          if (err && err.isDependencyMissing) {
            op.status = 'pending';
            op.lastError = err.message;
            await PulseOfflineDB.updateOperation(op);
            continue;
          }

          const attempts = Number(op.attempts || 0) + 1;
          const isTransient = isNetworkOrTransientError(err);
          const backoff = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];

          op.status = 'failed';
          op.attempts = attempts;
          op.lastError = err && err.message ? String(err.message) : 'Synchronization failed.';
          // Keep permanent 4xx failures in the queue, but don't retry them
          // automatically. The user can retry after correcting the underlying issue.
          op.nextRetryAt = isTransient ? Date.now() + backoff : 0;
          await PulseOfflineDB.updateOperation(op);

          if (isCreateOp(op.type) && op.tempId) {
            blockedTempIds.add(op.tempId);
          }

          // For network / 5xx / migration-missing failures, preserve FIFO order and stop this batch
          if (isTransient) {
            if (Number(err && err.status) === 0) syncState.backendReachable = false;
            earliestRetryMs = backoff;
            break;
          }

          // A permanent failure also blocks newer operations to preserve FIFO order.
          break;
        }
      }

      if (syncedCount > 0) {
        await PulseOfflineDB.touchLastSynced(uid);
        if (global.pulseStore && typeof global.pulseStore.syncFromBackend === 'function') {
          await global.pulseStore.syncFromBackend();
        }
      }
    } finally {
      syncState.isSyncing = false;
      await refreshStatusUI();
      if (earliestRetryMs !== null && syncState.backendReachable && getVerifiedUserId()) {
        scheduleBackoffRetry(earliestRetryMs);
      }
    }

    const remaining = await PulseOfflineDB.getQueueCounts(uid);
    return { synced: syncedCount, pending: remaining.total, failed: remaining.failed };
  }

  // --- Unobtrusive Sync Status Pill & Popover (matches existing design tokens) ---
  function getStatusMeta() {
    const totalPending = syncState.pendingCount;
    switch (syncState.status) {
      case 'offline':
        return {
          cls: 'offline',
          label: totalPending > 0 ? `Offline (${totalPending})` : 'Offline',
          title: 'Offline — changes saved locally'
        };
      case 'pending':
        return {
          cls: 'pending',
          label: `Pending (${totalPending})`,
          title: 'Pending — changes waiting to synchronize'
        };
      case 'syncing':
        return {
          cls: 'syncing',
          label: 'Syncing...',
          title: 'Syncing — synchronization in progress'
        };
      case 'error':
        return {
          cls: 'error',
          label: `Sync Error (${syncState.failedCount})`,
          title: 'Error — synchronization needs attention'
        };
      case 'synced':
        return {
          cls: 'synced',
          label: 'Synced',
          title: 'Synced — all changes synchronized'
        };
      default:
        return { cls: 'hidden', label: '', title: '' };
    }
  }

  function ensureSyncPillMounted() {
    let pill = document.getElementById('pulseSyncStatusPill');
    if (pill) return pill;

    const host = document.querySelector('.top-bar-controls, .top-actions-strip');
    if (!host) return null;

    pill = document.createElement('button');
    pill.type = 'button';
    pill.id = 'pulseSyncStatusPill';
    pill.className = 'pulse-sync-pill hidden';
    pill.setAttribute('aria-label', 'Synchronization status');
    pill.innerHTML = '<span class="pulse-sync-dot"></span><span class="pulse-sync-label"></span>';
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSyncPopover(pill);
    });

    // Place unobtrusively near the start of the right-hand controls strip
    const bell = host.querySelector('.notification-wrapper, #notifBellBtn, .notification-btn');
    if (bell && bell.parentElement === host) {
      host.insertBefore(pill, bell);
    } else {
      host.prepend(pill);
    }
    return pill;
  }

  function renderSyncPill() {
    const pill = ensureSyncPillMounted();
    if (!pill) return;

    const meta = getStatusMeta();
    pill.className = `pulse-sync-pill ${meta.cls}`;
    pill.title = meta.title;
    const labelEl = pill.querySelector('.pulse-sync-label');
    if (labelEl) labelEl.textContent = meta.label;

    if (uiPopoverOpen) {
      updateSyncPopoverContent();
    }
  }

  function updateSyncPopoverContent() {
    const pop = document.getElementById('pulseSyncPopover');
    if (!pop) return;
    const meta = getStatusMeta();
    const lastSyncText = syncState.lastSyncedAt
      ? new Date(syncState.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'Not yet';
    const isVerified = Boolean(getVerifiedUserId());
    const pendingTotal = syncState.pendingCount + syncState.failedCount;

    pop.innerHTML = `
      <div class="pulse-sync-pop-head">
        <span class="pulse-sync-dot ${meta.cls}"></span>
        <strong>${escapeHtml(meta.title || 'Sync Status')}</strong>
      </div>
      <div class="pulse-sync-pop-meta">
        <div>Pending changes: <strong>${pendingTotal}</strong></div>
        <div>Last synced: <strong>${escapeHtml(lastSyncText)}</strong></div>
        ${!isVerified ? '<div class="pulse-sync-pop-note">Sign in while online to synchronize queued changes.</div>' : ''}
        ${syncState.lastError ? `<div class="pulse-sync-pop-err">${escapeHtml(syncState.lastError)}</div>` : ''}
      </div>
      <button type="button" class="pulse-sync-pop-btn" id="pulseSyncNowBtn" ${syncState.isSyncing ? 'disabled' : ''}>
        ${syncState.isSyncing ? 'Syncing...' : (isVerified ? 'Sync Now' : 'Check Connection')}
      </button>
    `;

    const btn = pop.querySelector('#pulseSyncNowBtn');
    if (btn) {
      btn.addEventListener('click', async () => {
        if (isVerified) {
          await PulseSync.syncNow({ manual: true });
        } else {
          const ok = await checkBackendReachable();
          if (ok && global.PulseAuth) {
            await global.PulseAuth.refreshSession();
          } else {
            await refreshStatusUI('offline');
          }
        }
      });
    }
  }

  function toggleSyncPopover(anchorEl) {
    const existing = document.getElementById('pulseSyncPopover');
    if (existing) {
      existing.remove();
      uiPopoverOpen = false;
      return;
    }

    const rect = anchorEl.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.id = 'pulseSyncPopover';
    pop.className = 'pulse-sync-popover';
    pop.style.top = `${rect.bottom + 8}px`;
    pop.style.right = `${Math.max(10, global.innerWidth - rect.right)}px`;
    document.body.appendChild(pop);
    uiPopoverOpen = true;
    updateSyncPopoverContent();

    const close = (e) => {
      if (!pop.contains(e.target) && !anchorEl.contains(e.target)) {
        pop.remove();
        uiPopoverOpen = false;
        document.removeEventListener('click', close);
      }
    };
    setTimeout(() => document.addEventListener('click', close), 30);
  }

  function showOfflineResumeBanner(accountMeta) {
    if (!accountMeta || !accountMeta.userId) return;
    if (document.getElementById('pulseOfflineResumeBanner')) return;

    const banner = document.createElement('div');
    banner.id = 'pulseOfflineResumeBanner';
    banner.className = 'pulse-offline-resume-banner';
    banner.innerHTML = `
      <div class="pulse-offline-resume-text">
        <strong>Server unreachable</strong> — view cached offline data for <span>${escapeHtml(accountMeta.displayName)}</span>? (Sign-in required when back online to sync.)
      </div>
      <div class="pulse-offline-resume-actions">
        <button type="button" class="pulse-sync-pop-btn" id="pulseContinueOfflineBtn">Continue Offline</button>
        <button type="button" class="pulse-offline-dismiss-btn" id="pulseDismissOfflineBtn" aria-label="Dismiss">&times;</button>
      </div>
    `;

    document.body.appendChild(banner);
    banner.querySelector('#pulseContinueOfflineBtn').addEventListener('click', async () => {
      banner.remove();
      if (global.PulseAuth && typeof global.PulseAuth.enterOfflineMode === 'function') {
        await global.PulseAuth.enterOfflineMode(accountMeta);
      }
    });
    banner.querySelector('#pulseDismissOfflineBtn').addEventListener('click', () => {
      banner.remove();
    });
  }

  function hideOfflineResumeBanner() {
    const banner = document.getElementById('pulseOfflineResumeBanner');
    if (banner) banner.remove();
  }

  function startPeriodicMonitor() {
    if (periodicTimer) return;
    periodicTimer = setInterval(async () => {
      const uid = getActiveAccountUserId();
      if (!uid) return;

      const counts = await PulseOfflineDB.getQueueCounts(uid);
      if (getVerifiedUserId() && counts.total > 0) {
        await PulseSync.syncNow({ manual: false });
      } else if (!getVerifiedUserId() && global.PulseAuth && global.PulseAuth.isOfflineMode && global.PulseAuth.isOfflineMode()) {
        // Silently probe backend so we prompt re-auth / sync when server returns
        const reachable = await checkBackendReachable();
        if (reachable && global.PulseAuth) {
          await global.PulseAuth.refreshSession();
        }
      }
    }, PERIODIC_SYNC_MS);
  }

  const PulseSync = {
    getState() {
      return { ...syncState };
    },

    checkBackendReachable,
    refreshStatusUI,
    showOfflineResumeBanner,
    hideOfflineResumeBanner,
    markOffline() {
      syncState.backendReachable = false;
      return refreshStatusUI('offline');
    },
    markReachable() {
      syncState.backendReachable = true;
      return refreshStatusUI();
    },

    async syncNow(options = {}) {
      if (activeSyncPromise) return activeSyncPromise;
      activeSyncPromise = runSyncLoop(options).finally(() => {
        activeSyncPromise = null;
      });
      return activeSyncPromise;
    },

    init() {
      openDB();
      startPeriodicMonitor();

      global.addEventListener('online', async () => {
        // Browser online event is a hint only — verify backend via /api/health
        const reachable = await checkBackendReachable();
        if (!reachable) {
          await refreshStatusUI('offline');
          return;
        }
        if (global.PulseAuth && typeof global.PulseAuth.refreshSession === 'function' && !getVerifiedUserId()) {
          await global.PulseAuth.refreshSession();
        }
        await PulseSync.syncNow({ manual: false });
      });

      global.addEventListener('offline', () => {
        syncState.backendReachable = false;
        refreshStatusUI('offline');
      });

      global.addEventListener('visibilitychange', async () => {
        if (document.visibilityState === 'visible' && getVerifiedUserId()) {
          const counts = await PulseOfflineDB.getQueueCounts(getVerifiedUserId());
          if (counts.total > 0) {
            await PulseSync.syncNow({ manual: false });
          }
        }
      });

      global.addEventListener('DOMContentLoaded', () => {
        renderSyncPill();
      });
    }
  };

  PulseSync.init();

  global.PulseOfflineDB = PulseOfflineDB;
  global.PulseSync = PulseSync;
})(window);
