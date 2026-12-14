(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    const GROUPS_KEY = 'if_jobwork_groups';
    const WORKERS_KEY = 'if_jobwork_workers';
    const KARIGERS_KEY = 'if_karigers';
    const FIRMS_KEY = 'if_firms';
    const HIST_KEY = 'if_saree_history';
    const DUKAN_HIST_KEY = 'if_dukan_transfer_history';
    const BILLS_KEY = 'if_jw_bills_list';
    const PAYS_KEY = 'if_jw_payments_list';
    const SEQ_KEY = 'if_jw_challan_seq';

    const DEFAULT_GROUPS = [
        { key: 'cutting', label: 'Cutting', outstation: false },
        { key: 'embroidery', label: 'Embroidery', outstation: false },
        { key: 'calender', label: 'Calender', outstation: false }
    ];

    let cachedState = null;

    const safeArr = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
    const safeInt = (v, fb = 0) => {
        const n = parseInt(String(v ?? '').replace(/,/g, '').trim(), 10);
        return Number.isFinite(n) ? n : fb;
    };
    const safeNum = (v, fb = 0) => {
        const n = parseFloat(String(v ?? '').replace(/,/g, '').trim());
        return Number.isFinite(n) ? n : fb;
    };
    const normText = (s, fb = '') => String(s ?? fb).trim().toUpperCase() || fb;

    const toIso = (val) => {
        const s = String(val || '').trim();
        if (!s) return '';
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
        const m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
        return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
    };

    const getStoreSync = (key) => {
        if (window.__IFDB_CACHE && key in window.__IFDB_CACHE) {
            return window.__IFDB_CACHE[key];
        }
        return typeof window.getStore === 'function' ? window.getStore(key) : null;
    };

    /* ========================================================================
       1. GROUPS, FIRMS, TRAIL & CHALLAN SEQUENCE HELPERS
    ======================================================================== */
    function getWorkGroupsSync() {
        const stored = safeArr(getStoreSync(GROUPS_KEY));
        const workers = safeArr(getStoreSync(WORKERS_KEY));
        const map = new Map();

        if (stored.length) {
            stored.forEach((g) => {
                const k = String(g.key || '').trim().toLowerCase();
                if (k) map.set(k, { key: k, label: String(g.label || k).trim(), outstation: Boolean(g.outstation) });
            });
        } else {
            DEFAULT_GROUPS.forEach((g) => map.set(g.key, { ...g }));
        }

        workers.forEach((w) => {
            const k = String(w.type || '').trim().toLowerCase();
            if (k && !map.has(k)) {
                map.set(k, { key: k, label: k.charAt(0).toUpperCase() + k.slice(1), outstation: false });
            }
        });

        return Array.from(map.values());
    }

    function getGroupObj(key) {
        const k = String(key || '').trim().toLowerCase();
        return getWorkGroupsSync().find((g) => g.key === k)
            || { key: k, label: k ? k.charAt(0).toUpperCase() + k.slice(1) : 'JobWork', outstation: false };
    }

    function grpLabel(key) {
        return getGroupObj(key).label;
    }

    function getFirmsListSync() {
        return safeArr(getStoreSync(FIRMS_KEY)).filter((f) => f && f.name);
    }

    function getFirmProfile(firmId = '', firmName = '') {
        const firms = getFirmsListSync();
        let raw = null;
        if (firmId) raw = firms.find((f) => String(f.id) === String(firmId));
        if (!raw && firmName) raw = firms.find((f) => normText(f.name) === normText(firmName));
        if (!raw) raw = firms.find((f) => f.isDefault) || firms[0];

        if (raw && typeof raw === 'object') {
            const mobVal = String(raw.mobile || raw.mob || '').trim();
            const fullAddr = [raw.address, raw.city].filter(Boolean).join(', ');
            return {
                id: String(raw.id || ''),
                name: String(raw.name || 'INDIAN FABRICS').trim(),
                address: fullAddr,
                mobile: mobVal,
                gst: String(raw.gst || '').trim()
            };
        }
        return { id: '', name: 'INDIAN FABRICS', address: '', mobile: '', gst: '' };
    }

    function getNextChallanNo() {
        const storedSeq = safeInt(getStoreSync(SEQ_KEY), 0);
        let maxSeq = storedSeq;
        safeArr(getStoreSync(WORKERS_KEY)).forEach((w) => {
            safeArr(getStoreSync(`jobwork_sheets_${w.id}`)).forEach((sh) => {
                safeArr(sh?.rows).forEach((r) => {
                    const m = String(r?.jwNo || '').match(/(\d+)$/);
                    if (m) {
                        const n = parseInt(m[1], 10);
                        if (n > maxSeq) maxSeq = n;
                    }
                });
            });
        });
        return `JW-${String(maxSeq + 1).padStart(3, '0')}`;
    }

    async function bumpChallanSeq(jwNoStr) {
        try {
            const m = String(jwNoStr || '').match(/(\d+)$/);
            if (!m) return;
            const n = parseInt(m[1], 10);
            const cur = safeInt(await IFDB.get(SEQ_KEY), 0);
            if (n > cur) await IFDB.set(SEQ_KEY, n);
        } catch (err) {
            console.error('[jw-engine:bumpChallanSeq]', err);
        }
    }

    function inferBucket(t) {
        const c = String(t || 'fresh').trim().toLowerCase();
        if (c === 'finished' || c === 'finish') return 'finished';
        if (c === 'lott' || c === 'lot' || c === 'damage') return 'lott';
        return 'unfinished';
    }

    function inferStages(row) {
        if (Array.isArray(row?.doneStages)) {
            return row.doneStages.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
        }
        const t = String(row?.type || 'fresh').trim().toLowerCase();
        if (t === 'cutting' || t === 'cut') return ['cutting'];
        if (t === 'embroidery' || t === 'emb') return ['embroidery'];
        if (t === 'finished' || t === 'finish' || t === 'calender') return ['calender'];
        return [];
    }

    function legacyTypeFromTrail(doneStages, bucket) {
        if (bucket === 'finished') return 'finished';
        if (bucket === 'lott') return 'lott';
        const arr = Array.isArray(doneStages) ? doneStages : [];
        if (arr.includes('embroidery')) return 'embroidery';
        if (arr.includes('cutting')) return 'cutting';
        return 'fresh';
    }

    function formatTrail(doneStages, bucket = 'unfinished') {
        const arr = Array.isArray(doneStages) ? doneStages : [];
        if (bucket === 'finished') return arr.length ? `Finished (${arr.map(grpLabel).join(' → ')})` : 'Finished (Ready)';
        if (bucket === 'lott') return arr.length ? `Lott (${arr.map(grpLabel).join(' → ')})` : 'Lott (Damage)';
        if (!arr.length) return 'Fresh (Kora)';
        return arr.map(grpLabel).join(' → ');
    }

    /* ========================================================================
       2. UNIFIED RECONCILIATION ENGINE (TALLY NEGATIVE STOCK ALLOWED)
    ======================================================================== */
    function computeStateSync() {
        const groups = getWorkGroupsSync();
        const workersRaw = safeArr(getStoreSync(WORKERS_KEY));
        const karigerMeta = new Map();
        safeArr(getStoreSync(KARIGERS_KEY)).forEach((k) => {
            if (k && k.name) {
                karigerMeta.set(normText(k.name), {
                    saree: normText(k.saree, 'GENERAL SAREE'),
                    karkhanaId: 'k_main'
                });
            }
        });

        const sareeHist = safeArr(getStoreSync(HIST_KEY));
        const godamMap = new Map();
        const untrailedOuts = [];

        const chronoHist = sareeHist.slice().sort((a, b) => {
            const ta = safeNum(a.timestamp, 0);
            const tb = safeNum(b.timestamp, 0);
            if (ta !== tb) return ta - tb;
            return String(a.date || '').localeCompare(String(b.date || ''));
        });

        const ensureGodamBatch = (bKey, sName, kName, kid, bucket, doneStages, lastDate = '') => {
            let b = godamMap.get(bKey);
            if (!b) {
                b = {
                    key: bKey,
                    summaryKey: `${sName}|||${kName}|||${kid}|||${bucket}`,
                    saree: sName,
                    maker: kName,
                    karkhanaId: kid,
                    bucket,
                    doneStages: [...doneStages],
                    trailKey: doneStages.join('|'),
                    pcs: 0,
                    lastDate
                };
                godamMap.set(bKey, b);
            }
            return b;
        };

        chronoHist.forEach((h) => {
            if (!h) return;
            const kid = String(h.karkhanaId || 'k_main').trim() || 'k_main';
            const sName = normText(h.sareeName || h.name || h.saree, 'GENERAL SAREE');
            const kName = normText(h.karigerName || h.kariger || h.partyName, 'KARKHANA');
            const bucket = h.stageBucket && h.stageBucket !== 'fresh'
                ? h.stageBucket
                : inferBucket(h.type);
            const hasExplicitTrail = Array.isArray(h.doneStages);
            const doneStages = inferStages(h);
            const trailKey = doneStages.join('|');
            const isOut = (h.isOut === true) || (safeNum(h.gai) > 0);
            const qty = isOut
                ? safeInt(h.gai != null ? h.gai : h.pcs)
                : safeInt(h.aai != null ? h.aai : h.pcs);
            if (qty <= 0) return;

            const bKey = `${sName}|||${kName}|||${kid}|||${bucket}|||${trailKey}`;
            if (!isOut) {
                const b = ensureGodamBatch(bKey, sName, kName, kid, bucket, doneStages, h.date || '');
                b.pcs += qty;
                if (h.date && (!b.lastDate || h.date > b.lastDate)) b.lastDate = h.date;
            } else {
                const exact = godamMap.get(bKey);
                if (exact && (exact.pcs >= qty || hasExplicitTrail)) {
                    exact.pcs -= qty;
                    if (h.date && (!exact.lastDate || h.date > exact.lastDate)) exact.lastDate = h.date;
                } else if (hasExplicitTrail) {
                    const nb = ensureGodamBatch(bKey, sName, kName, kid, bucket, doneStages, h.date || '');
                    nb.pcs -= qty;
                } else {
                    untrailedOuts.push({ sName, kName, kid, bucket, doneStages, qty, date: h.date || '' });
                }
            }
        });

        untrailedOuts.forEach((out) => {
            let rem = out.qty;
            for (const b of godamMap.values()) {
                if (rem <= 0) break;
                if (b.saree === out.sName && b.maker === out.kName && b.karkhanaId === out.kid && b.bucket === out.bucket && b.pcs > 0) {
                    const take = Math.min(b.pcs, rem);
                    b.pcs -= take;
                    rem -= take;
                }
            }
            if (rem > 0) {
                for (const b of godamMap.values()) {
                    if (rem <= 0) break;
                    if (b.saree === out.sName && b.bucket === out.bucket && b.pcs > 0) {
                        const take = Math.min(b.pcs, rem);
                        b.pcs -= take;
                        rem -= take;
                    }
                }
            }
            if (rem > 0) {
                const tKey = out.doneStages.join('|');
                const bKey = `${out.sName}|||${out.kName}|||${out.kid}|||${out.bucket}|||${tKey}`;
                const nb = ensureGodamBatch(bKey, out.sName, out.kName, out.kid, out.bucket, out.doneStages, out.date);
                nb.pcs -= rem;
            }
        });

        const godamBatches = Array.from(godamMap.values()).filter((b) => b.pcs !== 0);
        const godamSummaryMap = new Map();
        godamBatches.forEach((b) => {
            let sg = godamSummaryMap.get(b.summaryKey);
            if (!sg) {
                sg = {
                    summaryKey: b.summaryKey,
                    saree: b.saree,
                    maker: b.maker,
                    karkhanaId: b.karkhanaId,
                    bucket: b.bucket,
                    pcs: 0,
                    batches: []
                };
                godamSummaryMap.set(b.summaryKey, sg);
            }
            sg.pcs += b.pcs;
            sg.batches.push(b);
        });
        const godamSummaries = Array.from(godamSummaryMap.values()).filter((sg) => sg.pcs !== 0);

        const workers = [];
        const pendingBatches = [];

        workersRaw.forEach((w) => {
            if (!w || !w.id || !w.name) return;
            const wGroup = String(w.type || 'cutting').trim().toLowerCase();
            const sheets = safeArr(getStoreSync(`jobwork_sheets_${w.id}`));

            let diya = 0, aai = 0;
            const openingPend = sheets.length ? safeInt(sheets[0].closingPendingSaree, 0) : 0;
            const pMap = new Map();

            const addPending = (saree, maker, kid, stages, qty) => {
                if (qty === 0) return;
                const sN = normText(saree, 'GENERAL SAREE');
                const mN = normText(maker, 'KARKHANA');
                const kId = String(kid || 'k_main').trim() || 'k_main';
                const st = Array.isArray(stages) ? stages : [];
                const tKey = st.join('|');
                const pKey = `${w.id}|||${sN}|||${mN}|||${kId}|||${tKey}`;
                let ex = pMap.get(pKey);
                if (!ex) {
                    ex = {
                        key: pKey,
                        workerId: String(w.id),
                        workerName: w.name,
                        workerGroup: wGroup,
                        saree: sN,
                        maker: mN,
                        karkhanaId: kId,
                        doneStages: [...st],
                        trailKey: tKey,
                        pcs: 0
                    };
                    pMap.set(pKey, ex);
                }
                ex.pcs += qty;
            };

            const deductPending = (saree, maker, kid, prevStages, qty) => {
                let rem = qty;
                if (rem <= 0) return;
                const sN = saree ? normText(saree) : null;
                const mN = maker ? normText(maker) : null;
                const kId = kid ? (String(kid).trim() || 'k_main') : null;

                if (Array.isArray(prevStages) && sN && mN && kId) {
                    const ex = pMap.get(`${w.id}|||${sN}|||${mN}|||${kId}|||${prevStages.join('|')}`);
                    if (ex && ex.pcs > 0) {
                        const t = Math.min(ex.pcs, rem);
                        ex.pcs -= t;
                        rem -= t;
                    }
                }
                if (rem > 0 && mN) {
                    for (const ex of pMap.values()) {
                        if (rem <= 0) break;
                        if (ex.pcs > 0 && ex.maker === mN && (!sN || ex.saree === sN)) {
                            const t = Math.min(ex.pcs, rem);
                            ex.pcs -= t;
                            rem -= t;
                        }
                    }
                }
                if (rem > 0) {
                    for (const ex of pMap.values()) {
                        if (rem <= 0) break;
                        if (ex.pcs > 0) {
                            const t = Math.min(ex.pcs, rem);
                            ex.pcs -= t;
                            rem -= t;
                        }
                    }
                }
                if (rem > 0) {
                    addPending(sN || 'GENERAL SAREE', mN || 'KARKHANA', kId || 'k_main', Array.isArray(prevStages) ? prevStages : [], -rem);
                }
            };

            sheets.forEach((sh) => {
                safeArr(sh?.rows).forEach((r) => {
                    if (!r) return;
                    const gItems = safeArr(r.gayiItems);
                    if (gItems.length) {
                        gItems.forEach((it) => {
                            const q = safeInt(it.qty);
                            if (q <= 0) return;
                            const mName = normText(it.karigar || it.maker, 'KARKHANA');
                            const meta = karigerMeta.get(mName) || { saree: 'GENERAL SAREE', karkhanaId: 'k_main' };
                            const sName = normText(it.saree || meta.saree, 'GENERAL SAREE');
                            const kid = String(it.karkhanaId || meta.karkhanaId || 'k_main');
                            const stages = Array.isArray(it.doneStages) ? it.doneStages : [];
                            diya += q;
                            addPending(sName, mName, kid, stages, q);
                        });
                    } else if (safeInt(r.gayiQty) > 0) {
                        const q = safeInt(r.gayiQty);
                        diya += q;
                        addPending('GENERAL SAREE', 'KARKHANA', 'k_main', [], q);
                    }

                    const aItems = safeArr(r.aayiItems);
                    if (aItems.length) {
                        aItems.forEach((it) => {
                            const q = safeInt(it.qty);
                            if (q <= 0) return;
                            aai += q;
                            const mName = it.karigar || it.maker ? normText(it.karigar || it.maker) : null;
                            const sName = it.saree ? normText(it.saree) : null;
                            const kid = it.karkhanaId || null;
                            deductPending(sName, mName, kid, it.prevStages, q);
                        });
                        if (safeInt(r.damagePcs) > 0 && !aItems.some((it) => it.isDamage)) {
                            const dq = safeInt(r.damagePcs);
                            aai += dq;
                            deductPending(null, null, null, null, dq);
                        }
                    } else {
                        const aq = safeInt(r.aayiQty), dq = safeInt(r.damagePcs);
                        if (aq > 0) { aai += aq; deductPending(null, null, null, null, aq); }
                        if (dq > 0) { aai += dq; deductPending(null, null, null, null, dq); }
                    }
                });
            });

            if (openingPend > 0) {
                diya += openingPend;
                const curMapSum = Array.from(pMap.values()).reduce((s, x) => s + x.pcs, 0);
                const expectedNet = diya - aai;
                if (expectedNet > curMapSum) {
                    addPending('OPENING SAREE', 'PICHLA BAKI', 'k_main', [], expectedNet - curMapSum);
                }
            }

            const workerPendList = Array.from(pMap.values()).filter((p) => p.pcs !== 0);
            workerPendList.forEach((p) => pendingBatches.push(p));

            workers.push({
                id: String(w.id),
                name: w.name,
                group: wGroup,
                mobile: w.mobile || '',
                address: w.address || '',
                gst: w.gst || '',
                date: w.date || '',
                diya,
                aai,
                pending: workerPendList.reduce((s, p) => s + p.pcs, 0),
                pendingItems: workerPendList
            });
        });

        const rawPcs = godamBatches.filter((b) => b.bucket === 'unfinished').reduce((s, b) => s + b.pcs, 0);
        const pendPcs = pendingBatches.reduce((s, p) => s + p.pcs, 0);
        const finPcs = godamBatches.filter((b) => b.bucket === 'finished').reduce((s, b) => s + b.pcs, 0);
        const lottPcs = godamBatches.filter((b) => b.bucket === 'lott').reduce((s, b) => s + b.pcs, 0);

        cachedState = {
            groups,
            workers,
            godamBatches,
            godamSummaries,
            pendingBatches,
            totals: { raw: rawPcs, pending: pendPcs, finished: finPcs, lott: lottPcs, total: rawPcs + pendPcs + finPcs + lottPcs }
        };
        return cachedState;
    }

    IF.computeJobWorkState = async () => {
        try {
            const [groups, workers] = await Promise.all([
                IFDB.get(GROUPS_KEY),
                IFDB.get(WORKERS_KEY),
                IFDB.get(KARIGERS_KEY),
                IFDB.get(FIRMS_KEY),
                IFDB.get(HIST_KEY),
                IFDB.get(DUKAN_HIST_KEY),
                IFDB.get(BILLS_KEY),
                IFDB.get(PAYS_KEY),
                IFDB.get(SEQ_KEY)
            ]);
            if (!Array.isArray(groups) || !groups.length) {
                await IFDB.set(GROUPS_KEY, DEFAULT_GROUPS.map((x) => ({ ...x })));
            }
            for (const w of safeArr(workers)) {
                if (w && w.id) await IFDB.get(`jobwork_sheets_${w.id}`);
            }
        } catch (err) {
            console.error('[jw-engine:computeJobWorkState]', err);
            IF.toast && IF.toast(`⚠️ JobWork load error: ${err?.message || 'Error'}`);
        }
        return computeStateSync();
    };

    IF.getJobWorkState = () => cachedState || computeStateSync();
    IF.invalidateJobWorkCache = () => { cachedState = null; };

    /* ========================================================================
       3. PICKER HELPERS & HISTORY REBUILD
    ======================================================================== */
    function getBatchUsedQty(batchArr, batchKey) {
        return safeArr(batchArr).filter((x) => x.batchKey === batchKey).reduce((s, x) => s + safeInt(x.qty), 0);
    }

    function buildKarigerPickerList(batches, usedArr, query = '') {
        const q = String(query || '').trim().toLowerCase();
        const kMap = new Map();
        safeArr(batches).forEach((b) => {
            const avail = b.pcs - getBatchUsedQty(usedArr, b.key);
            if (avail <= 0) return;
            let ex = kMap.get(b.maker);
            if (!ex) {
                ex = { maker: b.maker, totalPcs: 0, stagesCount: 0, sarees: new Set() };
                kMap.set(b.maker, ex);
            }
            ex.totalPcs += avail;
            ex.stagesCount += 1;
            ex.sarees.add(b.saree);
        });
        return Array.from(kMap.values())
            .filter((k) => !q || `${k.maker} ${Array.from(k.sarees).join(' ')}`.toLowerCase().includes(q))
            .sort((a, b) => a.maker.localeCompare(b.maker));
    }

    function buildStagePickerList(batches, makerName, usedArr) {
        return safeArr(batches)
            .filter((b) => b.maker === makerName)
            .map((b) => ({ ...b, availPcs: b.pcs - getBatchUsedQty(usedArr, b.key) }))
            .filter((b) => b.availPcs > 0);
    }

    function rebuildWorkerRowSareeHistory(sH, worker, rowObj) {
        const refId = String(rowObj.id);
        const existingTs = sH.find((h) => h && String(h.refId) === refId)?.timestamp;
        const baseTs = Number.isFinite(Number(existingTs)) ? Number(existingTs) : Date.now();
        const filtered = sH.filter((h) => !h || String(h.refId) !== refId);
        const gLabel = grpLabel(worker.group);
        const targetLabel = `${worker.name} (${gLabel})`;
        const dDate = toIso(rowObj.date) || IF.today();

        safeArr(rowObj.gayiItems).forEach((it, idx) => {
            const stages = Array.isArray(it.doneStages) ? it.doneStages : [];
            filtered.push({
                id: `sh_jw_out_${refId}_${idx}`,
                refId,
                date: dDate,
                sareeName: it.saree || 'GENERAL SAREE',
                karigerName: it.karigar || 'KARKHANA',
                kariger: it.karigar || 'KARKHANA',
                partyName: targetLabel,
                targetWorker: targetLabel,
                karkhanaId: it.karkhanaId || 'k_main',
                type: legacyTypeFromTrail(stages, 'unfinished'),
                typeLabel: `📤 ${targetLabel} Out [${formatTrail(stages, 'unfinished')}]`,
                aai: 0,
                gai: safeInt(it.qty),
                isOut: true,
                doneStages: [...stages],
                stageBucket: 'unfinished',
                workerId: worker.id,
                note: rowObj.jwNo ? `${rowObj.jwNo} (${gLabel} Out)` : `${gLabel} Out`,
                timestamp: baseTs + idx * 0.001
            });
        });

        safeArr(rowObj.aayiItems).forEach((it, idx) => {
            const stages = Array.isArray(it.doneStages) ? it.doneStages : [worker.group];
            const bucket = it.destBucket || (it.isDamage ? 'lott' : 'unfinished');
            const icon = bucket === 'finished' ? '✨' : (bucket === 'lott' ? '⚠️' : '✅');
            filtered.push({
                id: `sh_jw_in_${refId}_${idx}`,
                refId,
                date: dDate,
                sareeName: it.saree || 'GENERAL SAREE',
                karigerName: it.karigar || 'KARKHANA',
                kariger: it.karigar || 'KARKHANA',
                partyName: targetLabel,
                targetWorker: targetLabel,
                karkhanaId: it.karkhanaId || 'k_main',
                type: legacyTypeFromTrail(stages, bucket),
                typeLabel: `${icon} ${targetLabel} In [${formatTrail(stages, bucket)}]`,
                aai: safeInt(it.qty),
                gai: 0,
                isOut: false,
                doneStages: [...stages],
                stageBucket: bucket,
                workerId: worker.id,
                note: `${gLabel} In`,
                timestamp: baseTs + idx * 0.001
            });
        });

        return filtered;
    }

    function buildOutstationPayloadFromRow(worker, row) {
        const items = safeArr(row.gayiItems);
        const karigerMap = new Map();
        items.forEach((it) => {
            const kName = normText(it.karigar || it.maker || it.saree, 'KARKHANA');
            karigerMap.set(kName, (karigerMap.get(kName) || 0) + safeInt(it.qty));
        });
        return {
            isOutstation: true,
            title: 'JOB WORK CHALLAN',
            groupLabel: grpLabel(worker.group),
            firm: getFirmProfile(row.firmId, row.firmName),
            worker: {
                name: worker.name,
                address: worker.address || '',
                mobile: worker.mobile || '',
                gst: worker.gst || ''
            },
            jwNo: row.jwNo || getNextChallanNo(),
            date: row.date,
            transport: row.transport || '-',
            lrNo: row.lrNo || '-',
            designNote: row.designNote || '-',
            sareeRows: Array.from(karigerMap.entries()).map(([kariger, pcs]) => ({ kariger, saree: kariger, pcs })),
            totalPcs: safeInt(row.gayiQty),
            items: items.map((x) => ({
                maker: x.karigar || '-',
                saree: x.saree || 'Saree',
                trail: formatTrail(x.doneStages || [], 'unfinished'),
                qty: safeInt(x.qty)
            }))
        };
    }

    /* ========================================================================
       4. ATOMIC SAVE / EDIT / DELETE MUTATIONS (TALLY NEGATIVE FRIENDLY + ROLLBACK)
    ======================================================================== */
    async function commitVchBatch({ workerId, dir, batch, meta }) {
        if (!Array.isArray(batch) || !batch.length) throw new Error('Batch khali hai! Kam se kam 1 item add karein.');

        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Worker nahi mila!');

        batch.forEach((it) => {
            if (safeInt(it.qty) <= 0) throw new Error('Batch me 0 qty invalid hai!');
        });

        const grpObj = getGroupObj(worker.group);
        const isOutstationOut = (dir === 'out' && grpObj.outstation);
        const dDate = toIso(meta?.date) || IF.today();
        const gLabel = grpObj.label;

        const sheetKey = `jobwork_sheets_${worker.id}`;
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(HIST_KEY))));
        const prevSheets = JSON.parse(JSON.stringify(safeArr(await IFDB.get(sheetKey))));
        let mutated = false;

        try {
            const txnId = IF.genId('jw');
            const sH = prevHist.slice();
            const sheets = prevSheets.slice();
            if (!sheets.length) {
                sheets.push({
                    id: `jw_sh_${Date.now()}`,
                    title: `Month 1 (${IF.today().slice(0, 7)})`,
                    closingPendingSaree: 0,
                    closingBakiAmt: 0,
                    rows: []
                });
            }
            const last = { ...sheets[sheets.length - 1], rows: safeArr(sheets[sheets.length - 1].rows).slice() };

            let totQty = 0, totDmg = 0;
            const sheetItems = [];
            let savedRow = null;

            if (dir === 'out') {
                batch.forEach((it, idx) => {
                    const q = safeInt(it.qty);
                    totQty += q;
                    sheetItems.push({
                        id: `it_${txnId}_${idx}`,
                        karigar: normText(it.maker, 'KARKHANA'),
                        saree: normText(it.saree, 'GENERAL SAREE'),
                        karkhanaId: it.karkhanaId || 'k_main',
                        doneStages: Array.isArray(it.doneStages) ? [...it.doneStages] : [],
                        bucket: 'unfinished',
                        qty: q
                    });
                });
                savedRow = {
                    id: txnId,
                    date: dDate,
                    gayiQty: totQty,
                    gayiItems: sheetItems,
                    stockSource: 'fresh',
                    aayiQty: 0,
                    aayiItems: [],
                    damagePcs: 0,
                    damageAmt: 0,
                    isTrailV2: true,
                    isOutstation: isOutstationOut,
                    firmId: isOutstationOut ? (meta?.firmId || '') : '',
                    firmName: isOutstationOut ? (meta?.firmName || '') : '',
                    jwNo: isOutstationOut ? String(meta?.jwNo || getNextChallanNo()).trim() : '',
                    transport: isOutstationOut ? String(meta?.transport || '').trim() : '',
                    lrNo: isOutstationOut ? String(meta?.lrNo || '').trim() : '',
                    designNote: isOutstationOut ? String(meta?.designNote || '').trim() : ''
                };
            } else {
                batch.forEach((it, idx) => {
                    const q = safeInt(it.qty);
                    const prevSt = Array.isArray(it.doneStages) ? [...it.doneStages] : [];
                    const nextTrail = [...prevSt];
                    if (worker.group && !nextTrail.includes(worker.group)) nextTrail.push(worker.group);
                    const targetBucket = it.dest === 'finished' ? 'finished' : (it.dest === 'lott' ? 'lott' : 'unfinished');
                    const isDmg = (targetBucket === 'lott');
                    if (isDmg) totDmg += q;
                    else totQty += q;

                    sheetItems.push({
                        id: `it_${txnId}_${idx}`,
                        karigar: normText(it.maker, 'KARKHANA'),
                        saree: normText(it.saree, 'GENERAL SAREE'),
                        karkhanaId: it.karkhanaId || 'k_main',
                        prevStages: prevSt,
                        doneStages: nextTrail,
                        destBucket: targetBucket,
                        isDamage: isDmg,
                        qty: q
                    });
                });
                savedRow = {
                    id: txnId,
                    date: dDate,
                    gayiQty: 0,
                    gayiItems: [],
                    stockSource: 'fresh',
                    aayiQty: totQty,
                    aayiItems: sheetItems,
                    damagePcs: totDmg,
                    damageAmt: 0,
                    isTrailV2: true
                };
            }

            last.rows.push(savedRow);
            sheets[sheets.length - 1] = last;

            mutated = true;
            await IFDB.set(HIST_KEY, rebuildWorkerRowSareeHistory(sH, worker, savedRow));
            await IFDB.set(sheetKey, sheets);
            if (isOutstationOut && savedRow.jwNo) await bumpChallanSeq(savedRow.jwNo);

            IF.invalidateJobWorkCache();

            const challanObj = isOutstationOut
                ? buildOutstationPayloadFromRow(worker, savedRow)
                : {
                    isOutstation: false,
                    title: `${gLabel.toUpperCase()} ${dir === 'out' ? 'OUT (GAYI)' : 'IN (WAPAS AAYI)'}`,
                    party: `${worker.name} (${gLabel})`,
                    date: dDate,
                    items: batch.map((x) => {
                        const st = Array.isArray(x.doneStages) ? x.doneStages : [];
                        return {
                            maker: normText(x.maker, 'KARKHANA'),
                            saree: normText(x.saree, 'GENERAL SAREE'),
                            trail: dir === 'out'
                                ? formatTrail(st, 'unfinished')
                                : formatTrail([...st, ...(st.includes(worker.group) ? [] : [worker.group])], x.dest === 'finished' ? 'finished' : (x.dest === 'lott' ? 'lott' : 'unfinished')),
                            qty: safeInt(x.qty)
                        };
                    })
                };

            return { totPcs: totQty + totDmg, challanObj };
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(HIST_KEY, prevHist);
                    await IFDB.set(sheetKey, prevSheets);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[jw-engine:commitVchBatch:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function saveWorkerHistEdit({ workerId, sheetId, rowId, newDate, jwNo, transport, lrNo, designNote, qtys, dests }) {
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Worker nahi mila!');

        const sheetKey = `jobwork_sheets_${workerId}`;
        const prevSheets = JSON.parse(JSON.stringify(safeArr(await IFDB.get(sheetKey))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(HIST_KEY))));

        const sIdx = prevSheets.findIndex((s) => s && String(s.id) === String(sheetId));
        if (sIdx < 0) throw new Error('Sheet nahi mili!');
        const sheet = { ...prevSheets[sIdx], rows: safeArr(prevSheets[sIdx].rows).slice() };
        const rIdx = sheet.rows.findIndex((r) => r && String(r.id) === String(rowId));
        if (rIdx < 0) throw new Error('Entry nahi mili!');

        const oldRow = sheet.rows[rIdx];
        const isOut = safeInt(oldRow.gayiQty) > 0;
        const oldItems = isOut ? safeArr(oldRow.gayiItems) : safeArr(oldRow.aayiItems);
        if (!oldItems.length) throw new Error('Legacy entry edit nahi ho sakti.');

        const newItems = [];
        let newTot = 0, newDmg = 0;

        for (let i = 0; i < oldItems.length; i++) {
            const it = { ...oldItems[i] };
            const qVal = safeInt(qtys?.[i]);
            if (qVal <= 0) throw new Error('Har item ki Qty 1 ya zyada honi chahiye!');

            it.qty = qVal;
            if (!isOut) {
                if (dests?.[i]) {
                    it.destBucket = dests[i];
                    it.isDamage = (dests[i] === 'lott');
                }
                if (it.isDamage) newDmg += qVal;
                else newTot += qVal;
            } else {
                newTot += qVal;
            }
            newItems.push(it);
        }

        const updatedRow = {
            ...oldRow,
            date: toIso(newDate) || oldRow.date,
            jwNo: jwNo !== undefined ? String(jwNo).trim() : oldRow.jwNo,
            transport: transport !== undefined ? String(transport).trim() : oldRow.transport,
            lrNo: lrNo !== undefined ? String(lrNo).trim() : oldRow.lrNo,
            designNote: designNote !== undefined ? String(designNote).trim() : oldRow.designNote,
            gayiQty: isOut ? newTot : 0,
            gayiItems: isOut ? newItems : [],
            aayiQty: isOut ? 0 : newTot,
            aayiItems: isOut ? [] : newItems,
            damagePcs: isOut ? 0 : newDmg
        };

        const nextSheets = prevSheets.slice();
        sheet.rows[rIdx] = updatedRow;
        nextSheets[sIdx] = sheet;

        let mutated = false;
        try {
            const nextHist = rebuildWorkerRowSareeHistory(prevHist, worker, updatedRow);
            mutated = true;
            await IFDB.set(HIST_KEY, nextHist);
            await IFDB.set(sheetKey, nextSheets);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(HIST_KEY, prevHist);
                    await IFDB.set(sheetKey, prevSheets);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[jw-engine:saveWorkerHistEdit:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function deleteWorkerHistRow(workerId, sheetId, rowId) {
        const sheetKey = `jobwork_sheets_${workerId}`;
        const prevSheets = JSON.parse(JSON.stringify(safeArr(await IFDB.get(sheetKey))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(HIST_KEY))));

        const sIdx = prevSheets.findIndex((s) => s && String(s.id) === String(sheetId));
        if (sIdx < 0) throw new Error('Sheet nahi mili!');
        const sheet = { ...prevSheets[sIdx], rows: safeArr(prevSheets[sIdx].rows).slice() };
        const row = sheet.rows.find((r) => r && String(r.id) === String(rowId));
        if (!row) throw new Error('Entry nahi mili!');

        sheet.rows = sheet.rows.filter((r) => r && String(r.id) !== String(rowId));
        const nextSheets = prevSheets.slice();
        nextSheets[sIdx] = sheet;
        const nextHist = prevHist.filter((h) => !h || String(h.refId) !== String(rowId));

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(HIST_KEY, nextHist);
            await IFDB.set(sheetKey, nextSheets);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(HIST_KEY, prevHist);
                    await IFDB.set(sheetKey, prevSheets);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[jw-engine:deleteWorkerHistRow:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function commitFinalOutBatch({ date, note, batch }) {
        if (!Array.isArray(batch) || !batch.length) throw new Error('Batch khali hai! Kam se kam 1 Saree add karein.');

        batch.forEach((it) => {
            if (safeInt(it.qty) <= 0) throw new Error('0 qty invalid hai!');
        });

        const dDate = toIso(date) || IF.today();
        const cleanNote = String(note || '').trim() || 'Godam Finished';
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(HIST_KEY))));
        const prevDukan = JSON.parse(JSON.stringify(safeArr(await IFDB.get(DUKAN_HIST_KEY))));

        let mutated = false;
        try {
            const challanId = IF.genId('fo');
            const now = Date.now();
            const sH = prevHist.slice();
            const dukanHist = prevDukan.slice();

            batch.forEach((it, idx) => {
                const entryId = `${challanId}_${idx}`;
                const stages = Array.isArray(it.doneStages) ? [...it.doneStages] : [];
                const bucket = it.bucket || 'unfinished';
                const trTxt = formatTrail(stages, bucket);
                const lType = legacyTypeFromTrail(stages, bucket);
                const sName = normText(it.saree, 'GENERAL SAREE');
                const mName = normText(it.maker, 'KARKHANA');
                const q = safeInt(it.qty);

                sH.push({
                    id: `sh_fo_out_${entryId}`,
                    refId: entryId,
                    date: dDate,
                    sareeName: sName,
                    karigerName: mName,
                    kariger: mName,
                    partyName: cleanNote,
                    targetWorker: cleanNote,
                    karkhanaId: it.karkhanaId || 'k_main',
                    type: lType,
                    typeLabel: `🚚 Final Out ➔ Finished (${cleanNote}) [${trTxt}]`,
                    aai: 0,
                    gai: q,
                    isOut: true,
                    doneStages: stages,
                    stageBucket: bucket,
                    note: cleanNote,
                    timestamp: now + idx
                });

                sH.push({
                    id: `sh_fo_fin_${entryId}`,
                    refId: entryId,
                    date: dDate,
                    sareeName: sName,
                    karigerName: mName,
                    kariger: mName,
                    partyName: cleanNote,
                    targetWorker: cleanNote,
                    karkhanaId: it.karkhanaId || 'k_main',
                    type: 'finished',
                    typeLabel: `✨ Finished Ready (${cleanNote}) [${trTxt}]`,
                    aai: q,
                    gai: 0,
                    isOut: false,
                    doneStages: stages,
                    stageBucket: 'finished',
                    note: cleanNote,
                    timestamp: now + idx + 0.1
                });

                dukanHist.unshift({
                    id: entryId,
                    date: dDate,
                    sareeName: sName,
                    karigerName: mName,
                    pcs: q,
                    note: `${cleanNote} [${trTxt}]`,
                    karkhanaId: it.karkhanaId || 'k_main',
                    doneStages: stages,
                    stageBucket: bucket,
                    timestamp: now + idx
                });
            });

            mutated = true;
            await IFDB.set(HIST_KEY, sH);
            await IFDB.set(DUKAN_HIST_KEY, dukanHist);
            IF.invalidateJobWorkCache();

            return {
                isOutstation: false,
                title: 'FINAL OUT (FINISHED STOCK)',
                party: cleanNote,
                date: dDate,
                items: batch.map((x) => ({
                    maker: normText(x.maker, 'KARKHANA'),
                    saree: normText(x.saree, 'GENERAL SAREE'),
                    trail: formatTrail(x.doneStages || [], x.bucket || 'unfinished'),
                    qty: safeInt(x.qty)
                }))
            };
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(HIST_KEY, prevHist);
                    await IFDB.set(DUKAN_HIST_KEY, prevDukan);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[jw-engine:commitFinalOutBatch:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function saveFinalOutEdit(entryId, newDate, newNote, newPcsRaw) {
        const newPcs = safeInt(newPcsRaw);
        if (newPcs <= 0) throw new Error('Sahi Pcs daalein!');

        const prevDukan = JSON.parse(JSON.stringify(safeArr(await IFDB.get(DUKAN_HIST_KEY))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(HIST_KEY))));
        const dIdx = prevDukan.findIndex((x) => x && String(x.id) === String(entryId));
        if (dIdx < 0) throw new Error('Entry nahi mili!');

        const oldEntry = prevDukan[dIdx];
        const cleanDate = toIso(newDate) || oldEntry.date;
        const cleanNote = String(newNote || '').trim() || oldEntry.note;
        const nextDukan = prevDukan.slice();
        nextDukan[dIdx] = { ...oldEntry, date: cleanDate, note: cleanNote, pcs: newPcs };

        const nextHist = prevHist.map((h) => {
            if (!h) return h;
            if (String(h.refId) === String(entryId) || String(h.id) === `sh_fo_${entryId}`) {
                if (h.isOut === true || safeNum(h.gai) > 0) {
                    return { ...h, date: cleanDate, partyName: cleanNote, targetWorker: cleanNote, gai: newPcs, note: cleanNote };
                }
                return { ...h, date: cleanDate, partyName: cleanNote, targetWorker: cleanNote, aai: newPcs, note: cleanNote };
            }
            return h;
        });

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(DUKAN_HIST_KEY, nextDukan);
            await IFDB.set(HIST_KEY, nextHist);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(DUKAN_HIST_KEY, prevDukan);
                    await IFDB.set(HIST_KEY, prevHist);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[jw-engine:saveFinalOutEdit:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function deleteFinalOutEntry(entryId) {
        const prevDukan = JSON.parse(JSON.stringify(safeArr(await IFDB.get(DUKAN_HIST_KEY))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(HIST_KEY))));
        const oldEntry = prevDukan.find((x) => x && String(x.id) === String(entryId));
        if (!oldEntry) throw new Error('Entry nahi mili!');

        const nextDukan = prevDukan.filter((x) => x && String(x.id) !== String(entryId));
        const nextHist = prevHist.filter((h) => h && String(h.refId) !== String(entryId) && String(h.id) !== `sh_fo_${entryId}`);

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(DUKAN_HIST_KEY, nextDukan);
            await IFDB.set(HIST_KEY, nextHist);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(DUKAN_HIST_KEY, prevDukan);
                    await IFDB.set(HIST_KEY, prevHist);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[jw-engine:deleteFinalOutEntry:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function saveNewBill({ date, workerId, billNo, pcs, amt, paidNow, mode, note }) {
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Job Worker chunein!');
        if (amt <= 0) throw new Error('Total Bill Amount (₹ > 0) bharein!');
        if (paidNow < 0) throw new Error('Paid Amount 0 ya zyada rakhein!');
        if (paidNow > amt) throw new Error('Paid Amount Total Bill se zyada nahi ho sakta!');

        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(PAYS_KEY))));

        const billId = IF.genId('bill');
        const dDate = toIso(date) || IF.today();
        const bNo = String(billNo || '-').trim();
        const nextBills = prevBills.concat([{
            id: billId, billNo: bNo, date: dDate,
            workerId: worker.id, workerName: worker.name, workType: worker.group,
            pcs: safeInt(pcs), billAmt: amt, paidAmt: paidNow, note: String(note || bNo).trim()
        }]);
        const nextPays = prevPays.slice();
        if (paidNow > 0) {
            nextPays.push({
                id: IF.genId('pay'), billId, billNo: bNo, date: dDate,
                workerName: worker.name, amount: paidNow, mode: mode || 'Cash',
                note: String(note || `Bill #${bNo} Payment`).trim()
            });
        }

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(BILLS_KEY, nextBills);
            await IFDB.set(PAYS_KEY, nextPays);
            return paidNow >= amt;
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(BILLS_KEY, prevBills);
                    await IFDB.set(PAYS_KEY, prevPays);
                } catch (rbErr) {
                    console.error('[jw-engine:saveNewBill:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function saveBillPayment({ billId, date, amt, mode, note }) {
        if (!Number.isFinite(amt) || amt <= 0) throw new Error('Sahi Amount (> 0) daalein!');
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(PAYS_KEY))));

        let targetBill = null;
        const nextBills = prevBills.map((b) => {
            if (String(b.id) !== String(billId)) return b;
            targetBill = { ...b, paidAmt: safeNum(b.paidAmt) + amt };
            return targetBill;
        });
        if (!targetBill) throw new Error('Bill nahi mila!');

        const nextPays = prevPays.concat([{
            id: IF.genId('pay'), billId, billNo: targetBill.billNo || '-',
            date: toIso(date) || IF.today(), workerName: targetBill.workerName,
            amount: amt, mode: mode || 'Cash', note: String(note || '').trim()
        }]);

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(BILLS_KEY, nextBills);
            await IFDB.set(PAYS_KEY, nextPays);
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(BILLS_KEY, prevBills);
                    await IFDB.set(PAYS_KEY, prevPays);
                } catch (rbErr) {
                    console.error('[jw-engine:saveBillPayment:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function deleteBillPay(payId, billId) {
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(PAYS_KEY))));
        const targetP = prevPays.find((p) => String(p.id) === String(payId));
        if (!targetP) return;

        const nextBills = prevBills.map((b) => {
            if (String(b.id) !== String(billId)) return b;
            return { ...b, paidAmt: Math.max(0, safeNum(b.paidAmt) - safeNum(targetP.amount)) };
        });
        const nextPays = prevPays.filter((p) => String(p.id) !== String(payId));

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(BILLS_KEY, nextBills);
            await IFDB.set(PAYS_KEY, nextPays);
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(BILLS_KEY, prevBills);
                    await IFDB.set(PAYS_KEY, prevPays);
                } catch (rbErr) {
                    console.error('[jw-engine:deleteBillPay:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    async function deleteBill(billId) {
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(PAYS_KEY))));

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(BILLS_KEY, prevBills.filter((b) => String(b.id) !== String(billId)));
            await IFDB.set(PAYS_KEY, prevPays.filter((p) => String(p.billId) !== String(billId)));
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(BILLS_KEY, prevBills);
                    await IFDB.set(PAYS_KEY, prevPays);
                } catch (rbErr) {
                    console.error('[jw-engine:deleteBill:rollback]', rbErr);
                }
            }
            throw err;
        }
    }

    /* ========================================================================
       5. FULL A4 PRINT & WHATSAPP ENGINE
    ======================================================================== */
    function openPrintWin(title, css, bodyHtml, w = 850, h = 780) {
        try {
            const pw = window.open('', '_blank', `width=${w},height=${h}`);
            if (!pw) { IF.toast('⚠️ Popup block hai! Browser me popups allow karein.'); return; }
            pw.document.open();
            pw.document.write(`<html><head><title>${IF.esc(title)}</title><style>${css}</style></head><body>${bodyHtml}<script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script></body></html>`);
            pw.document.close();
        } catch (err) {
            console.error('[jw-engine:openPrintWin]', err);
            IF.toast(`⚠️ Print window error: ${err?.message || 'Blocked'}`);
        }
    }

    function buildOutstationChallanParts(c) {
        const rowsHtml = c.sareeRows.map((r, i) => `
            <tr>
                <td style="width:46px;">${i + 1}</td>
                <td><strong>${IF.esc(r.kariger || r.saree)}</strong></td>
                <td style="text-align:right; font-weight:800; width:110px;">${r.pcs} Pcs</td>
            </tr>`).join('');

        const css = `
            * { box-sizing: border-box; font-family: Inter, 'Segoe UI', Arial, sans-serif; }
            .wrap { border: 2px solid #5A2E3C; padding: 18px; color: #111; }
            .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 14px; }
            .head h2 { margin: 0; font-size: 20px; font-weight: 900; color: #5A2E3C; }
            .pgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 12px; }
            .pbox { border: 1.5px solid #333; padding: 10px 12px; font-size: 12.5px; line-height: 1.5; }
            .pbox small { display: block; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #5A2E3C; border-bottom: 1px dashed #888; margin-bottom: 5px; padding-bottom: 3px; }
            .tr { border: 1.5px solid #333; background: #FAF6F0; padding: 7px 12px; font-size: 12.5px; margin-bottom: 12px; display: flex; justify-content: space-between; }
            .ch-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 14px; }
            .ch-tbl th, .ch-tbl td { border: 1px solid #333; padding: 7px 9px; text-align: left; }
            .ch-tbl th { background: #FAF6F0; color: #5A2E3C; font-size: 11.5px; text-transform: uppercase; font-weight: 800; }
            .tot td { background: #F2ECE4; font-weight: 900; font-size: 13.5px; border-top: 2px solid #333; }
            .dbox { border: 1.5px dashed #333; padding: 10px 12px; font-size: 13px; margin-bottom: 24px; font-weight: 700; }
            .sign { display: flex; justify-content: space-between; margin-top: 42px; font-size: 12px; font-weight: 700; }
        `;
        const html = `
            <div class="wrap">
                <div class="head">
                    <div><h2>JOB WORK CHALLAN</h2><small style="font-size:12px;">${IF.esc(c.groupLabel)} Dispatch</small></div>
                    <div style="text-align:right; font-size:12.5px; line-height:1.5;">
                        <div><strong>JobWork No.:</strong> ${IF.esc(c.jwNo)}</div>
                        <div><strong>Date:</strong> ${IF.esc(IF.fmtDate(c.date))}</div>
                    </div>
                </div>
                <div class="pgrid">
                    <div class="pbox">
                        <small>From (Sender)</small>
                        <strong style="font-size:14px;">${IF.esc(c.firm.name)}</strong><br>
                        ${c.firm.address ? `${IF.esc(c.firm.address)}<br>` : ''}
                        ${c.firm.mobile ? `Mob: ${IF.esc(c.firm.mobile)}<br>` : ''}
                        ${c.firm.gst ? `<strong>GSTIN:</strong> ${IF.esc(c.firm.gst)}` : ''}
                    </div>
                    <div class="pbox">
                        <small>To (Job Worker)</small>
                        <strong style="font-size:14px;">${IF.esc(c.worker.name)}</strong><br>
                        ${c.worker.address ? `${IF.esc(c.worker.address)}<br>` : ''}
                        ${c.worker.mobile ? `Mob: ${IF.esc(c.worker.mobile)}<br>` : ''}
                        ${c.worker.gst ? `<strong>GSTIN:</strong> ${IF.esc(c.worker.gst)}` : ''}
                    </div>
                </div>
                <div class="tr">
                    <span><strong>Transport:</strong> ${IF.esc(c.transport)}</span>
                    <span><strong>L.R. / Bale:</strong> ${IF.esc(c.lrNo)}</span>
                </div>
                <table class="ch-tbl">
                    <thead><tr><th>Sr.</th><th>Description of Goods (Kariger)</th><th style="text-align:right; width:110px;">Quantity</th></tr></thead>
                    <tbody>
                        ${rowsHtml}
                        <tr class="tot"><td colspan="2" style="text-align:right;">TOTAL SAREE :</td><td style="text-align:right;">${c.totalPcs} Pcs</td></tr>
                    </tbody>
                </table>
                <div class="dbox"><strong>Design / Work Detail:</strong><br>${IF.esc(c.designNote)}</div>
                <div class="sign"><span>Checked By: ___________________</span><span>Receiver Sign: ___________________</span></div>
            </div>
        `;
        return { css, html };
    }

    function buildOutstationSlipParts(c) {
        const css = `
            .slip { font-family: Inter, Arial, sans-serif; font-size: 13px; color: #000; border: 2.5px solid #5A2E3C; padding: 20px; width: 100%; box-sizing: border-box; }
            .shdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 14px; }
            .shdr h3 { margin: 0; font-size: 22px; color: #5A2E3C; }
            .tobox { border: 2px solid #111; padding: 12px 14px; margin-bottom: 12px; font-size: 13.5px; line-height: 1.5; background: #FAF6F0; }
            .frombox { border: 1px solid #333; padding: 10px 14px; margin-bottom: 12px; font-size: 12.5px; line-height: 1.5; }
            .info { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; border: 1px solid #333; padding: 10px 14px; font-size: 13px; line-height: 1.6; margin-bottom: 14px; }
            .stot { background: #FAF6F0; border: 2px solid #5A2E3C; color: #5A2E3C; text-align: center; font-size: 22px; font-weight: 900; padding: 10px; margin: 14px 0; }
            .sdbox { border: 1.5px dashed #333; padding: 10px 14px; font-size: 13px; font-weight: 700; }
        `;
        const html = `
            <div class="slip">
                <div class="shdr">
                    <h3>PACKING SLIP</h3>
                    <div style="font-weight:800; color:#5A2E3C;">${IF.esc(c.groupLabel.toUpperCase())} PARCEL</div>
                </div>
                <div class="tobox">
                    <div style="font-size:11px; font-weight:800; color:#5A2E3C;">TO (DELIVERY):</div>
                    <strong style="font-size:18px;">${IF.esc(c.worker.name)}</strong><br>
                    ${c.worker.address ? `${IF.esc(c.worker.address)}<br>` : ''}
                    ${c.worker.mobile ? `Mob: ${IF.esc(c.worker.mobile)}<br>` : ''}
                    ${c.worker.gst ? `GSTIN: ${IF.esc(c.worker.gst)}` : ''}
                </div>
                <div class="frombox">
                    <strong>FROM:</strong> ${IF.esc(c.firm.name)}${c.firm.address ? `, ${IF.esc(c.firm.address)}` : ''}<br>
                    ${c.firm.mobile ? `Mob: ${IF.esc(c.firm.mobile)}` : ''} ${c.firm.gst ? `| GST: ${IF.esc(c.firm.gst)}` : ''}
                </div>
                <div class="info">
                    <div><strong>JobWork No.:</strong> ${IF.esc(c.jwNo)}</div>
                    <div><strong>Date:</strong> ${IF.esc(IF.fmtDate(c.date))}</div>
                    <div><strong>Transport:</strong> ${IF.esc(c.transport)}</div>
                    <div><strong>L.R. / Bale:</strong> ${IF.esc(c.lrNo)}</div>
                </div>
                <div class="stot">TOTAL: ${c.totalPcs} PCS</div>
                <div class="sdbox">DESIGN / WORK: ${IF.esc(c.designNote)}</div>
            </div>
        `;
        return { css, html };
    }

    function openA4Window(title, bodyHtml) {
        const css = `
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: Inter, Arial, sans-serif; font-size: 12.5px; margin: 0; padding: 0; color: #111; }
            .box { border: 2px solid #5A2E3C; padding: 16px; width: 100%; box-sizing: border-box; }
            .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 12px; }
            .hdr h3 { margin: 0; font-size: 20px; color: #5A2E3C; }
            .meta { background: #FAF6F0; border: 1px solid #d1c7bd; padding: 8px 12px; margin-bottom: 12px; font-size: 12.5px; line-height: 1.55; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 10px 0; }
            th, td { padding: 7px 8px; border: 1px solid #333; text-align: left; vertical-align: top; }
            th { background: #FAF6F0; color: #5A2E3C; font-weight: 800; }
            .tot { background: #FAF6F0; border: 2px solid #5A2E3C; color: #5A2E3C; text-align: center; font-size: 14.5px; font-weight: 900; padding: 8px; margin: 14px 0; }
            .sign { display: flex; justify-content: space-between; margin-top: 38px; font-size: 12px; font-weight: 700; }
        `;
        openPrintWin(title, css, `<div class="box">${bodyHtml}</div>`, 850, 780);
    }

    function printBatchChallan(c) {
        if (!c || !c.items || !c.items.length) return IF.toast('Print karne ke liye data nahi hai.');
        let tot = 0;
        const rowsHtml = c.items.map((it, i) => {
            tot += safeInt(it.qty);
            return `<tr><td style="width:42px;">${i + 1}</td><td><strong>${IF.esc(it.maker)}</strong></td><td>${IF.esc(it.saree)}<br><small>${IF.esc(it.trail)}</small></td><td style="text-align:right; font-weight:bold; width:90px;">${it.qty} Pcs</td></tr>`;
        }).join('');
        openA4Window('JobWork Slip A4', `
            <div class="hdr">
                <div><h3>INDIAN FABRICS</h3><div style="font-weight:700; margin-top:3px;">${IF.esc(c.title)}</div></div>
                <div style="text-align:right;"><div><strong>Tarikh:</strong> ${IF.esc(IF.fmtDate(c.date))}</div></div>
            </div>
            <div class="meta"><strong>Party / Worker:</strong> ${IF.esc(c.party)}</div>
            <table><thead><tr><th>#</th><th>KARIGER</th><th>SAREE &amp; TRAIL</th><th style="text-align:right;">PCS</th></tr></thead><tbody>${rowsHtml}</tbody></table>
            <div class="tot">KUL SAREE: ${tot} Pcs</div>
            <div class="sign"><div>हस्ताक्षर मुंशी<br><br>________________</div><div>हस्ताक्षर पाने वाला<br><br>________________</div></div>
        `);
    }

    function printOutstationChallan(c) {
        if (!c || !c.sareeRows?.length) return IF.toast('Print karne ke liye data nahi hai.');
        const p = buildOutstationChallanParts(c);
        openPrintWin(`Challan-${c.jwNo}`, `@page { size: A4 portrait; margin: 10mm; } body { margin: 0; padding: 0; } ${p.css}`, p.html, 850, 780);
    }

    function printPackingSlip(c) {
        if (!c) return IF.toast('Packing slip ke liye data nahi hai.');
        const p = buildOutstationSlipParts(c);
        openPrintWin(`PackingSlip-${c.jwNo}`, `@page { size: A4 portrait; margin: 10mm; } body { margin: 0; padding: 0; } ${p.css}`, p.html, 850, 780);
    }

    function printOutstationBoth(c) {
        if (!c || !c.sareeRows?.length) return IF.toast('Print karne ke liye data nahi hai.');
        const ch = buildOutstationChallanParts(c);
        const sl = buildOutstationSlipParts(c);
        const css = `
            @page challanPage { size: A4 portrait; margin: 10mm; }
            @page slipPage { size: A4 portrait; margin: 10mm; }
            body { margin: 0; padding: 0; }
            .pg-challan { page: challanPage; page-break-after: always; }
            .pg-slip { page: slipPage; }
            ${ch.css}
            ${sl.css}
        `;
        openPrintWin(`Challan+Slip-${c.jwNo}`, css, `<div class="pg-challan">${ch.html}</div><div class="pg-slip">${sl.html}</div>`, 850, 780);
    }

    function shareWorkerWhatsApp(worker) {
        if (!worker) return;
        let m = String(worker.mobile || '').replace(/[^0-9]/g, '');
        if (m.length === 11 && m.startsWith('0')) m = m.slice(1);
        if (m.length === 10) m = '91' + m;
        if (!m || m.length < 10) return IF.toast(`⚠️ ${worker.name} ka Mobile No. saved nahi hai!`);

        const details = worker.pendingItems.length
            ? worker.pendingItems.map((p) => `• ${p.saree} (${p.maker}): *${p.pcs} Pcs* [${formatTrail(p.doneStages, 'unfinished')}]`).join('\n')
            : '• Koi saree pending nahi';

        const msg = `*INDIAN FABRICS — ${grpLabel(worker.group).toUpperCase()}*\n━━━━━━━━━━━━━━━━━━━\n` +
            `Worker: *${worker.name}*\nTarikh: ${IF.fmtDate(IF.today())}\n━━━━━━━━━━━━━━━━━━━\n` +
            `Diya: ${worker.diya} Pcs | Aai: ${worker.aai} Pcs\n*ABHI BAKI SAREE: ${worker.pending} Pcs*\n\n` +
            `*Pending Detail:*\n${details}\n━━━━━━━━━━━━━━━━━━━`;
        window.open(`https://wa.me/${m}?text=${encodeURIComponent(msg)}`, '_blank');
    }

    IF._JWE = {
        KEYS: { GROUPS_KEY, WORKERS_KEY, KARIGERS_KEY, FIRMS_KEY, HIST_KEY, DUKAN_HIST_KEY, BILLS_KEY, PAYS_KEY, SEQ_KEY },
        safeArr, safeInt, safeNum, normText, toIso, getStoreSync,
        getWorkGroupsSync, getGroupObj, grpLabel, getFirmsListSync, getFirmProfile,
        getNextChallanNo, formatTrail, getBatchUsedQty, buildKarigerPickerList, buildStagePickerList,
        buildOutstationPayloadFromRow,
        commitVchBatch, saveWorkerHistEdit, deleteWorkerHistRow,
        commitFinalOutBatch, saveFinalOutEdit, deleteFinalOutEntry,
        saveNewBill, saveBillPayment, deleteBillPay, deleteBill,
        openA6Window: openA4Window,
        openA4Window,
        printBatchChallan, printOutstationChallan, printPackingSlip, printOutstationBoth, shareWorkerWhatsApp
    };
})();
