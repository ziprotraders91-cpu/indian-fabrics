(() => {
    'use strict';

    const DB_NAME = 'indian_fabrics';
    const STORE_NAME = 'kv';

    const IFDB = window.IFDB = {
        _db: null,
        _initPromise: null,

        init: async () => {
            if (IFDB._db) return IFDB._db;
            if (IFDB._initPromise) return IFDB._initPromise;

            IFDB._initPromise = (async () => {
                try {
                    const db = await new Promise((resolve, reject) => {
                        if (!window.indexedDB) {
                            return reject(new Error('Browser IndexedDB support nahi karta'));
                        }
                        const req = indexedDB.open(DB_NAME, 1);
                        req.onupgradeneeded = (e) => {
                            const d = e.target.result;
                            if (!d.objectStoreNames.contains(STORE_NAME)) {
                                d.createObjectStore(STORE_NAME);
                            }
                        };
                        req.onblocked = () => {
                            window.IF?.toast?.('⚠️ Database doosre tab me open hai, kripya use band karein');
                        };
                        req.onsuccess = (e) => resolve(e.target.result);
                        req.onerror = (e) => reject(e.target.error || new Error('DB open fail'));
                    });

                    db.onversionchange = () => {
                        try { db.close(); } catch (_) {}
                        IFDB._db = null;
                    };
                    db.onclose = () => {
                        IFDB._db = null;
                    };

                    IFDB._db = db;
                    window.__IFDB_CACHE = window.__IFDB_CACHE || {};

                    try {
                        await new Promise((resolve) => {
                            const tx = db.transaction(STORE_NAME, 'readonly');
                            const store = tx.objectStore(STORE_NAME);
                            const keysReq = store.getAllKeys();
                            const valsReq = typeof store.getAll === 'function' ? store.getAll() : null;

                            tx.oncomplete = async () => {
                                const keys = Array.isArray(keysReq.result) ? keysReq.result : [];
                                if (valsReq && Array.isArray(valsReq.result) && valsReq.result.length === keys.length) {
                                    for (let i = 0; i < keys.length; i++) {
                                        window.__IFDB_CACHE[keys[i]] = valsReq.result[i] !== undefined ? valsReq.result[i] : null;
                                    }
                                } else {
                                    for (const k of keys) {
                                        try {
                                            window.__IFDB_CACHE[k] = await IFDB._readRaw(k);
                                        } catch (err) {
                                            console.error(`[IFDB:init:read:${k}]`, err);
                                        }
                                    }
                                }
                                resolve();
                            };
                            tx.onerror = () => resolve();
                            tx.onabort = () => resolve();
                        });
                    } catch (err) {
                        console.error('[IFDB:init:preload]', err);
                    }

                    return db;
                } finally {
                    IFDB._initPromise = null;
                }
            })();

            return IFDB._initPromise;
        },

        _ensureDb: async () => {
            if (!IFDB._db) await IFDB.init();
            return IFDB._db;
        },

        _readRaw: async (key) => {
            const db = await IFDB._ensureDb();
            return new Promise((resolve, reject) => {
                if (!db) return resolve(null);
                const tx = db.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const req = store.get(key);
                req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
                req.onerror = () => reject(req.error || new Error(`Read fail: ${key}`));
            });
        },

        get: async (key) => {
            window.__IFDB_CACHE = window.__IFDB_CACHE || {};
            try {
                const val = await IFDB._readRaw(key);
                window.__IFDB_CACHE[key] = val;
                return val;
            } catch (err) {
                console.error(`[IFDB:get:${key}]`, err);
                // Reconnect once if connection was closed
                if (err?.name === 'InvalidStateError') {
                    IFDB._db = null;
                    try {
                        const val = await IFDB._readRaw(key);
                        window.__IFDB_CACHE[key] = val;
                        return val;
                    } catch (retryErr) {
                        console.error(`[IFDB:get:retry:${key}]`, retryErr);
                    }
                }
                return key in window.__IFDB_CACHE ? window.__IFDB_CACHE[key] : null;
            }
        },

        set: async (key, value) => {
            window.__IFDB_CACHE = window.__IFDB_CACHE || {};
            const writeOnce = async () => {
                const db = await IFDB._ensureDb();
                return new Promise((resolve, reject) => {
                    if (!db) return reject(new Error('DB not initialized'));
                    const tx = db.transaction(STORE_NAME, 'readwrite');
                    const store = tx.objectStore(STORE_NAME);
                    store.put(value, key);

                    tx.oncomplete = () => {
                        window.__IFDB_CACHE[key] = value;
                        resolve(true);
                    };
                    tx.onerror = () => reject(tx.error || new Error(`Save fail: ${key}`));
                    tx.onabort = () => reject(tx.error || new Error(`Save aborted: ${key}`));
                });
            };

            try {
                return await writeOnce();
            } catch (err) {
                if (err?.name === 'InvalidStateError') {
                    IFDB._db = null;
                    return await writeOnce();
                }
                console.error(`[IFDB:set:${key}]`, err);
                throw err;
            }
        },

        exportAll: async () => {
            try {
                const db = await IFDB._ensureDb();
                const data = {};
                const keys = await new Promise((resolve, reject) => {
                    if (!db) return resolve([]);
                    const tx = db.transaction(STORE_NAME, 'readonly');
                    const store = tx.objectStore(STORE_NAME);
                    const req = store.getAllKeys();
                    req.onsuccess = () => resolve(req.result || []);
                    req.onerror = () => reject(req.error || new Error('Keys read fail'));
                });

                for (const k of keys) {
                    data[k] = await IFDB.get(k);
                }

                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `indian_fabrics_backup_${new Date().toISOString().slice(0, 10)}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
                window.IF?.toast?.('✅ Backup export ho gaya');
            } catch (err) {
                console.error('[IFDB:exportAll]', err);
                window.IF?.toast?.(`❌ Export fail: ${err?.message || 'Unknown error'}`);
            }
        },

        importAll: async (event) => {
            const input = event?.target;
            const file = input?.files?.[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onerror = () => {
                if (input) input.value = '';
                window.IF?.toast?.('❌ File read nahi ho payi');
            };
            reader.onload = async (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    if (!data || typeof data !== 'object' || Array.isArray(data)) {
                        throw new Error('Invalid backup format (JSON object nahi hai)');
                    }
                    const entries = Object.entries(data).filter(([k]) => typeof k === 'string' && k.trim());
                    if (!entries.length) {
                        throw new Error('Backup file khali hai');
                    }

                    const db = await IFDB._ensureDb();
                    await new Promise((resolve, reject) => {
                        const tx = db.transaction(STORE_NAME, 'readwrite');
                        const store = tx.objectStore(STORE_NAME);
                        store.clear();
                        for (const [k, v] of entries) {
                            store.put(v, k);
                        }
                        tx.oncomplete = () => resolve(true);
                        tx.onerror = () => reject(tx.error || new Error('Import transaction fail'));
                        tx.onabort = () => reject(tx.error || new Error('Import aborted'));
                    });

                    window.__IFDB_CACHE = {};
                    for (const [k, v] of entries) {
                        window.__IFDB_CACHE[k] = v;
                    }

                    window.IF?.toast?.('✅ Session import ho gaya! Reload ho raha hai...');
                    setTimeout(() => location.reload(), 1200);
                } catch (err) {
                    console.error('[IFDB:importAll]', err);
                    window.IF?.toast?.(`❌ Import fail: ${err?.message || 'Invalid JSON'}`);
                } finally {
                    if (input) input.value = '';
                }
            };
            reader.readAsText(file);
        }
    };

    window.getStore = (key) => {
        return window.__IFDB_CACHE ? (window.__IFDB_CACHE[key] ?? null) : null;
    };

    window.setStore = (key, value) => {
        IFDB.set(key, value).catch((err) => {
            console.error('[setStore]', err);
            window.IF?.toast?.(`❌ Save fail: ${err?.message || key}`);
        });
    };
})();