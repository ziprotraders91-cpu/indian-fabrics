(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const E = () => IF._JWE;

    async function saveGroupPrefix(groupKey, newPrefix) {
        const { KEYS, safeArr, normText, getWorkGroupsSync } = E();
        const k = String(groupKey || '').trim().toLowerCase();
        const pref = normText(newPrefix).replace(/[^A-Z0-9]/g, '');
        if (!k || !pref) throw new Error('Sahi Prefix (jaise JWC, JWB) daalein!');

        const current = getWorkGroupsSync();
        const next = current.map((g) => (g.key === k ? { ...g, prefix: pref } : g));
        await IFDB.set(KEYS.GROUPS_KEY, safeArr(next));
        IF.invalidateJobWorkCache();
        return pref;
    }

    function rebuildWorkerRowSareeHistory(sH, worker, rowObj) {
        const { safeArr, safeInt, toIso, grpLabel, legacyTypeFromTrail, formatTrail } = E();
        const refId = String(rowObj.id);
        const existingTs = sH.find((h) => h && String(h.refId) === refId)?.timestamp;
        const baseTs = Number.isFinite(Number(existingTs)) ? Number(existingTs) : Date.now();
        const filtered = sH.filter((h) => !h || String(h.refId) !== refId);
        const gLabel = grpLabel(worker.group);
        const targetLabel = `${worker.name} (${gLabel})`;
        const dDate = toIso(rowObj.date) || IF.today();

        safeArr(rowObj.gayiItems).forEach((it, idx) => {
            const stages = Array.isArray(it.doneStages) ? it.doneStages : [];
            const jwTag = it.jwNo || rowObj.jwNo || '';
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
                jwNo: jwTag,
                note: jwTag ? `${jwTag} (${gLabel} Out)` : `${gLabel} Out`,
                timestamp: baseTs + idx * 0.001
            });
        });

        safeArr(rowObj.aayiItems).forEach((it, idx) => {
            const stages = Array.isArray(it.doneStages) ? it.doneStages : [worker.group];
            const bucket = it.destBucket || (it.isDamage ? 'lott' : 'unfinished');
            const icon = bucket === 'finished' ? '✨' : (bucket === 'lott' ? '⚠️' : '✅');
            const jwTag = it.jwNo || rowObj.jwNo || '';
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
                jwNo: jwTag,
                note: jwTag ? `${jwTag} (${gLabel} In)` : `${gLabel} In`,
                timestamp: baseTs + idx * 0.001
            });
        });

        return filtered;
    }

    async function commitVchBatch({ workerId, dir, batch, meta }) {
        const {
            KEYS, safeArr, safeInt, normText, toIso, computeStateSync,
            getGroupObj, getNextChallanNo, bumpChallanSeq, formatTrail, buildOutstationPayloadFromRow
        } = E();

        if (!Array.isArray(batch) || !batch.length) throw new Error('Batch khali hai! Kam se kam 1 item add karein.');
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Worker nahi mila!');
        batch.forEach((it) => { if (safeInt(it.qty) <= 0) throw new Error('Batch me 0 qty invalid hai!'); });

        const grpObj = getGroupObj(worker.group);
        const isOutstationOut = (dir === 'out' && grpObj.outstation);
        const dDate = toIso(meta?.date) || IF.today();
        const gLabel = grpObj.label;

        const sheetKey = `jobwork_sheets_${worker.id}`;
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.HIST_KEY))));
        const prevSheets = JSON.parse(JSON.stringify(safeArr(await IFDB.get(sheetKey))));
        let mutated = false;

        try {
            const txnId = IF.genId('jw');
            const sH = prevHist.slice();
            const sheets = prevSheets.slice();
            if (!sheets.length) {
                sheets.push({ id: `jw_sh_${Date.now()}`, title: `Month 1 (${IF.today().slice(0, 7)})`, closingPendingSaree: 0, closingBakiAmt: 0, rows: [] });
            }
            const last = { ...sheets[sheets.length - 1], rows: safeArr(sheets[sheets.length - 1].rows).slice() };

            let totQty = 0, totDmg = 0;
            const sheetItems = [];
            let savedRow = null;

            if (dir === 'out') {
                const assignedJwNo = normText(meta?.jwNo || getNextChallanNo(worker.group));
                batch.forEach((it, idx) => {
                    const q = safeInt(it.qty);
                    totQty += q;
                    sheetItems.push({
                        id: `it_${txnId}_${idx}`,
                        jwNo: assignedJwNo,
                        karigar: normText(it.maker, 'KARKHANA'),
                        saree: normText(it.saree, 'GENERAL SAREE'),
                        karkhanaId: it.karkhanaId || 'k_main',
                        doneStages: Array.isArray(it.doneStages) ? [...it.doneStages] : [],
                        bucket: 'unfinished',
                        qty: q
                    });
                });
                savedRow = {
                    id: txnId, date: dDate, gayiQty: totQty, gayiItems: sheetItems,
                    stockSource: 'fresh', aayiQty: 0, aayiItems: [], damagePcs: 0, damageAmt: 0,
                    isTrailV2: true, isOutstation: isOutstationOut,
                    firmId: isOutstationOut ? (meta?.firmId || '') : '',
                    firmName: isOutstationOut ? (meta?.firmName || '') : '',
                    jwNo: assignedJwNo,
                    transport: isOutstationOut ? String(meta?.transport || '').trim() : '',
                    lrNo: isOutstationOut ? String(meta?.lrNo || '').trim() : '',
                    designNote: isOutstationOut ? String(meta?.designNote || '').trim() : ''
                };
            } else {
                const jwSet = new Set();
                batch.forEach((it, idx) => {
                    const q = safeInt(it.qty);
                    const prevSt = Array.isArray(it.doneStages) ? [...it.doneStages] : [];
                    const nextTrail = [...prevSt];
                    if (worker.group && !nextTrail.includes(worker.group)) nextTrail.push(worker.group);
                    const targetBucket = it.dest === 'finished' ? 'finished' : (it.dest === 'lott' ? 'lott' : 'unfinished');
                    const isDmg = (targetBucket === 'lott');
                    if (isDmg) totDmg += q; else totQty += q;
                    const itemJw = normText(it.jwNo || meta?.jwNo || 'MANUAL');
                    if (itemJw) jwSet.add(itemJw);

                    sheetItems.push({
                        id: `it_${txnId}_${idx}`,
                        jwNo: itemJw,
                        karigar: normText(it.maker, 'KARKHANA'),
                        saree: normText(it.saree, 'GENERAL SAREE'),
                        karkhanaId: it.karkhanaId || 'k_main',
                        prevStages: prevSt, doneStages: nextTrail,
                        destBucket: targetBucket, isDamage: isDmg, qty: q
                    });
                });
                savedRow = {
                    id: txnId, date: dDate, gayiQty: 0, gayiItems: [],
                    stockSource: 'fresh', aayiQty: totQty, aayiItems: sheetItems,
                    damagePcs: totDmg, damageAmt: 0, isTrailV2: true,
                    jwNo: Array.from(jwSet).join(', ')
                };
            }

            last.rows.push(savedRow);
            sheets[sheets.length - 1] = last;

            mutated = true;
            await IFDB.set(KEYS.HIST_KEY, rebuildWorkerRowSareeHistory(sH, worker, savedRow));
            await IFDB.set(sheetKey, sheets);
            if (dir === 'out' && savedRow.jwNo) await bumpChallanSeq(savedRow.jwNo, worker.group);

            IF.invalidateJobWorkCache();

            const challanObj = isOutstationOut
                ? buildOutstationPayloadFromRow(worker, savedRow)
                : {
                    isOutstation: false,
                    jwNo: savedRow.jwNo || '',
                    title: `${gLabel.toUpperCase()} ${dir === 'out' ? 'OUT (GAYI)' : 'IN (WAPAS AAYI)'}`,
                    party: `${worker.name} (${gLabel})`,
                    date: dDate,
                    items: batch.map((x) => {
                        const st = Array.isArray(x.doneStages) ? x.doneStages : [];
                        return {
                            jwNo: normText(x.jwNo || savedRow.jwNo || ''),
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
                    await IFDB.set(KEYS.HIST_KEY, prevHist);
                    await IFDB.set(sheetKey, prevSheets);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) { console.error('[jw-mut:commitVchBatch:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function saveWorkerHistEdit({ workerId, sheetId, rowId, newDate, jwNo, transport, lrNo, designNote, qtys, dests }) {
        const { KEYS, safeArr, safeInt, normText, toIso, computeStateSync } = E();
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Worker nahi mila!');

        const sheetKey = `jobwork_sheets_${workerId}`;
        const prevSheets = JSON.parse(JSON.stringify(safeArr(await IFDB.get(sheetKey))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.HIST_KEY))));

        const sIdx = prevSheets.findIndex((s) => s && String(s.id) === String(sheetId));
        if (sIdx < 0) throw new Error('Sheet nahi mili!');
        const sheet = { ...prevSheets[sIdx], rows: safeArr(prevSheets[sIdx].rows).slice() };
        const rIdx = sheet.rows.findIndex((r) => r && String(r.id) === String(rowId));
        if (rIdx < 0) throw new Error('Entry nahi mili!');

        const oldRow = sheet.rows[rIdx];
        const isOut = safeInt(oldRow.gayiQty) > 0;
        const oldItems = isOut ? safeArr(oldRow.gayiItems) : safeArr(oldRow.aayiItems);
        if (!oldItems.length) throw new Error('Legacy entry edit nahi ho sakti.');

        const nextJw = jwNo !== undefined ? normText(jwNo) : oldRow.jwNo;
        const newItems = [];
        let newTot = 0, newDmg = 0;

        for (let i = 0; i < oldItems.length; i++) {
            const it = { ...oldItems[i] };
            const qVal = safeInt(qtys?.[i]);
            if (qVal <= 0) throw new Error('Har item ki Qty 1 ya zyada honi chahiye!');
            it.qty = qVal;
            if (isOut && jwNo !== undefined) it.jwNo = nextJw;
            if (!isOut) {
                if (dests?.[i]) { it.destBucket = dests[i]; it.isDamage = (dests[i] === 'lott'); }
                if (it.isDamage) newDmg += qVal; else newTot += qVal;
            } else {
                newTot += qVal;
            }
            newItems.push(it);
        }

        const updatedRow = {
            ...oldRow,
            date: toIso(newDate) || oldRow.date,
            jwNo: nextJw,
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
            await IFDB.set(KEYS.HIST_KEY, nextHist);
            await IFDB.set(sheetKey, nextSheets);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.HIST_KEY, prevHist); await IFDB.set(sheetKey, prevSheets); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:saveWorkerHistEdit:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function deleteWorkerHistRow(workerId, sheetId, rowId) {
        const { KEYS, safeArr } = E();
        const sheetKey = `jobwork_sheets_${workerId}`;
        const prevSheets = JSON.parse(JSON.stringify(safeArr(await IFDB.get(sheetKey))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.HIST_KEY))));
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.BILLS_KEY))));

        const sIdx = prevSheets.findIndex((s) => s && String(s.id) === String(sheetId));
        if (sIdx < 0) throw new Error('Sheet nahi mili!');
        const sheet = { ...prevSheets[sIdx], rows: safeArr(prevSheets[sIdx].rows).slice() };
        const row = sheet.rows.find((r) => r && String(r.id) === String(rowId));
        if (!row) throw new Error('Entry nahi mili!');

        sheet.rows = sheet.rows.filter((r) => r && String(r.id) !== String(rowId));
        const nextSheets = prevSheets.slice();
        nextSheets[sIdx] = sheet;
        const nextHist = prevHist.filter((h) => !h || String(h.refId) !== String(rowId));
        const uid = `${sheetId}:::${rowId}`;
        const nextBills = prevBills.map((b) => Array.isArray(b.linkedInIds)
            ? { ...b, linkedInIds: b.linkedInIds.filter((x) => x !== uid && x !== String(rowId)) }
            : b);

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.HIST_KEY, nextHist);
            await IFDB.set(sheetKey, nextSheets);
            await IFDB.set(KEYS.BILLS_KEY, nextBills);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try {
                    await IFDB.set(KEYS.HIST_KEY, prevHist);
                    await IFDB.set(sheetKey, prevSheets);
                    await IFDB.set(KEYS.BILLS_KEY, prevBills);
                    IF.invalidateJobWorkCache();
                } catch (rbErr) { console.error('[jw-mut:deleteWorkerHistRow:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function commitFinalOutBatch({ date, note, batch }) {
        const { KEYS, safeArr, safeInt, normText, toIso, legacyTypeFromTrail, formatTrail } = E();
        if (!Array.isArray(batch) || !batch.length) throw new Error('Batch khali hai! Kam se kam 1 Saree add karein.');
        batch.forEach((it) => { if (safeInt(it.qty) <= 0) throw new Error('0 qty invalid hai!'); });

        const dDate = toIso(date) || IF.today();
        const cleanNote = String(note || '').trim() || 'Godam Finished';
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.HIST_KEY))));
        const prevDukan = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.DUKAN_HIST_KEY))));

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
                    id: `sh_fo_out_${entryId}`, refId: entryId, date: dDate, sareeName: sName,
                    karigerName: mName, kariger: mName, partyName: cleanNote, targetWorker: cleanNote,
                    karkhanaId: it.karkhanaId || 'k_main', type: lType,
                    typeLabel: `🚚 Final Out ➔ Finished (${cleanNote}) [${trTxt}]`,
                    aai: 0, gai: q, isOut: true, doneStages: stages, stageBucket: bucket, note: cleanNote, timestamp: now + idx
                });
                sH.push({
                    id: `sh_fo_fin_${entryId}`, refId: entryId, date: dDate, sareeName: sName,
                    karigerName: mName, kariger: mName, partyName: cleanNote, targetWorker: cleanNote,
                    karkhanaId: it.karkhanaId || 'k_main', type: 'finished',
                    typeLabel: `✨ Finished Ready (${cleanNote}) [${trTxt}]`,
                    aai: q, gai: 0, isOut: false, doneStages: stages, stageBucket: 'finished', note: cleanNote, timestamp: now + idx + 0.1
                });
                dukanHist.unshift({
                    id: entryId, date: dDate, sareeName: sName, karigerName: mName, pcs: q,
                    note: `${cleanNote} [${trTxt}]`, karkhanaId: it.karkhanaId || 'k_main',
                    doneStages: stages, stageBucket: bucket, timestamp: now + idx
                });
            });

            mutated = true;
            await IFDB.set(KEYS.HIST_KEY, sH);
            await IFDB.set(KEYS.DUKAN_HIST_KEY, dukanHist);
            IF.invalidateJobWorkCache();

            return {
                isOutstation: false, title: 'FINAL OUT (FINISHED STOCK)', party: cleanNote, date: dDate,
                items: batch.map((x) => ({
                    maker: normText(x.maker, 'KARKHANA'), saree: normText(x.saree, 'GENERAL SAREE'),
                    trail: formatTrail(x.doneStages || [], x.bucket || 'unfinished'), qty: safeInt(x.qty)
                }))
            };
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.HIST_KEY, prevHist); await IFDB.set(KEYS.DUKAN_HIST_KEY, prevDukan); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:commitFinalOutBatch:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function saveFinalOutEdit(entryId, newDate, newNote, newPcsRaw) {
        const { KEYS, safeArr, safeInt, safeNum, toIso } = E();
        const newPcs = safeInt(newPcsRaw);
        if (newPcs <= 0) throw new Error('Sahi Pcs daalein!');

        const prevDukan = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.DUKAN_HIST_KEY))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.HIST_KEY))));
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
                return (h.isOut === true || safeNum(h.gai) > 0)
                    ? { ...h, date: cleanDate, partyName: cleanNote, targetWorker: cleanNote, gai: newPcs, note: cleanNote }
                    : { ...h, date: cleanDate, partyName: cleanNote, targetWorker: cleanNote, aai: newPcs, note: cleanNote };
            }
            return h;
        });

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.DUKAN_HIST_KEY, nextDukan);
            await IFDB.set(KEYS.HIST_KEY, nextHist);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.DUKAN_HIST_KEY, prevDukan); await IFDB.set(KEYS.HIST_KEY, prevHist); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:saveFinalOutEdit:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function deleteFinalOutEntry(entryId) {
        const { KEYS, safeArr } = E();
        const prevDukan = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.DUKAN_HIST_KEY))));
        const prevHist = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.HIST_KEY))));
        if (!prevDukan.find((x) => x && String(x.id) === String(entryId))) throw new Error('Entry nahi mili!');

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.DUKAN_HIST_KEY, prevDukan.filter((x) => x && String(x.id) !== String(entryId)));
            await IFDB.set(KEYS.HIST_KEY, prevHist.filter((h) => h && String(h.refId) !== String(entryId) && String(h.id) !== `sh_fo_${entryId}`));
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.DUKAN_HIST_KEY, prevDukan); await IFDB.set(KEYS.HIST_KEY, prevHist); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:deleteFinalOutEntry:rb]', rbErr); }
            }
            throw err;
        }
    }

    function applyOnAccountAdjustmentSync(pays, worker, billId, billNo, reqAmt, dDate) {
        const { safeNum, normText } = E();
        let rem = safeNum(reqAmt);
        let applied = 0;
        const wNameNorm = normText(worker.name);
        const nextPays = pays.map((p) => {
            if (rem <= 0 || p.payType !== 'on_account') return p;
            const belongs = (p.workerId && String(p.workerId) === String(worker.id))
                || (!p.workerId && normText(p.workerName) === wNameNorm);
            if (!belongs) return p;

            const unadj = Math.max(0, safeNum(p.amount) - safeNum(p.adjAmt));
            if (unadj <= 0) return p;

            const take = Math.min(unadj, rem);
            rem -= take;
            applied += take;
            const refs = Array.isArray(p.adjRefs) ? p.adjRefs.slice() : [];
            refs.push({ id: IF.genId('adj'), billId: String(billId), billNo: String(billNo || '-'), amount: take, date: dDate });
            return { ...p, adjAmt: safeNum(p.adjAmt) + take, adjRefs: refs };
        });
        return { nextPays, applied };
    }

    async function saveNewBill({ date, workerId, billNo, pcs, amt, paidNow, mode, note, linkedInIds = [], linkedJwNos = [], linkedPcs = 0, adjOnAccountAmt = 0 }) {
        const { KEYS, safeArr, safeInt, safeNum, toIso, computeStateSync } = E();
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Job Worker chunein!');
        if (amt <= 0) throw new Error('Total Bill Amount (₹ > 0) bharein!');
        if (paidNow < 0 || adjOnAccountAmt < 0) throw new Error('Amount 0 ya zyada rakhein!');
        if (paidNow + adjOnAccountAmt > amt + 0.001) throw new Error('Paid + On Account Adjust Total Bill se zyada nahi ho sakta!');

        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.PAYS_KEY))));

        const billId = IF.genId('bill');
        const dDate = toIso(date) || IF.today();
        const bNo = String(billNo || '-').trim();

        let nextPays = prevPays.slice();
        let adjApplied = 0;
        if (adjOnAccountAmt > 0) {
            const res = applyOnAccountAdjustmentSync(nextPays, worker, billId, bNo, adjOnAccountAmt, dDate);
            nextPays = res.nextPays;
            adjApplied = res.applied;
        }
        if (paidNow > 0) {
            nextPays.push({
                id: IF.genId('pay'), payType: 'agst_ref',
                billId, billNo: bNo, date: dDate,
                workerId: worker.id, workerName: worker.name,
                amount: paidNow, mode: mode || 'Cash',
                note: String(note || `Agst Bill #${bNo}`).trim()
            });
        }

        const totalSettled = paidNow + adjApplied;
        const nextBills = prevBills.concat([{
            id: billId, billNo: bNo, date: dDate,
            workerId: worker.id, workerName: worker.name, workType: worker.group,
            pcs: safeInt(pcs), billAmt: amt, paidAmt: totalSettled,
            note: String(note || bNo).trim(),
            linkedInIds: safeArr(linkedInIds),
            linkedJwNos: safeArr(linkedJwNos),
            linkedPcs: safeInt(linkedPcs)
        }]);

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.BILLS_KEY, nextBills);
            await IFDB.set(KEYS.PAYS_KEY, nextPays);
            IF.invalidateJobWorkCache();
            return totalSettled >= amt;
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.BILLS_KEY, prevBills); await IFDB.set(KEYS.PAYS_KEY, prevPays); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:saveNewBill:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function saveTallyPayment({ workerId, date, payType = 'agst_ref', mode = 'Cash', note = '', allocations = [], onAccountAmt = 0 }) {
        const { KEYS, safeArr, safeNum, toIso, computeStateSync } = E();
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Job Worker chunein!');

        const dDate = toIso(date) || IF.today();
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.PAYS_KEY))));

        let nextBills = prevBills.slice();
        const nextPays = prevPays.slice();

        if (payType === 'on_account') {
            const amt = safeNum(onAccountAmt);
            if (amt <= 0) throw new Error('Sahi On Account Amount (> 0) daalein!');
            nextPays.push({
                id: IF.genId('pay'), payType: 'on_account',
                billId: '', billNo: 'ON ACCOUNT', date: dDate,
                workerId: worker.id, workerName: worker.name,
                amount: amt, adjAmt: 0, adjRefs: [],
                mode, note: String(note || 'On Account / Advance').trim()
            });
        } else {
            const validAllocs = safeArr(allocations).filter((a) => safeNum(a.amount) > 0);
            if (!validAllocs.length) throw new Error('Kam se kam 1 Pending Bill mein Amount daalein!');
            const vchId = IF.genId('vch');

            for (const al of validAllocs) {
                const amt = safeNum(al.amount);
                let target = null;
                nextBills = nextBills.map((b) => {
                    if (String(b.id) !== String(al.billId)) return b;
                    const baki = Math.max(0, safeNum(b.billAmt) - safeNum(b.paidAmt));
                    if (amt > baki + 0.01) throw new Error(`Bill #${b.billNo} ka Baki sirf ₹${baki.toFixed(2)} hai!`);
                    target = { ...b, paidAmt: safeNum(b.paidAmt) + amt };
                    return target;
                });
                if (!target) throw new Error('Bill nahi mila!');
                nextPays.push({
                    id: IF.genId('pay'), voucherId: vchId, payType: 'agst_ref',
                    billId: target.id, billNo: target.billNo || '-', date: dDate,
                    workerId: worker.id, workerName: worker.name,
                    amount: amt, mode, note: String(note || `Agst Bill #${target.billNo}`).trim()
                });
            }
        }

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.BILLS_KEY, nextBills);
            await IFDB.set(KEYS.PAYS_KEY, nextPays);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.BILLS_KEY, prevBills); await IFDB.set(KEYS.PAYS_KEY, prevPays); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:saveTallyPayment:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function adjustOnAccountToBills({ workerId, date, allocations = [] }) {
        const { KEYS, safeArr, safeNum, toIso, computeStateSync, getWorkerLedger } = E();
        const snap = computeStateSync();
        const worker = snap.workers.find((w) => w.id === workerId);
        if (!worker) throw new Error('Job Worker chunein!');

        const validAllocs = safeArr(allocations).filter((a) => safeNum(a.amount) > 0);
        if (!validAllocs.length) throw new Error('Kam se kam 1 Bill mein Adjust Amount daalein!');
        const totReq = validAllocs.reduce((s, a) => s + safeNum(a.amount), 0);
        const ledger = getWorkerLedger(workerId);
        if (totReq > ledger.onAccountUnadj + 0.01) {
            throw new Error(`Sirf ₹${ledger.onAccountUnadj.toFixed(2)} On Account jama hai!`);
        }

        const dDate = toIso(date) || IF.today();
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.PAYS_KEY))));

        let nextBills = prevBills.slice();
        let nextPays = prevPays.slice();

        for (const al of validAllocs) {
            const amt = safeNum(al.amount);
            let target = null;
            nextBills = nextBills.map((b) => {
                if (String(b.id) !== String(al.billId)) return b;
                const baki = Math.max(0, safeNum(b.billAmt) - safeNum(b.paidAmt));
                if (amt > baki + 0.01) throw new Error(`Bill #${b.billNo} ka Baki sirf ₹${baki.toFixed(2)} hai!`);
                target = { ...b, paidAmt: safeNum(b.paidAmt) + amt };
                return target;
            });
            if (!target) throw new Error('Bill nahi mila!');
            nextPays = applyOnAccountAdjustmentSync(nextPays, worker, target.id, target.billNo, amt, dDate).nextPays;
        }

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.BILLS_KEY, nextBills);
            await IFDB.set(KEYS.PAYS_KEY, nextPays);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.BILLS_KEY, prevBills); await IFDB.set(KEYS.PAYS_KEY, prevPays); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:adjustOnAccount:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function saveBillPayment({ billId, date, amt, mode, note }) {
        const { KEYS, safeArr, safeNum } = E();
        const bills = safeArr(await IFDB.get(KEYS.BILLS_KEY));
        const b = bills.find((x) => String(x.id) === String(billId));
        if (!b) throw new Error('Bill nahi mila!');
        return saveTallyPayment({
            workerId: b.workerId, date, payType: 'agst_ref', mode, note,
            allocations: [{ billId, amount: safeNum(amt) }]
        });
    }

    async function deleteBillPay(payId, billId = '') {
        const { KEYS, safeArr, safeNum } = E();
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.PAYS_KEY))));
        const targetP = prevPays.find((p) => String(p.id) === String(payId));
        if (!targetP) return;

        let nextBills = prevBills.slice();
        if (targetP.payType === 'on_account') {
            const refs = safeArr(targetP.adjRefs);
            if (refs.length) {
                const subMap = new Map();
                refs.forEach((r) => subMap.set(String(r.billId), (subMap.get(String(r.billId)) || 0) + safeNum(r.amount)));
                nextBills = nextBills.map((b) => subMap.has(String(b.id))
                    ? { ...b, paidAmt: Math.max(0, safeNum(b.paidAmt) - subMap.get(String(b.id))) }
                    : b);
            }
        } else {
            const targetBId = String(billId || targetP.billId || '');
            nextBills = nextBills.map((b) => String(b.id) === targetBId
                ? { ...b, paidAmt: Math.max(0, safeNum(b.paidAmt) - safeNum(targetP.amount)) }
                : b);
        }

        const nextPays = prevPays.filter((p) => String(p.id) !== String(payId));

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.BILLS_KEY, nextBills);
            await IFDB.set(KEYS.PAYS_KEY, nextPays);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.BILLS_KEY, prevBills); await IFDB.set(KEYS.PAYS_KEY, prevPays); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:deleteBillPay:rb]', rbErr); }
            }
            throw err;
        }
    }

    async function deleteBill(billId) {
        const { KEYS, safeArr, safeNum } = E();
        const prevBills = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.BILLS_KEY))));
        const prevPays = JSON.parse(JSON.stringify(safeArr(await IFDB.get(KEYS.PAYS_KEY))));

        const nextBills = prevBills.filter((b) => String(b.id) !== String(billId));
        const nextPays = prevPays
            .filter((p) => String(p.billId) !== String(billId))
            .map((p) => {
                if (p.payType !== 'on_account' || !Array.isArray(p.adjRefs)) return p;
                const removed = p.adjRefs.filter((r) => String(r.billId) === String(billId));
                if (!removed.length) return p;
                const subAmt = removed.reduce((s, r) => s + safeNum(r.amount), 0);
                return {
                    ...p,
                    adjAmt: Math.max(0, safeNum(p.adjAmt) - subAmt),
                    adjRefs: p.adjRefs.filter((r) => String(r.billId) !== String(billId))
                };
            });

        let mutated = false;
        try {
            mutated = true;
            await IFDB.set(KEYS.BILLS_KEY, nextBills);
            await IFDB.set(KEYS.PAYS_KEY, nextPays);
            IF.invalidateJobWorkCache();
        } catch (err) {
            if (mutated) {
                try { await IFDB.set(KEYS.BILLS_KEY, prevBills); await IFDB.set(KEYS.PAYS_KEY, prevPays); IF.invalidateJobWorkCache(); }
                catch (rbErr) { console.error('[jw-mut:deleteBill:rb]', rbErr); }
            }
            throw err;
        }
    }

    Object.assign(IF._JWE, {
        saveGroupPrefix,
        commitVchBatch,
        saveWorkerHistEdit,
        deleteWorkerHistRow,
        commitFinalOutBatch,
        saveFinalOutEdit,
        deleteFinalOutEntry,
        saveNewBill,
        saveTallyPayment,
        adjustOnAccountToBills,
        saveBillPayment,
        deleteBillPay,
        deleteBill
    });
})();
