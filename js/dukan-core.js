(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    const KEYS = {
        FIRMS: 'if_firms',
        PARTIES: 'if_parties',
        KARIGERS: 'if_karigers',
        DESIGNS: 'if_designs',
        ORDERS: 'if_orders',
        CHALLANS: 'if_challans',
        HIST: 'if_saree_history',
        SETTINGS: 'if_dukan_settings'
    };

    const getSync = (key) => {
        const val = window.__IFDB_CACHE && (key in window.__IFDB_CACHE)
            ? window.__IFDB_CACHE[key]
            : (typeof window.getStore === 'function' ? window.getStore(key) : null);
        return Array.isArray(val) ? val.filter(Boolean) : [];
    };

    const getObjSync = (key) => {
        const val = window.__IFDB_CACHE && (key in window.__IFDB_CACHE)
            ? window.__IFDB_CACHE[key]
            : (typeof window.getStore === 'function' ? window.getStore(key) : null);
        return (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
    };

    const setAsync = async (key, val) => {
        try {
            await IFDB.set(key, val);
        } catch (err) {
            console.error(`[dukan-core:setAsync:${key}]`, err);
            throw err;
        }
    };

    const preloadDukan = async () => {
        try {
            await Promise.all(Object.values(KEYS).map((k) => IFDB.get(k)));
            if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
        } catch (err) {
            console.error('[dukan-core:preloadDukan]', err);
            IF.toast && IF.toast(`⚠️ Data load error: ${err?.message || 'Unknown'}`);
        }
    };

    const norm = (s, fb = '') => String(s ?? fb).trim().toUpperCase() || fb;

    const toIso = (val) => {
        const s = String(val || '').trim();
        if (!s) return '';
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
        const m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
        return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
    };

    const isFinishedHistoryRow = (h) => {
        if (!h) return false;
        if (h.stageBucket) return String(h.stageBucket).trim().toLowerCase() === 'finished';
        const t = String(h.type || '').trim().toLowerCase();
        return t === 'finished' || t === 'finish' || t === 'calender';
    };

    /* ========================================================================
       1. TALLY FINISHED STOCK MATH (ALLOWS NEGATIVE STOCK WITHOUT CLAMPING)
    ======================================================================== */
    function getFinishedStockRows(historyOverride = null) {
        const history = Array.isArray(historyOverride) ? historyOverride.filter(Boolean) : getSync(KEYS.HIST);
        const map = new Map();

        history.forEach((h) => {
            if (!isFinishedHistoryRow(h)) return;
            const sName = norm(h.sareeName || h.name || h.saree, 'GENERAL SAREE');
            const kName = norm(h.karigerName || h.kariger || h.partyName, 'KARKHANA');
            const kid = String(h.karkhanaId || 'k_main').trim() || 'k_main';
            const key = `${sName}___${kName}___${kid}`;

            if (!map.has(key)) {
                map.set(key, {
                    key,
                    sareeName: sName,
                    karigerName: kName,
                    karkhanaId: kid,
                    aai: 0,
                    gai: 0,
                    bachi: 0,
                    lastDate: h.date || ''
                });
            }
            const e = map.get(key);
            const isOut = (h.isOut === true) || (IF.num(h.gai) > 0);
            const rawVal = isOut
                ? (h.gai !== undefined && h.gai !== null ? h.gai : h.pcs)
                : (h.aai !== undefined && h.aai !== null ? h.aai : h.pcs);
            const qty = IF.num(rawVal);
            if (qty <= 0) return;

            if (isOut) e.gai += qty;
            else e.aai += qty;

            if (h.date && (!e.lastDate || h.date > e.lastDate)) e.lastDate = h.date;
        });

        const out = [];
        map.forEach((e) => {
            e.aai = Math.round(e.aai);
            e.gai = Math.round(e.gai);
            e.bachi = Math.round(e.aai - e.gai); // Tally style: negative allowed!
            out.push(e);
        });
        return out;
    }

    function getFinishedDesignSummaries() {
        const rows = getFinishedStockRows();
        const map = new Map();
        rows.forEach((r) => {
            if (!map.has(r.sareeName)) {
                map.set(r.sareeName, {
                    sareeName: r.sareeName,
                    aai: 0,
                    gai: 0,
                    bachi: 0,
                    karigers: [],
                    lastDate: r.lastDate || ''
                });
            }
            const g = map.get(r.sareeName);
            g.aai += r.aai;
            g.gai += r.gai;
            g.bachi += r.bachi;
            g.karigers.push(r);
            if (r.lastDate && (!g.lastDate || r.lastDate > g.lastDate)) g.lastDate = r.lastDate;
        });
        return Array.from(map.values()).sort((a, b) => a.sareeName.localeCompare(b.sareeName));
    }

    function getDesignFinishedStock(designOrObj) {
        const rows = getFinishedStockRows();
        const designs = getSync(KEYS.DESIGNS);
        const dObj = typeof designOrObj === 'string'
            ? designs.find((x) => norm(x.design) === norm(designOrObj))
            : designOrObj;

        const targetDes = norm(typeof designOrObj === 'string' ? designOrObj : (dObj?.design || ''));
        if (!targetDes) return 0;

        const targetSaree = norm(dObj?.sareeName || targetDes);
        const targetKar = norm(dObj?.kariger || '');

        let matched = [];
        if (dObj && dObj.sareeName && targetKar) {
            // Include kariger match + unlinked 'DUKAN' / 'OPENING' adjustments for same saree
            matched = rows.filter((r) =>
                (r.sareeName === targetSaree || r.sareeName === targetDes) &&
                (r.karigerName === targetKar || r.karigerName === 'DUKAN' || r.karigerName === 'OPENING')
            );
        }
        if (!matched.length) {
            matched = rows.filter((r) => r.sareeName === targetSaree || r.sareeName === targetDes);
        }
        return matched.reduce((sum, r) => sum + Math.round(IF.num(r.bachi)), 0);
    }

    function getSellableDesignOptions() {
        const designs = getSync(KEYS.DESIGNS).filter((d) => d && norm(d.design));
        const summaries = getFinishedDesignSummaries();
        const list = designs.map((d) => ({
            design: norm(d.design),
            kariger: norm(d.kariger || ''),
            sareeName: norm(d.sareeName || d.design),
            specs: d.specs || '',
            code: d.code || '',
            finishedQty: getDesignFinishedStock(d)
        }));

        const linkedSarees = new Set(list.map((x) => x.sareeName));
        summaries.forEach((s) => {
            if (!linkedSarees.has(s.sareeName) && !list.some((x) => x.design === s.sareeName)) {
                const topKar = s.karigers.find((k) => k.karigerName !== 'DUKAN' && k.karigerName !== 'OPENING')?.karigerName
                    || s.karigers[0]?.karigerName
                    || '';
                list.push({
                    design: s.sareeName,
                    kariger: topKar,
                    sareeName: s.sareeName,
                    specs: '',
                    code: '',
                    finishedQty: s.bachi
                });
            }
        });
        return list;
    }

    /* ========================================================================
       2. CHALLAN STOCK DEDUCTION & RESTORE (NEVER BLOCKS, FULL QTY DEDUCTED)
    ======================================================================== */
    function buildRestoreHistory(historyArr, refId) {
        const arr = Array.isArray(historyArr) ? historyArr : [];
        if (!refId) return arr.slice();
        const target = String(refId).trim();
        return arr.filter((x) => !x || String(x.refId || '') !== target);
    }

    async function restoreFinishedByRef(refId) {
        if (!refId) return;
        try {
            const prev = getSync(KEYS.HIST);
            const next = buildRestoreHistory(prev, refId);
            if (next.length !== prev.length) {
                await setAsync(KEYS.HIST, next);
                if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
            }
        } catch (err) {
            console.error('[dukan-core:restoreFinishedByRef]', err);
            throw err;
        }
    }

    function applyFinishedDeductionToHistory(historyArr, designName, qty, meta = {}) {
        const baseHist = Array.isArray(historyArr) ? historyArr : [];
        let rem = Math.round(IF.num(qty));
        const targetDes = norm(designName);
        if (!targetDes || rem <= 0) return baseHist;

        const designs = getSync(KEYS.DESIGNS);
        const dObj = designs.find((x) => norm(x.design) === targetDes);
        const targetSaree = norm(dObj?.sareeName || targetDes);

        // Compute stock from live baseHist (critical during Edit & Multi-item Challan!)
        const finRows = getFinishedStockRows(baseHist);

        let candidates = [];
        if (dObj && dObj.sareeName && dObj.kariger) {
            const kNorm = norm(dObj.kariger);
            candidates = finRows.filter((r) =>
                r.bachi > 0 &&
                (r.sareeName === targetSaree || r.sareeName === targetDes) &&
                (r.karigerName === kNorm || r.karigerName === 'OPENING')
            );
        }
        if (!candidates.length) {
            candidates = finRows.filter((r) => r.bachi > 0 && (r.sareeName === targetSaree || r.sareeName === targetDes));
        }

        const nextHist = baseHist.slice();
        const now = Date.now();
        const uid = Math.random().toString(36).slice(2, 6);
        let idx = 0;

        candidates.forEach((r) => {
            if (rem <= 0) return;
            const take = Math.min(rem, Math.round(IF.num(r.bachi)));
            if (take <= 0) return;
            rem -= take;
            nextHist.push({
                id: `saree_out_${now}_${idx++}_${uid}_ch`,
                date: meta.date || IF.today(),
                sareeName: r.sareeName,
                karigerName: r.karigerName,
                kariger: r.karigerName,
                partyName: meta.partyName || 'DUKAN PARTY',
                karkhanaId: r.karkhanaId || 'k_main',
                type: 'finished',
                typeLabel: `🚚 Challan #${meta.chNo || '-'}${meta.marka ? ` (${meta.marka})` : ''}`,
                aai: 0,
                gai: take,
                isOut: true,
                stageBucket: 'finished',
                refId: meta.refId || `ch_${now}`,
                timestamp: now + idx
            });
        });

        // Tally Negative Stock: deduct any remaining qty directly into negative!
        if (rem > 0) {
            nextHist.push({
                id: `saree_out_${now}_${idx}_${uid}_ch`,
                date: meta.date || IF.today(),
                sareeName: targetSaree,
                karigerName: norm(dObj?.kariger || 'DUKAN'),
                kariger: norm(dObj?.kariger || 'DUKAN'),
                partyName: meta.partyName || 'DUKAN PARTY',
                karkhanaId: 'k_main',
                type: 'finished',
                typeLabel: `🚚 Challan #${meta.chNo || '-'}${meta.marka ? ` (${meta.marka})` : ''} [Neg]`,
                aai: 0,
                gai: rem,
                isOut: true,
                stageBucket: 'finished',
                refId: meta.refId || `ch_${now}`,
                timestamp: now + idx + 1
            });
        }

        return nextHist;
    }

    /* ========================================================================
       3. ORDER PROGRESS & STATUS SYNC
    ======================================================================== */
    function getOrderProgress(ord) {
        if (!ord || typeof ord !== 'object') {
            return { items: [], allDone: false, challans: [], searchText: '' };
        }
        const challans = getSync(KEYS.CHALLANS).filter((c) => c.orderId === ord.id);
        const sentMap = {};
        challans.forEach((c) => {
            (c.items || []).forEach((it) => {
                if (!it) return;
                const k = norm(it.name);
                if (k) sentMap[k] = (sentMap[k] || 0) + IF.num(it.qty);
            });
        });

        const ordItems = Array.isArray(ord.items) ? ord.items.filter(Boolean) : [];
        const lastIdxMap = {};
        ordItems.forEach((it, idx) => { lastIdxMap[norm(it.name)] = idx; });

        const remSentMap = { ...sentMap };
        const items = ordItems.map((it, idx) => {
            const k = norm(it.name);
            const ordered = IF.num(it.qty);
            let sent = 0;
            if (ord.status === 'Complete' && !challans.length) {
                sent = ordered;
            } else {
                const availSent = remSentMap[k] || 0;
                sent = (lastIdxMap[k] === idx) ? availSent : Math.min(ordered, availSent);
                remSentMap[k] = Math.max(0, availSent - sent);
            }
            const baki = Math.max(0, ordered - sent);
            return { ...it, ordered, sent, baki };
        });

        const allDone = items.length > 0 && items.every((x) => x.baki <= 0);
        const searchParts = [
            ord.no, ord.date, IF.fmtDate(ord.date), ord.marka, ord.partyName, ord.agent, ord.transport,
            ...items.map((x) => x.name),
            ...challans.flatMap((c) => [
                c.no, c.date, IF.fmtDate(c.date), c.marka,
                ...(c.items || []).map((ci) => `${ci?.name || ''} ${ci?.qty || 0}`)
            ])
        ];
        return { items, allDone, challans, searchText: searchParts.filter(Boolean).join(' ').toLowerCase() };
    }

    async function syncOrderStatus(orderId) {
        if (!orderId) return;
        try {
            const ords = getSync(KEYS.ORDERS).slice();
            const idx = ords.findIndex((o) => o.id === orderId);
            if (idx < 0) return;
            const prog = getOrderProgress(ords[idx]);
            const nextStatus = prog.allDone ? 'Complete' : 'Pending';
            if (ords[idx].status !== nextStatus) {
                ords[idx] = { ...ords[idx], status: nextStatus };
                await setAsync(KEYS.ORDERS, ords);
            }
        } catch (err) {
            console.error('[dukan-core:syncOrderStatus]', err);
            throw err;
        }
    }

    /* ========================================================================
       4. CODE-39 BARCODE SVG GENERATOR (TSC 2-UP STICKER)
    ======================================================================== */
    const C39 = {
        '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn',
        '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
        'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn', 'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn',
        'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn', 'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
        'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn', 'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn',
        'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw', 'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
        '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn'
    };

    function barcodeSVG(txt, h = 34) {
        const height = Math.max(10, IF.num(h) || 34);
        const safeTxt = String(txt || 'SAREE').toUpperCase().replace(/[^0-9A-Z\-. ]/g, '') || 'SAREE';
        const clean = `*${safeTxt}*`;
        let x = 2;
        const bars = [];
        for (let i = 0; i < clean.length; i++) {
            const p = C39[clean[i]] || C39['-'];
            for (let j = 0; j < 9; j++) {
                const w = p[j] === 'w' ? 2.8 : 1.1;
                if (j % 2 === 0) bars.push(`<rect x="${x}" y="1" width="${w}" height="${height}" fill="#000"/>`);
                x += w;
            }
            x += 1.4;
        }
        return `<svg viewBox="0 0 ${Math.ceil(x + 2)} ${height + 2}" width="100%" height="${height}" preserveAspectRatio="none">${bars.join('')}</svg>`;
    }

    IF._DK = {
        KEYS,
        getSync,
        getObjSync,
        setAsync,
        preloadDukan,
        norm,
        toIso,
        getFinishedStockRows,
        getFinishedDesignSummaries,
        getDesignFinishedStock,
        getSellableDesignOptions,
        buildRestoreHistory,
        restoreFinishedByRef,
        applyFinishedDeductionToHistory,
        getOrderProgress,
        syncOrderStatus,
        barcodeSVG
    };
})();