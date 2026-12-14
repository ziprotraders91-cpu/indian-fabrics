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
    const GROUP_SEQS_KEY = 'if_jw_group_seqs';

    const DEFAULT_GROUPS = [
        { key: 'cutting', label: 'Cutting', prefix: 'JWC', outstation: false },
        { key: 'embroidery', label: 'Embroidery', prefix: 'JWB', outstation: false },
        { key: 'calender', label: 'Calender', prefix: 'JWL', outstation: false }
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
        if (window.__IFDB_CACHE && key in window.__IFDB_CACHE) return window.__IFDB_CACHE[key];
        return typeof window.getStore === 'function' ? window.getStore(key) : null;
    };

    function defaultPrefixForGroup(key) {
        const k = String(key || '').trim().toLowerCase();
        if (k === 'cutting') return 'JWC';
        if (k === 'embroidery') return 'JWB';
        if (k === 'calender') return 'JWL';
        const clean = k.replace(/[^a-z0-9]/gi, '').toUpperCase();
        return `JW${clean.slice(0, 2) || 'X'}`;
    }

    function getWorkGroupsSync() {
        const stored = safeArr(getStoreSync(GROUPS_KEY));
        const workers = safeArr(getStoreSync(WORKERS_KEY));
        const map = new Map();

        const base = stored.length ? stored : DEFAULT_GROUPS;
        base.forEach((g) => {
            const k = String(g.key || '').trim().toLowerCase();
            if (!k) return;
            map.set(k, {
                key: k,
                label: String(g.label || k).trim(),
                prefix: normText(g.prefix || defaultPrefixForGroup(k)),
                outstation: Boolean(g.outstation)
            });
        });

        workers.forEach((w) => {
            const k = String(w.type || '').trim().toLowerCase();
            if (k && !map.has(k)) {
                map.set(k, {
                    key: k,
                    label: k.charAt(0).toUpperCase() + k.slice(1),
                    prefix: defaultPrefixForGroup(k),
                    outstation: false
                });
            }
        });
        return Array.from(map.values());
    }

    function getGroupObj(key) {
        const k = String(key || '').trim().toLowerCase();
        return getWorkGroupsSync().find((g) => g.key === k)
            || { key: k, label: k ? k.charAt(0).toUpperCase() + k.slice(1) : 'JobWork', prefix: defaultPrefixForGroup(k), outstation: false };
    }

    function grpLabel(key) { return getGroupObj(key).label; }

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
            return {
                id: String(raw.id || ''),
                name: String(raw.name || 'INDIAN FABRICS').trim(),
                address: [raw.address, raw.city].filter(Boolean).join(', '),
                mobile: String(raw.mobile || raw.mob || '').trim(),
                gst: String(raw.gst || '').trim()
            };
        }
        return { id: '', name: 'INDIAN FABRICS', address: '', mobile: '', gst: '' };
    }

    function getNextChallanNo(groupKey = 'cutting') {
        const grp = getGroupObj(groupKey);
        const prefix = grp.prefix || defaultPrefixForGroup(groupKey);
        const seqMap = getStoreSync(GROUP_SEQS_KEY);
        let maxSeq = (seqMap && typeof seqMap === 'object') ? safeInt(seqMap[grp.key], 0) : 0;
        const rx = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i');

        safeArr(getStoreSync(WORKERS_KEY)).forEach((w) => {
            safeArr(getStoreSync(`jobwork_sheets_${w.id}`)).forEach((sh) => {
                safeArr(sh?.rows).forEach((r) => {
                    const m = String(r?.jwNo || '').trim().match(rx);
                    if (m) {
                        const n = parseInt(m[1], 10);
                        if (n > maxSeq) maxSeq = n;
                    }
                });
            });
        });
        return `${prefix}-${String(maxSeq + 1).padStart(3, '0')}`;
    }

    async function bumpChallanSeq(jwNoStr, groupKey = '') {
        try {
            const raw = String(jwNoStr || '').trim();
            const m = raw.match(/(\d+)$/);
            if (!m) return;
            const n = parseInt(m[1], 10);
            if (groupKey) {
                const k = String(groupKey).trim().toLowerCase();
                const seqMap = await IFDB.get(GROUP_SEQS_KEY);
                const nextMap = (seqMap && typeof seqMap === 'object' && !Array.isArray(seqMap)) ? { ...seqMap } : {};
                if (n > safeInt(nextMap[k], 0)) {
                    nextMap[k] = n;
                    await IFDB.set(GROUP_SEQS_KEY, nextMap);
                }
            }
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

    function getBilledInIdSet(workerId = '') {
        const bills = safeArr(getStoreSync(BILLS_KEY));
        const set = new Set();
        const billMap = new Map();
        bills.forEach((b) => {
            if (workerId && String(b.workerId) !== String(workerId)) return;
            safeArr(b.linkedInIds).forEach((uid) => {
                set.add(String(uid));
                billMap.set(String(uid), b.billNo || '-');
            });
        });
        return { set, billMap };
    }

    function getWorkerLedger(workerId) {
        const workers = safeArr(getStoreSync(WORKERS_KEY));
        const worker = workers.find((w) => String(w.id) === String(workerId));
        const bills = safeArr(getStoreSync(BILLS_KEY)).filter((b) => String(b.workerId) === String(workerId));
        const billIds = new Set(bills.map((b) => String(b.id)));
        const wNameNorm = worker ? normText(worker.name) : '';

        const pays = safeArr(getStoreSync(PAYS_KEY)).filter((p) => {
            if (p.workerId && String(p.workerId) === String(workerId)) return true;
            if (p.billId && billIds.has(String(p.billId))) return true;
            if (!p.workerId && wNameNorm && normText(p.workerName) === wNameNorm) return true;
            return false;
        });

        let totalBills = 0, totalBillsPaid = 0, pendingBillsAmt = 0;
        bills.forEach((b) => {
            const amt = safeNum(b.billAmt);
            const pd = safeNum(b.paidAmt);
            totalBills += amt;
            totalBillsPaid += pd;
            pendingBillsAmt += Math.max(0, amt - pd);
        });

        let onAccountTotal = 0, onAccountUnadj = 0, agstRefPaid = 0, totalCashPaid = 0;
        pays.forEach((p) => {
            const amt = safeNum(p.amount);
            totalCashPaid += amt;
            if (p.payType === 'on_account') {
                onAccountTotal += amt;
                onAccountUnadj += Math.max(0, amt - safeNum(p.adjAmt));
            } else {
                agstRefPaid += amt;
            }
        });

        const netClosing = totalBills - totalCashPaid; // +ve = Dena Baki, -ve = Advance
        return {
            bills,
            pays,
            totalBills,
            totalBillsPaid,
            pendingBillsAmt,
            onAccountTotal,
            onAccountUnadj,
            agstRefPaid,
            totalCashPaid,
            netClosing
        };
    }

    function getUnbilledWorkerIns(workerId) {
        const sheets = safeArr(getStoreSync(`jobwork_sheets_${workerId}`));
        const { set: billedSet } = getBilledInIdSet(workerId);
        const list = [];

        sheets.forEach((sh) => {
            safeArr(sh?.rows).forEach((r) => {
                const pcs = safeInt(r.aayiQty) + safeInt(r.damagePcs);
                if (pcs <= 0) return;
                const uid = `${sh.id}:::${r.id}`;
                if (billedSet.has(uid) || billedSet.has(String(r.id))) return;
                const items = safeArr(r.aayiItems);
                const jwSet = new Set();
                if (r.jwNo) jwSet.add(normText(r.jwNo));
                items.forEach((it) => { if (it.jwNo) jwSet.add(normText(it.jwNo)); });
                const jwTxt = Array.from(jwSet).join(', ') || 'NO-JW';
                list.push({
                    uid,
                    sheetId: sh.id,
                    rowId: r.id,
                    date: toIso(r.date) || r.date || '',
                    jwNo: jwTxt,
                    pcs,
                    itemsCount: items.length,
                    summary: items.length ? `${items.length} Item · ${items[0].karigar || items[0].saree || '-'}` : 'Inward'
                });
            });
        });

        return list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    }

    function computeStateSync() {
        const groups = getWorkGroupsSync();
        const workersRaw = safeArr(getStoreSync(WORKERS_KEY));
        const karigerMeta = new Map();
        safeArr(getStoreSync(KARIGERS_KEY)).forEach((k) => {
            if (k && k.name) {
                karigerMeta.set(normText(k.name), { saree: normText(k.saree, 'GENERAL SAREE'), karkhanaId: 'k_main' });
            }
        });

        const sareeHist = safeArr(getStoreSync(HIST_KEY));
        const godamMap = new Map();
        const untrailedOuts = [];

        const chronoHist = sareeHist.slice().sort((a, b) => {
            const ta = safeNum(a.timestamp, 0), tb = safeNum(b.timestamp, 0);
            return ta !== tb ? ta - tb : String(a.date || '').localeCompare(String(b.date || ''));
        });

        const ensureGodamBatch = (bKey, sName, kName, kid, bucket, doneStages, lastDate = '') => {
            let b = godamMap.get(bKey);
            if (!b) {
                b = {
                    key: bKey,
                    summaryKey: `${sName}|||${kName}|||${kid}|||${bucket}`,
                    saree: sName, maker: kName, karkhanaId: kid, bucket,
                    doneStages: [...doneStages], trailKey: doneStages.join('|'),
                    pcs: 0, lastDate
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
            const bucket = h.stageBucket && h.stageBucket !== 'fresh' ? h.stageBucket : inferBucket(h.type);
            const hasExplicitTrail = Array.isArray(h.doneStages);
            const doneStages = inferStages(h);
            const trailKey = doneStages.join('|');
            const isOut = (h.isOut === true) || (safeNum(h.gai) > 0);
            const qty = isOut ? safeInt(h.gai != null ? h.gai : h.pcs) : safeInt(h.aai != null ? h.aai : h.pcs);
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
                    const take = Math.min(b.pcs, rem); b.pcs -= take; rem -= take;
                }
            }
            if (rem > 0) {
                for (const b of godamMap.values()) {
                    if (rem <= 0) break;
                    if (b.saree === out.sName && b.bucket === out.bucket && b.pcs > 0) {
                        const take = Math.min(b.pcs, rem); b.pcs -= take; rem -= take;
                    }
                }
            }
            if (rem > 0) {
                const bKey = `${out.sName}|||${out.kName}|||${out.kid}|||${out.bucket}|||${out.doneStages.join('|')}`;
                const nb = ensureGodamBatch(bKey, out.sName, out.kName, out.kid, out.bucket, out.doneStages, out.date);
                nb.pcs -= rem;
            }
        });

        const godamBatches = Array.from(godamMap.values()).filter((b) => b.pcs !== 0);
        const godamSummaryMap = new Map();
        godamBatches.forEach((b) => {
            let sg = godamSummaryMap.get(b.summaryKey);
            if (!sg) {
                sg = { summaryKey: b.summaryKey, saree: b.saree, maker: b.maker, karkhanaId: b.karkhanaId, bucket: b.bucket, pcs: 0, batches: [] };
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
            const { set: billedSet, billMap } = getBilledInIdSet(w.id);

            let diya = 0, aai = 0;
            const openingPend = sheets.length ? safeInt(sheets[0].closingPendingSaree, 0) : 0;
            const pMap = new Map();
            const lotMap = new Map();

            const ensureLot = (jwNo, dt = '') => {
                const jn = normText(jwNo || 'NO-JW');
                let l = lotMap.get(jn);
                if (!l) {
                    l = { jwNo: jn, date: dt, outPcs: 0, inPcs: 0, unbilledInRows: 0, billNos: new Set() };
                    lotMap.set(jn, l);
                }
                if (dt && (!l.date || dt < l.date)) l.date = dt;
                return l;
            };

            const addPending = (jwNo, outDate, saree, maker, kid, stages, qty) => {
                if (qty === 0) return;
                const jn = normText(jwNo || 'NO-JW');
                const sN = normText(saree, 'GENERAL SAREE');
                const mN = normText(maker, 'KARKHANA');
                const kId = String(kid || 'k_main').trim() || 'k_main';
                const st = Array.isArray(stages) ? stages : [];
                const tKey = st.join('|');
                const pKey = `${w.id}|||${jn}|||${sN}|||${mN}|||${kId}|||${tKey}`;
                let ex = pMap.get(pKey);
                if (!ex) {
                    ex = {
                        key: pKey, workerId: String(w.id), workerName: w.name, workerGroup: wGroup,
                        jwNo: jn, outDate: outDate || '',
                        saree: sN, maker: mN, karkhanaId: kId, doneStages: [...st], trailKey: tKey, pcs: 0
                    };
                    pMap.set(pKey, ex);
                }
                ex.pcs += qty;
            };

            const deductPending = (jwNo, saree, maker, kid, prevStages, qty) => {
                let rem = qty;
                if (rem <= 0) return;
                const jn = jwNo ? normText(jwNo) : null;
                const sN = saree ? normText(saree) : null;
                const mN = maker ? normText(maker) : null;
                const kId = kid ? (String(kid).trim() || 'k_main') : null;

                const tryTake = (pred) => {
                    for (const ex of pMap.values()) {
                        if (rem <= 0) break;
                        if (ex.pcs > 0 && pred(ex)) {
                            const t = Math.min(ex.pcs, rem);
                            ex.pcs -= t; rem -= t;
                        }
                    }
                };

                if (jn && Array.isArray(prevStages) && sN && mN && kId) {
                    const ex = pMap.get(`${w.id}|||${jn}|||${sN}|||${mN}|||${kId}|||${prevStages.join('|')}`);
                    if (ex && ex.pcs > 0) { const t = Math.min(ex.pcs, rem); ex.pcs -= t; rem -= t; }
                }
                if (rem > 0 && jn && mN && sN) tryTake((ex) => ex.jwNo === jn && ex.maker === mN && ex.saree === sN);
                if (rem > 0 && jn && mN) tryTake((ex) => ex.jwNo === jn && ex.maker === mN);
                if (rem > 0 && jn) tryTake((ex) => ex.jwNo === jn);
                if (rem > 0 && mN && sN) tryTake((ex) => ex.maker === mN && ex.saree === sN);
                if (rem > 0 && mN) tryTake((ex) => ex.maker === mN);
                if (rem > 0) tryTake(() => true);
                if (rem > 0) addPending(jn || 'MANUAL', '', sN || 'GENERAL SAREE', mN || 'KARKHANA', kId || 'k_main', Array.isArray(prevStages) ? prevStages : [], -rem);
            };

            sheets.forEach((sh) => {
                safeArr(sh?.rows).forEach((r) => {
                    if (!r) return;
                    const rowJw = normText(r.jwNo || 'NO-JW');
                    const gItems = safeArr(r.gayiItems);
                    if (gItems.length) {
                        const lot = ensureLot(rowJw, r.date);
                        gItems.forEach((it) => {
                            const q = safeInt(it.qty);
                            if (q <= 0) return;
                            const mName = normText(it.karigar || it.maker, 'KARKHANA');
                            const meta = karigerMeta.get(mName) || { saree: 'GENERAL SAREE', karkhanaId: 'k_main' };
                            const sName = normText(it.saree || meta.saree, 'GENERAL SAREE');
                            const kid = String(it.karkhanaId || meta.karkhanaId || 'k_main');
                            const stages = Array.isArray(it.doneStages) ? it.doneStages : [];
                            diya += q;
                            lot.outPcs += q;
                            addPending(it.jwNo || rowJw, r.date, sName, mName, kid, stages, q);
                        });
                    } else if (safeInt(r.gayiQty) > 0) {
                        const q = safeInt(r.gayiQty);
                        diya += q;
                        ensureLot(rowJw, r.date).outPcs += q;
                        addPending(rowJw, r.date, 'GENERAL SAREE', 'KARKHANA', 'k_main', [], q);
                    }

                    const uid = `${sh.id}:::${r.id}`;
                    const isRowBilled = billedSet.has(uid) || billedSet.has(String(r.id));
                    const rowBillNo = billMap.get(uid) || billMap.get(String(r.id)) || '';
                    const aItems = safeArr(r.aayiItems);

                    if (aItems.length) {
                        aItems.forEach((it) => {
                            const q = safeInt(it.qty);
                            if (q <= 0) return;
                            aai += q;
                            const itemJw = normText(it.jwNo || r.jwNo || 'NO-JW');
                            const lot = ensureLot(itemJw, r.date);
                            lot.inPcs += q;
                            if (!isRowBilled) lot.unbilledInRows += 1;
                            else if (rowBillNo) lot.billNos.add(rowBillNo);
                            deductPending(it.jwNo || r.jwNo || null, it.saree ? normText(it.saree) : null, (it.karigar || it.maker) ? normText(it.karigar || it.maker) : null, it.karkhanaId || null, it.prevStages, q);
                        });
                        if (safeInt(r.damagePcs) > 0 && !aItems.some((it) => it.isDamage)) {
                            const dq = safeInt(r.damagePcs);
                            aai += dq;
                            ensureLot(rowJw, r.date).inPcs += dq;
                            deductPending(r.jwNo || null, null, null, null, null, dq);
                        }
                    } else {
                        const aq = safeInt(r.aayiQty), dq = safeInt(r.damagePcs);
                        if (aq + dq > 0) {
                            aai += (aq + dq);
                            const lot = ensureLot(rowJw, r.date);
                            lot.inPcs += (aq + dq);
                            if (!isRowBilled) lot.unbilledInRows += 1;
                            else if (rowBillNo) lot.billNos.add(rowBillNo);
                            if (aq > 0) deductPending(r.jwNo || null, null, null, null, null, aq);
                            if (dq > 0) deductPending(r.jwNo || null, null, null, null, null, dq);
                        }
                    }
                });
            });

            if (openingPend > 0) {
                diya += openingPend;
                const curMapSum = Array.from(pMap.values()).reduce((s, x) => s + x.pcs, 0);
                const expectedNet = diya - aai;
                if (expectedNet > curMapSum) addPending('OPENING', '', 'OPENING SAREE', 'PICHLA BAKI', 'k_main', [], expectedNet - curMapSum);
            }

            const workerPendList = Array.from(pMap.values()).filter((p) => p.pcs !== 0);
            workerPendList.forEach((p) => pendingBatches.push(p));

            const jwLots = {};
            lotMap.forEach((l, jn) => {
                const pend = l.outPcs - l.inPcs;
                jwLots[jn] = {
                    jwNo: jn,
                    date: l.date,
                    outPcs: l.outPcs,
                    inPcs: l.inPcs,
                    pendingPcs: pend,
                    unbilledInRows: l.unbilledInRows,
                    billNos: Array.from(l.billNos),
                    isSettled: (pend <= 0 && l.unbilledInRows === 0)
                };
            });

            workers.push({
                id: String(w.id), name: w.name, group: wGroup,
                mobile: w.mobile || '', address: w.address || '', gst: w.gst || '', date: w.date || '',
                diya, aai,
                pending: workerPendList.reduce((s, p) => s + p.pcs, 0),
                pendingItems: workerPendList,
                jwLots
            });
        });

        const rawPcs = godamBatches.filter((b) => b.bucket === 'unfinished').reduce((s, b) => s + b.pcs, 0);
        const pendPcs = pendingBatches.reduce((s, p) => s + p.pcs, 0);
        const finPcs = godamBatches.filter((b) => b.bucket === 'finished').reduce((s, b) => s + b.pcs, 0);
        const lottPcs = godamBatches.filter((b) => b.bucket === 'lott').reduce((s, b) => s + b.pcs, 0);

        cachedState = {
            groups, workers, godamBatches, godamSummaries, pendingBatches,
            totals: { raw: rawPcs, pending: pendPcs, finished: finPcs, lott: lottPcs, total: rawPcs + pendPcs + finPcs + lottPcs }
        };
        return cachedState;
    }

    IF.computeJobWorkState = async () => {
        try {
            const [groups, workers] = await Promise.all([
                IFDB.get(GROUPS_KEY), IFDB.get(WORKERS_KEY), IFDB.get(KARIGERS_KEY),
                IFDB.get(FIRMS_KEY), IFDB.get(HIST_KEY), IFDB.get(DUKAN_HIST_KEY),
                IFDB.get(BILLS_KEY), IFDB.get(PAYS_KEY), IFDB.get(SEQ_KEY), IFDB.get(GROUP_SEQS_KEY)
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
            if (!ex) { ex = { maker: b.maker, totalPcs: 0, stagesCount: 0, sarees: new Set() }; kMap.set(b.maker, ex); }
            ex.totalPcs += avail; ex.stagesCount += 1; ex.sarees.add(b.saree);
        });
        return Array.from(kMap.values())
            .filter((k) => !q || `${k.maker} ${Array.from(k.sarees).join(' ')}`.toLowerCase().includes(q))
            .sort((a, b) => a.maker.localeCompare(b.maker));
    }

    function buildStagePickerList(batches, makerName, usedArr) {
        return safeArr(batches)
            .filter((b) => !makerName || b.maker === makerName)
            .map((b) => ({ ...b, availPcs: b.pcs - getBatchUsedQty(usedArr, b.key) }))
            .filter((b) => b.availPcs > 0);
    }

    IF._JWE = {
        KEYS: { GROUPS_KEY, WORKERS_KEY, KARIGERS_KEY, FIRMS_KEY, HIST_KEY, DUKAN_HIST_KEY, BILLS_KEY, PAYS_KEY, SEQ_KEY, GROUP_SEQS_KEY },
        safeArr, safeInt, safeNum, normText, toIso, getStoreSync,
        defaultPrefixForGroup, getWorkGroupsSync, getGroupObj, grpLabel, getFirmsListSync, getFirmProfile,
        getNextChallanNo, bumpChallanSeq, legacyTypeFromTrail, formatTrail,
        getBilledInIdSet, getWorkerLedger, getUnbilledWorkerIns,
        computeStateSync, getBatchUsedQty, buildKarigerPickerList, buildStagePickerList
    };
})();
