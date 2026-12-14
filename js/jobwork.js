(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const JW = IF._JW = IF._JW || {};
    const E = () => IF._JWE;
    const getSnap = () => IF.getJobWorkState();

    const s = {
        gwIdx: 0,
        grpIdx: 0,
        wrkNav: 0,
        wrkSearch: '',
        activeGroupKey: 'cutting',
        activeWorkerId: null,
        wrkMenuIdx: 0,

        vchDir: 'out',
        vchBatch: [],
        vchMeta: { date: '', firmId: '', firmName: '', jwNo: '', transport: '', lrNo: '', designNote: '' },
        vchSelMaker: null,
        vchSelBatchKey: null,
        vchSelSareeText: '',
        vchDest: 'godam',
        lastChallanObj: null,

        regFrom: '',
        regTo: '',
        regNav: 0,
        editRowInfo: null,
        regPrintInfo: null,
        isBusy: false
    };

    /* ========================================================================
       1. JOBWORK GATEWAY
    ======================================================================== */
    IF.openJobWork = async () => {
        try {
            await IF.computeJobWorkState();
        } catch (err) {
            console.error('[jobwork:openJobWork]', err);
            IF.toast(`⚠️ JobWork load error: ${err?.message || 'Error'}`);
        }
        renderGateway();
    };

    function renderGateway() {
        const snap = getSnap();
        IF.screen = 'jw-gateway';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openGateway();

        const t = snap.totals;
        const bills = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY));
        const bakiAmt = bills.reduce((sum, b) => sum + Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt)), 0);

        const opts = [
            { k: 'j', label: '<span class="if-gw-key">J</span>ob Work Register', meta: `${t.pending} Pending`, fn: () => openGroupsScreen() },
            { k: 'o', label: '<span class="if-gw-key">O</span>wner Report', meta: `${t.total} Pcs`, fn: () => JW.openOwnerMenu?.() },
            { k: 's', label: '<span class="if-gw-key">S</span>aree Stock', meta: `${t.raw + t.finished + t.lott} Pcs`, fn: () => JW.openStockList?.() },
            { k: 'f', label: '<span class="if-gw-key">F</span>inal Out (Finished Stock)', meta: `${t.finished} Finished`, fn: () => JW.openFinalOutMenu?.() },
            { k: 'b', label: '<span class="if-gw-key">B</span>ills &amp; Hisab', meta: `Baki ₹${bakiAmt.toFixed(0)}`, fn: () => JW.openBillsMenu?.() }
        ];
        if (s.gwIdx < 0 || s.gwIdx >= opts.length) s.gwIdx = 0;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">⚙️ Gateway of Job Work</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    [↑ ↓ + Enter] ya [J / O / S / F / B] shortcut se kholein
                </div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === s.gwIdx ? 'active' : ''}" onclick="IF.jwRunGw(${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.jwRunGw = (i) => { s.gwIdx = i; opts[i]?.fn(); };

        IF.renderShell('<h2>JobWork Hub</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [J / O / S / F / B] Shortcut · [Esc] Main Gateway');
        IF.renderSide('Live JobWork Summary', `${t.total} Pcs Total`, [
            { label: 'Godam (Kaam Baki WIP)', meta: `${t.raw} Pcs` },
            { label: 'Workers Ke Pass Pending', meta: `${t.pending} Pcs`, active: true },
            { label: 'Finished Stock (Ready)', meta: `${t.finished} Pcs` },
            { label: 'Lott / Damage', meta: `${t.lott} Pcs` },
            { label: 'Total Workers', meta: `${snap.workers.length} Workers` }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.gwIdx,
                setIdx: (i) => { s.gwIdx = i; },
                onEnter: (i) => IF.jwRunGw(i),
                onKey: (k) => {
                    const idx = opts.findIndex((x) => x.k === k);
                    if (idx >= 0) { IF.jwRunGw(idx); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.gwIdx]?.focus(), 20);
    }

    /* ========================================================================
       2. GROUPS -> WORKERS -> WORKER MENU
    ======================================================================== */
    function openGroupsScreen() {
        const snap = getSnap();
        IF.screen = 'jw-groups';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => renderGateway();

        const groups = snap.groups;
        if (s.grpIdx < 0 || s.grpIdx >= groups.length) s.grpIdx = 0;

        const showGroupSide = (idx) => {
            const g = groups[idx];
            if (!g) return IF.renderSide('Group Workers', '0', [], false);
            const ws = snap.workers.filter((w) => w.group === g.key);
            IF.renderSide(`${g.label} Workers`, `${ws.length} Workers`, ws.map((w) => ({
                label: w.name,
                meta: `${w.pending} Pc Pend`
            })), false);
        };

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:11px 14px; margin-bottom:12px;">
                <strong style="color:var(--if-primary);">Select JobWork Group</strong>
            </div>
            ${groups.map((g, i) => {
                const ws = snap.workers.filter((w) => w.group === g.key);
                const pend = ws.reduce((sum, w) => sum + w.pending, 0);
                return `
                    <button type="button" class="if-choice-btn ${i === s.grpIdx ? 'active' : ''}" onclick="IF.jwOpenGroup('${IF.esc(g.key)}', ${i})">
                        <span>${IF.esc(g.label)} <small style="opacity:0.8;">(${ws.length} Workers${g.outstation ? ' · Bill+Slip' : ''})</small></span>
                        <span class="if-cnt-pill">${pend} Pcs</span>
                    </button>
                `;
            }).join('')}
        `;

        IF.jwOpenGroup = (gKey, i = 0) => {
            s.grpIdx = i;
            s.activeGroupKey = gKey;
            s.wrkSearch = '';
            s.wrkNav = 0;
            openWorkersScreen();
        };

        IF.renderShell('<h2>JobWork Groups</h2>', left, '[↑ ↓] Group Chunein · [Enter] Workers List · [Esc] JobWork Hub');
        showGroupSide(s.grpIdx);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.grpIdx,
                setIdx: (i) => { s.grpIdx = i; },
                onHighlight: (i) => showGroupSide(i),
                onEnter: (i) => { const g = groups[i]; if (g) IF.jwOpenGroup(g.key, i); }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.grpIdx]?.focus(), 20);
    }

    function openWorkersScreen() {
        const snap = getSnap();
        const gLbl = E().grpLabel(s.activeGroupKey);
        IF.screen = 'jw-workers';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openGroupsScreen();

        const baseList = snap.workers.filter((w) => w.group === s.activeGroupKey);
        const getFiltered = () => {
            const q = s.wrkSearch.trim().toLowerCase();
            return !q ? baseList : baseList.filter((w) => `${w.name} ${w.mobile} ${w.address}`.toLowerCase().includes(q));
        };

        const showWorkerSide = (w) => {
            if (!w) return IF.renderSide(`${gLbl} Worker`, '0', [], false);
            IF.renderSide(w.name, `Pending: ${w.pending} Pcs`, w.pendingItems.length
                ? w.pendingItems.map((p) => ({ label: `${p.saree} (${p.maker})`, meta: `${p.pcs} Pc` }))
                : [{ label: 'Koi saree pending nahi hai', meta: '0 Pc' }], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            if (s.wrkNav >= flt.length) s.wrkNav = Math.max(0, flt.length - 1);
            const tb = document.getElementById('jw-wrk-tb');
            if (tb) {
                tb.innerHTML = flt.length ? flt.map((w, i) => `
                    <tr class="if-nav-row ${i === s.wrkNav ? 'active' : ''}" onclick="IF.jwOpenWorker('${IF.esc(w.id)}', ${i})">
                        <td><strong>${IF.esc(w.name)}</strong><br><small>${IF.esc(w.mobile || '-')}</small></td>
                        <td style="text-align:right;">${w.diya}</td>
                        <td style="text-align:right;">${w.aai}</td>
                        <td style="text-align:right;"><strong style="${w.pending < 0 ? 'color:#b91c1c;' : ''}">${w.pending} Pc</strong></td>
                    </tr>
                `).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Is group me koi worker nahi hai</td></tr>`;
            }
            showWorkerSide(flt[s.wrkNav]);
        };

        IF.jwOpenWorker = (wId, idx = 0) => { s.wrkNav = idx; s.activeWorkerId = wId; s.wrkMenuIdx = 0; openWorkerMenu(); };

        IF.renderShell(`<h2>${IF.esc(gLbl)} Workers (${baseList.length})</h2>`, `
            <div class="if-row"><label>🔍 Search Worker :</label><input id="jw-wrk-q" value="${IF.esc(s.wrkSearch)}" placeholder="${IF.esc(gLbl)} worker naam / mobile..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Worker / Mobile</th><th style="text-align:right;">Diya</th><th style="text-align:right;">Aai</th><th style="text-align:right;">Pending</th></tr></thead><tbody id="jw-wrk-tb"></tbody></table></div>
        `, '[↑ ↓] Worker Chunein · [Enter] Kholein · [Esc] Groups');
        drawRows();

        const qEl = document.getElementById('jw-wrk-q');
        if (qEl) { qEl.addEventListener('input', () => { s.wrkSearch = qEl.value; s.wrkNav = 0; drawRows(); }); qEl.focus(); }

        IF.bindFormControls({
            listNav: {
                selector: '#jw-wrk-tb .if-nav-row',
                searchId: 'jw-wrk-q',
                getIdx: () => s.wrkNav,
                setIdx: (i) => { s.wrkNav = i; },
                onHighlight: (i) => showWorkerSide(getFiltered()[i]),
                onEnter: (i) => { const row = getFiltered()[i]; if (row) IF.jwOpenWorker(row.id, i); }
            }
        });
    }

    function openWorkerMenu() {
        const snap = getSnap();
        const w = snap.workers.find((x) => x.id === s.activeWorkerId);
        if (!w) return openWorkersScreen();
        const gLbl = E().grpLabel(w.group);

        IF.screen = 'jw-worker-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openWorkersScreen();

        const opts = [
            { k: 'o', label: `1. ${gLbl} <span class="if-gw-key">O</span>ut (Saree Bhejein)`, meta: 'Godam ➔ Worker', fn: () => openWorkerVoucher('out') },
            { k: 'i', label: `2. ${gLbl} <span class="if-gw-key">I</span>n (Saree Wapas Lein)`, meta: `${w.pending} Pending`, fn: () => openWorkerVoucher('in') },
            { k: 'r', label: `3. Worker <span class="if-gw-key">R</span>egister (Edit / Del / Print)`, meta: `Diya ${w.diya} · Aai ${w.aai}`, fn: () => openWorkerRegister() }
        ];
        if (s.wrkMenuIdx < 0 || s.wrkMenuIdx >= opts.length) s.wrkMenuIdx = 0;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <div>
                    <strong style="font-size:15px; color:var(--if-primary);">${IF.esc(w.name)} (${IF.esc(gLbl)})</strong>
                    <div style="font-size:12px; color:var(--if-muted);">Mob: ${IF.esc(w.mobile || '-')} · Pending: <strong>${w.pending} Pcs</strong></div>
                </div>
                <button type="button" class="if-btn" onclick="IF.jwShareWA('${IF.esc(w.id)}')">📱 WhatsApp</button>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === s.wrkMenuIdx ? 'active' : ''}" onclick="IF.jwRunWrkMenu(${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.jwRunWrkMenu = (i) => { s.wrkMenuIdx = i; opts[i]?.fn(); };
        IF.jwShareWA = (wId) => E().shareWorkerWhatsApp(getSnap().workers.find((x) => x.id === wId));

        IF.renderShell(`<h2>${IF.esc(w.name)}</h2>`, left, '[↑ ↓] Option · [Enter] Kholein · [O / I / R] Shortcut · [Esc] Workers');
        IF.renderSide(w.name, `${w.pending} Pc Pending`, w.pendingItems.length
            ? w.pendingItems.map((p) => ({ label: `${p.saree} (${p.maker})`, meta: `${p.pcs} Pc` }))
            : [{ label: 'Koi pending saree nahi', meta: '0 Pc' }], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.wrkMenuIdx,
                setIdx: (i) => { s.wrkMenuIdx = i; },
                onEnter: (i) => IF.jwRunWrkMenu(i),
                onKey: (k) => {
                    const idx = opts.findIndex((x) => x.k === k);
                    if (idx >= 0) { IF.jwRunWrkMenu(idx); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.wrkMenuIdx]?.focus(), 20);
    }

    /* ========================================================================
       3. OUT / IN VOUCHER (2-STEP PICKER + TALLY NEGATIVE STOCK FRIENDLY)
    ======================================================================== */
    function openWorkerVoucher(dir) {
        const w = getSnap().workers.find((x) => x.id === s.activeWorkerId);
        if (!w) return openWorkersScreen();
        const grpObj = E().getGroupObj(w.group);
        const isOutst = (dir === 'out' && grpObj.outstation);
        const defFirm = E().getFirmProfile();

        s.vchDir = dir;
        s.vchBatch = [];
        s.vchSelMaker = null;
        s.vchSelBatchKey = null;
        s.vchSelSareeText = '';
        s.vchDest = w.group === 'calender' ? 'finished' : 'godam';
        s.vchMeta = {
            date: IF.today(),
            firmId: isOutst ? defFirm.id : '',
            firmName: isOutst ? defFirm.name : '',
            jwNo: isOutst ? E().getNextChallanNo() : '',
            transport: '',
            lrNo: '',
            designNote: ''
        };
        renderWorkerVoucher();
    }

    function syncVchMetaFromDom() {
        const get = (id) => document.getElementById(id)?.value;
        if (get('jw-v-date') !== undefined) s.vchMeta.date = get('jw-v-date') || IF.today();
        if (get('jw-v-jwno') !== undefined) s.vchMeta.jwNo = get('jw-v-jwno');
        if (get('jw-v-trans') !== undefined) s.vchMeta.transport = get('jw-v-trans');
        if (get('jw-v-lr') !== undefined) s.vchMeta.lrNo = get('jw-v-lr');
        if (get('jw-v-design') !== undefined) s.vchMeta.designNote = get('jw-v-design');
    }

    function getKnownKarigersForPicker(sourceBatches, query = '') {
        const q = String(query || '').trim().toLowerCase();
        const activeList = E().buildKarigerPickerList(sourceBatches, s.vchBatch, query)
            .map((k) => ({ maker: k.maker, label: k.maker, meta: `${k.stagesCount} Stage · ${k.totalPcs} Pc` }));
        const seen = new Set(activeList.map((x) => x.maker));

        E().safeArr(E().getStoreSync(E().KEYS.KARIGERS_KEY)).forEach((k) => {
            if (!k || !k.name) return;
            const mName = E().normText(k.name);
            if (seen.has(mName)) return;
            if (q && !mName.toLowerCase().includes(q)) return;
            seen.add(mName);
            activeList.push({ maker: mName, label: mName, meta: '0 Pc (Tally Mode)' });
        });
        return activeList.slice(0, 70);
    }

    function getKnownStagesForPicker(sourceBatches, makerName, query = '') {
        const ql = String(query || '').trim().toLowerCase();
        const list = [];
        const seenSaree = new Set();

        if (makerName) {
            E().buildStagePickerList(sourceBatches, makerName, s.vchBatch)
                .filter((b) => !ql || `${b.saree} ${E().formatTrail(b.doneStages, 'unfinished')}`.toLowerCase().includes(ql))
                .forEach((b) => {
                    seenSaree.add(b.saree);
                    list.push({
                        key: b.key,
                        availPcs: b.availPcs,
                        saree: b.saree,
                        doneStages: b.doneStages,
                        label: `${b.saree} [${E().formatTrail(b.doneStages, 'unfinished')}]`,
                        meta: `${b.availPcs} Pc`
                    });
                });
        }

        const designs = E().safeArr(E().getStoreSync('if_designs'));
        const stockIns = E().safeArr(E().getStoreSync('if_stock_in'));
        const extraSarees = new Set();
        designs.forEach((d) => {
            const sn = E().normText(d.sareeName || d.design);
            if (sn) extraSarees.add(sn);
        });
        stockIns.forEach((st) => {
            const sn = E().normText(st.designName);
            if (sn) extraSarees.add(sn);
        });

        extraSarees.forEach((sn) => {
            if (seenSaree.has(sn)) return;
            if (ql && !sn.toLowerCase().includes(ql)) return;
            list.push({
                key: '',
                availPcs: 0,
                saree: sn,
                doneStages: [],
                label: sn,
                meta: '0 Pc (Manual)'
            });
        });

        return list.slice(0, 60);
    }

    function renderWorkerVoucher(focusTarget = null) {
        const snap = getSnap();
        const w = snap.workers.find((x) => x.id === s.activeWorkerId);
        if (!w) return openWorkersScreen();

        const grpObj = E().getGroupObj(w.group);
        const gLbl = grpObj.label;
        const isOut = (s.vchDir === 'out');
        const isOutst = (isOut && grpObj.outstation);
        const firms = E().getFirmsListSync();
        const sourceBatches = isOut ? snap.godamBatches.filter((b) => b.bucket === 'unfinished' && b.pcs > 0) : w.pendingItems;

        IF.screen = 'jw-voucher';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openWorkerMenu();

        const totPcs = s.vchBatch.reduce((sum, x) => sum + E().safeInt(x.qty), 0);
        const destLabel = s.vchDest === 'finished' ? 'Finished Stock (Ready)' : (s.vchDest === 'lott' ? 'Lott / Damage' : `Godam WIP (${gLbl} Done)`);

        const headL = `
            <h2>${IF.esc(w.name)} — ${IF.esc(gLbl)} ${isOut ? 'Out' : 'In'}</h2>
            ${s.lastChallanObj ? `<button type="button" class="if-tab" onclick="IF.jwPrintLast()">🖨️ Last Print A4</button>` : ''}
        `;

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-v-date" type="date" value="${IF.esc(s.vchMeta.date)}"></div>
            ${isOutst ? `
                <div class="if-row"><label>From (Firm) :</label><input id="jw-v-firm" value="${IF.esc(s.vchMeta.firmName)}" placeholder="Side List se Firm chunein..." autocomplete="off"></div>
                <div class="if-row"><label>JobWork No. :</label><input id="jw-v-jwno" value="${IF.esc(s.vchMeta.jwNo)}"></div>
                <div class="if-row"><label>Transport :</label><input id="jw-v-trans" value="${IF.esc(s.vchMeta.transport)}" placeholder="e.g. Patel / VRL Transport"></div>
                <div class="if-row"><label>L.R. / Bale :</label><input id="jw-v-lr" value="${IF.esc(s.vchMeta.lrNo)}" placeholder="e.g. 4589 / 1 Bale"></div>
                <div class="if-row"><label>Design / Work :</label><input id="jw-v-design" value="${IF.esc(s.vchMeta.designNote)}" placeholder="e.g. Swarovski D.No 402"></div>
            ` : ''}

            <div class="if-sec">2-Step Batch Entry (1. Kariger → 2. Stage / Saree → 3. Pcs · 0 Stock par bhi allow)</div>
            <div class="if-row"><label>1. Kariger :</label><input id="jw-v-kar" value="${IF.esc(s.vchSelMaker || '')}" placeholder="Kariger chunein ya likhein (Khali Enter = Save)" autocomplete="off"></div>
            <div class="if-row"><label>2. Stage / Saree :</label><input id="jw-v-stg" value="${IF.esc(s.vchSelSareeText || '')}" placeholder="Stage chunein ya Saree naam likhein..." autocomplete="off"></div>
            ${!isOut ? `<div class="if-row"><label>Wapas Kahan :</label><input id="jw-v-dest" value="${IF.esc(destLabel)}" readonly style="cursor:pointer;"></div>` : ''}
            <div class="if-row">
                <label>3. Pcs :</label>
                <div style="display:flex; gap:8px;">
                    <input id="jw-v-qty" type="number" min="1" placeholder="0" style="flex:1;">
                    <button type="button" class="if-btn-gold" onclick="IF.jwAddVchRow()">+ Add [Enter]</button>
                </div>
            </div>

            <div class="table-responsive" style="max-height:210px; overflow-y:auto; margin-top:8px;">
                <table class="if-tbl">
                    <thead><tr><th>#</th><th>Kariger</th><th>Saree &amp; Trail</th>${!isOut ? '<th>Kahan</th>' : ''}<th style="text-align:right;">Pcs</th><th></th></tr></thead>
                    <tbody>
                        ${s.vchBatch.length ? s.vchBatch.map((it, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td><strong>${IF.esc(it.maker)}</strong></td>
                                <td>${IF.esc(it.saree)}<br><small style="color:var(--if-gold);">${IF.esc(E().formatTrail(it.doneStages, 'unfinished'))}</small></td>
                                ${!isOut ? `<td>${it.dest === 'finished' ? 'Finished' : (it.dest === 'lott' ? 'Lott' : 'Godam')}</td>` : ''}
                                <td style="text-align:right;"><strong>${it.qty} Pc</strong></td>
                                <td style="text-align:center;"><button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.jwDelVchRow(${i})">✕</button></td>
                            </tr>
                        `).join('') : `<tr><td colspan="${isOut ? 5 : 6}" style="text-align:center; padding:12px; color:var(--if-muted);">Batch khali hai</td></tr>`}
                    </tbody>
                </table>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; flex-wrap:wrap; gap:8px;">
                <strong style="color:var(--if-primary);">Total Batch: ${totPcs} Pcs (${s.vchBatch.length})</strong>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="if-btn" onclick="IF.jwAskVchAccept('challan')">🖨️ Save &amp; Challan A4</button>
                    ${isOutst ? `<button type="button" class="if-btn" onclick="IF.jwAskVchAccept('slip')">🏷️ Slip A4</button>` : ''}
                    ${isOutst ? `<button type="button" class="if-btn" onclick="IF.jwAskVchAccept('both')">🖨️ Both A4</button>` : ''}
                    <button type="button" class="if-btn-gold" onclick="IF.jwAskVchAccept('')">💾 Save [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Save ${gLbl} ${isOut ? 'Out' : 'In'} Batch (${totPcs} Pcs)?</strong>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" onclick="IF.jwCommitVch('challan')">Challan (P)</button>
                    ${isOutst ? `<button type="button" class="if-btn" onclick="IF.jwCommitVch('slip')">Slip (L)</button>` : ''}
                    ${isOutst ? `<button type="button" class="if-btn" onclick="IF.jwCommitVch('both')">Both (B)</button>` : ''}
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [↑↓] Right List · Khali Kariger Enter = Save · [Ctrl+Enter] Save · [Esc] Back');

        const focusOrder = [
            'jw-v-date',
            ...(isOutst ? ['jw-v-firm', 'jw-v-jwno', 'jw-v-trans', 'jw-v-lr', 'jw-v-design'] : []),
            'jw-v-kar', 'jw-v-stg',
            ...(!isOut ? ['jw-v-dest'] : []),
            'jw-v-qty'
        ];

        const sideBindings = {
            'jw-v-kar': {
                title: s.vchBatch.length ? '1. Kariger Chunein (Khali Enter = Save)' : '1. List of Karigers',
                noAutoHighlight: s.vchBatch.length > 0,
                getItems: (q) => getKnownKarigersForPicker(sourceBatches, q),
                onPick: (it) => {
                    syncVchMetaFromDom();
                    s.vchSelMaker = it.maker;
                    s.vchSelBatchKey = null;
                    s.vchSelSareeText = '';
                    const kEl = document.getElementById('jw-v-kar');
                    if (kEl) kEl.value = it.maker;
                    const stgEl = document.getElementById('jw-v-stg');
                    if (stgEl) stgEl.value = '';
                    IF.focusField('jw-v-stg');
                },
                onEmptyEnter: () => { if (s.vchBatch.length) IF.jwAskVchAccept(''); }
            },
            'jw-v-stg': {
                title: s.vchSelMaker ? `2. ${s.vchSelMaker} ke Stages / Saree` : '2. Stage / Saree Batches',
                noAutoHighlight: false,
                getItems: (q) => {
                    const maker = E().normText(document.getElementById('jw-v-kar')?.value || s.vchSelMaker || '');
                    return getKnownStagesForPicker(sourceBatches, maker, q);
                },
                onPick: (it) => {
                    s.vchSelBatchKey = it.key || null;
                    s.vchSelSareeText = it.saree;
                    const stgEl = document.getElementById('jw-v-stg');
                    const qtyEl = document.getElementById('jw-v-qty');
                    if (stgEl) {
                        stgEl.value = it.key
                            ? `${it.saree} [${E().formatTrail(it.doneStages, 'unfinished')}] — ${it.availPcs} Pc`
                            : it.saree;
                    }
                    if (qtyEl && it.availPcs > 0) qtyEl.value = it.availPcs;
                    IF.focusField(isOut ? 'jw-v-qty' : 'jw-v-dest');
                }
            }
        };

        if (isOutst) {
            sideBindings['jw-v-firm'] = {
                title: `List of Firms (${firms.length})`,
                getItems: (q) => {
                    const ql = (q || '').trim().toLowerCase();
                    return firms.filter((f) => !ql || `${f.name} ${f.city || ''} ${f.gst || ''}`.toLowerCase().includes(ql))
                        .map((f) => ({ id: f.id, label: f.name, meta: f.city || f.gst || 'Firm', active: String(f.id) === String(s.vchMeta.firmId) }));
                },
                onPick: (it) => {
                    s.vchMeta.firmId = it.id; s.vchMeta.firmName = it.label;
                    const fEl = document.getElementById('jw-v-firm'); if (fEl) fEl.value = it.label;
                    IF.focusField('jw-v-jwno');
                }
            };
        }

        if (!isOut) {
            sideBindings['jw-v-dest'] = {
                title: 'Wapas Kahan Jama Karein?',
                getItems: () => [
                    { val: 'godam', label: `Godam WIP (${gLbl} Done)`, meta: 'Agla Kaam Baki', active: s.vchDest === 'godam' },
                    { val: 'finished', label: 'Finished Stock (Ready)', meta: 'Dukan Ready', active: s.vchDest === 'finished' },
                    { val: 'lott', label: 'Lott / Damage', meta: 'Damage', active: s.vchDest === 'lott' }
                ],
                onPick: (it) => {
                    s.vchDest = it.val;
                    const dEl = document.getElementById('jw-v-dest'); if (dEl) dEl.value = it.label;
                    IF.focusField('jw-v-qty');
                }
            };
        }

        IF.onCustomFieldEnter = (id) => {
            if (id === 'jw-v-qty') { IF.jwAddVchRow(); return true; }
            return false;
        };

        IF.bindFormControls({
            focusOrder,
            sideBindings,
            defaultSide: () => IF.renderSide('Batch Summary', `${s.vchBatch.length} Items`, s.vchBatch.map((x) => ({ label: `${x.maker} · ${x.saree}`, meta: `${x.qty} Pc` })), false),
            onFinishForm: () => IF.jwAskVchAccept('')
        });

        const stgInp = document.getElementById('jw-v-stg');
        if (stgInp) {
            stgInp.addEventListener('input', () => {
                s.vchSelBatchKey = null;
                s.vchSelSareeText = stgInp.value;
            });
        }
        const karInp = document.getElementById('jw-v-kar');
        if (karInp) {
            karInp.addEventListener('input', () => {
                s.vchSelMaker = E().normText(karInp.value) || null;
                s.vchSelBatchKey = null;
            });
        }

        const firstFocus = focusTarget || (isOutst && !s.vchBatch.length && !s.vchMeta.transport ? (firms.length > 1 ? 'jw-v-firm' : 'jw-v-trans') : 'jw-v-kar');
        IF.focusField(firstFocus);
    }

    IF.jwAddVchRow = () => {
        syncVchMetaFromDom();
        const snap = getSnap();
        const w = snap.workers.find((x) => x.id === s.activeWorkerId);
        const isOut = s.vchDir === 'out';
        const sourceBatches = isOut ? snap.godamBatches.filter((b) => b.bucket === 'unfinished' && b.pcs > 0) : (w ? w.pendingItems : []);
        const batch = s.vchSelBatchKey ? sourceBatches.find((b) => b.key === s.vchSelBatchKey) : null;

        const maker = batch ? batch.maker : E().normText(document.getElementById('jw-v-kar')?.value || s.vchSelMaker || '');
        const rawStg = document.getElementById('jw-v-stg')?.value || s.vchSelSareeText || '';
        const saree = batch ? batch.saree : E().normText(rawStg);
        const qty = E().safeInt(document.getElementById('jw-v-qty')?.value);

        if (!maker) { IF.toast('⚠️ Kariger naam chunein ya likhein!'); return IF.focusField('jw-v-kar'); }
        if (!saree) { IF.toast('⚠️ Saree / Stage naam chunein ya likhein!'); return IF.focusField('jw-v-stg'); }
        if (qty <= 0) { IF.toast('⚠️ Sahi Pcs (> 0) daalein!'); return IF.focusField('jw-v-qty'); }

        const avail = batch ? (batch.pcs - E().getBatchUsedQty(s.vchBatch, batch.key)) : 0;

        s.vchBatch.push({
            batchKey: batch ? batch.key : `manual_${maker}_${saree}`,
            saree,
            maker,
            karkhanaId: batch ? batch.karkhanaId : 'k_main',
            doneStages: batch ? [...batch.doneStages] : [],
            dest: isOut ? 'out' : s.vchDest,
            qty
        });
        s.vchSelMaker = null;
        s.vchSelBatchKey = null;
        s.vchSelSareeText = '';

        if (qty > avail) {
            IF.toast(`⚠️ Added (Negative Stock: ${saree} ${avail - qty} Pc hoga)`);
        } else {
            IF.toast(`✅ Added: ${maker} · ${saree} (${qty} Pc)`);
        }
        renderWorkerVoucher('jw-v-kar');
    };

    IF.jwDelVchRow = (idx) => { syncVchMetaFromDom(); s.vchBatch.splice(idx, 1); renderWorkerVoucher('jw-v-kar'); };

    IF.jwAskVchAccept = (printType = '') => {
        if (!s.vchBatch.length) { IF.toast('⚠️ Batch khali hai!'); return IF.focusField('jw-v-kar'); }
        if (s.isBusy) return IF.toast('⏳ Save chal raha hai...');
        syncVchMetaFromDom();
        if (printType) return IF.jwCommitVch(printType);
        const totPcs = s.vchBatch.reduce((sum, x) => sum + E().safeInt(x.qty), 0);
        IF.askAccept(() => IF.jwCommitVch(''), () => IF.focusField('jw-v-kar'), `Save Batch (${totPcs} Pcs)?`);
    };

    IF.jwCommitVch = async (printType = '') => {
        if (s.isBusy) return;
        const acc = document.getElementById('if-accept-box');
        if (acc) acc.style.display = 'none';
        if (!s.vchBatch.length) return IF.toast('⚠️ Batch khali hai!');
        syncVchMetaFromDom();
        s.isBusy = true;
        try {
            const res = await E().commitVchBatch({ workerId: s.activeWorkerId, dir: s.vchDir, batch: s.vchBatch, meta: s.vchMeta });
            s.lastChallanObj = res.challanObj;
            IF.toast(`✅ ${res.totPcs} Pcs Save Ho Gayi!`);
            if (printType === 'both' && res.challanObj.isOutstation) E().printOutstationBoth(res.challanObj);
            else if (printType === 'challan' || printType === 'both') {
                if (res.challanObj.isOutstation) E().printOutstationChallan(res.challanObj);
                else E().printBatchChallan(res.challanObj);
            } else if (printType === 'slip' && res.challanObj.isOutstation) E().printPackingSlip(res.challanObj);
            openWorkerVoucher(s.vchDir);
        } catch (err) {
            console.error('[jobwork:commitVch]', err);
            IF.toast(`❌ ${err?.message || 'Save fail'}`);
        } finally {
            s.isBusy = false;
        }
    };

    IF.jwPrintLast = () => {
        if (!s.lastChallanObj) return IF.toast('⚠️ Abhi koi challan save nahi hua.');
        if (s.lastChallanObj.isOutstation) E().printOutstationChallan(s.lastChallanObj);
        else E().printBatchChallan(s.lastChallanObj);
    };

    /* ========================================================================
       4. WORKER REGISTER (DATE FILTER + EDIT + PRINT + DELETE)
    ======================================================================== */
    function openWorkerRegister() { s.regFrom = ''; s.regTo = ''; s.regNav = 0; s.editRowInfo = null; s.regPrintInfo = null; renderWorkerRegister(); }

    function renderWorkerRegister() {
        const w = getSnap().workers.find((x) => x.id === s.activeWorkerId);
        if (!w) return openWorkersScreen();
        const isGroupOutst = E().getGroupObj(w.group).outstation;

        IF.screen = 'jw-worker-hist';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => {
            if (s.regPrintInfo) { s.regPrintInfo = null; renderWorkerRegister(); return; }
            if (s.editRowInfo) { s.editRowInfo = null; renderWorkerRegister(); return; }
            openWorkerMenu();
        };

        const sheets = E().safeArr(E().getStoreSync(`jobwork_sheets_${w.id}`));
        const allRows = [];
        sheets.forEach((sh) => E().safeArr(sh.rows).forEach((r) => allRows.push({ sheetId: sh.id, r })));
        allRows.reverse();

        const rows = allRows.filter(({ r }) => {
            const iso = E().toIso(r.date);
            if (s.regFrom && (!iso || iso < s.regFrom)) return false;
            if (s.regTo && (!iso || iso > s.regTo)) return false;
            return true;
        });
        if (s.regNav >= rows.length) s.regNav = Math.max(0, rows.length - 1);

        let pOut = 0, pIn = 0, pLott = 0;
        rows.forEach(({ r }) => { pOut += E().safeInt(r.gayiQty); pIn += E().safeInt(r.aayiQty); pLott += E().safeInt(r.damagePcs); });

        let editHtml = '';
        if (s.editRowInfo) {
            const target = allRows.find((x) => String(x.sheetId) === String(s.editRowInfo.sheetId) && String(x.r.id) === String(s.editRowInfo.rowId));
            if (target) {
                const r = target.r;
                const isOut = E().safeInt(r.gayiQty) > 0;
                const items = isOut ? E().safeArr(r.gayiItems) : E().safeArr(r.aayiItems);
                const showOutst = isOut && (r.isOutstation || isGroupOutst);
                editHtml = `
                    <div style="background:var(--if-cream); border:1.5px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                            <strong style="color:var(--if-primary);">Edit Entry (${isOut ? 'OUT' : 'IN'})</strong>
                            <button type="button" class="if-btn" onclick="IF.jwCancelRegEdit()">Cancel [Esc]</button>
                        </div>
                        <div class="if-row"><label>Tarikh :</label><input id="jw-eh-date" type="date" value="${IF.esc(E().toIso(r.date) || IF.today())}"></div>
                        ${showOutst ? `<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:8px; margin-bottom:8px;">
                            <div><small>JW No.</small><input id="jw-eh-jwno" value="${IF.esc(r.jwNo || '')}" style="width:100%;"></div>
                            <div><small>Transport</small><input id="jw-eh-trans" value="${IF.esc(r.transport || '')}" style="width:100%;"></div>
                            <div><small>L.R. / Bale</small><input id="jw-eh-lr" value="${IF.esc(r.lrNo || '')}" style="width:100%;"></div>
                            <div><small>Design</small><input id="jw-eh-design" value="${IF.esc(r.designNote || '')}" style="width:100%;"></div>
                        </div>` : ''}
                        ${items.map((it, idx) => `
                            <div style="display:grid; grid-template-columns:1.5fr 95px ${!isOut ? '145px' : ''}; gap:8px; align-items:center; margin-bottom:6px;">
                                <div style="font-size:12px;"><strong>${IF.esc(it.karigar || '-')}</strong> (${IF.esc(it.saree || 'Saree')})</div>
                                <input id="jw-eh-qty-${idx}" type="number" min="1" value="${E().safeInt(it.qty)}">
                                ${!isOut ? `<select id="jw-eh-dest-${idx}">
                                    <option value="unfinished" ${(it.destBucket || 'unfinished') === 'unfinished' ? 'selected' : ''}>Godam WIP</option>
                                    <option value="finished" ${it.destBucket === 'finished' ? 'selected' : ''}>Finished Ready</option>
                                    <option value="lott" ${it.destBucket === 'lott' ? 'selected' : ''}>Lott / Damage</option>
                                </select>` : ''}
                            </div>`).join('')}
                        ${items.length ? `<div style="text-align:right; margin-top:8px;"><button type="button" class="if-btn-gold" onclick="IF.jwSaveRegEdit('${IF.esc(target.sheetId)}','${IF.esc(r.id)}')">Save Changes</button></div>` : ''}
                    </div>`;
            }
        }

        let printChoiceHtml = '';
        if (s.regPrintInfo) {
            const pT = allRows.find((x) => String(x.sheetId) === String(s.regPrintInfo.sheetId) && String(x.r.id) === String(s.regPrintInfo.rowId));
            if (pT) {
                printChoiceHtml = `
                    <div class="if-accept" style="display:flex; margin-top:0; margin-bottom:10px;">
                        <strong>Print A4 (${IF.esc(pT.r.jwNo || IF.fmtDate(pT.r.date))}):</strong>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" class="if-btn-gold" onclick="IF.jwPrintRow('${IF.esc(pT.sheetId)}','${IF.esc(pT.r.id)}','challan')">Challan [P]</button>
                            <button type="button" class="if-btn-gold" onclick="IF.jwPrintRow('${IF.esc(pT.sheetId)}','${IF.esc(pT.r.id)}','slip')">Slip [L]</button>
                            <button type="button" class="if-btn-gold" onclick="IF.jwPrintRow('${IF.esc(pT.sheetId)}','${IF.esc(pT.r.id)}','both')">Both [B]</button>
                            <button type="button" class="if-btn" onclick="IF.jwCloseRegPrint()">Cancel</button>
                        </div>
                    </div>`;
            }
        }

        const headL = `<h2>${IF.esc(w.name)} — Register (${rows.length})</h2>
            <button type="button" class="if-tab" onclick="IF.jwShareWA('${IF.esc(w.id)}')">📱 WhatsApp</button>
            <button type="button" class="if-tab" onclick="IF.jwPrintStatement('${IF.esc(w.id)}')">🖨️ Statement A4 [Alt+P]</button>`;

        const left = `
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px 12px; margin-bottom:10px;">
                <strong style="font-size:12px;">Date Filter:</strong>
                <input id="jw-reg-from" type="date" value="${IF.esc(s.regFrom)}" onchange="IF.jwApplyRegDates()" style="width:145px;">
                <input id="jw-reg-to" type="date" value="${IF.esc(s.regTo)}" onchange="IF.jwApplyRegDates()" style="width:145px;">
                ${(s.regFrom || s.regTo) ? `<button type="button" class="if-btn" onclick="IF.jwClearRegDates()">All Dates</button>` : ''}
                <span style="margin-left:auto; font-size:12px;">Pending: <strong>${w.pending} Pc</strong></span>
            </div>
            <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:12px;">
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Out</small><div style="font-weight:800;">${pOut} Pc</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>In</small><div style="font-weight:800;">${pIn} Pc</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Lott</small><div style="font-weight:800;">${pLott} Pc</div></div>
                <div style="background:var(--if-primary); color:#fff; border-radius:8px; padding:8px; text-align:center;"><small>Kul Pending</small><div style="font-weight:800;">${w.pending} Pc</div></div>
            </div>
            ${editHtml}${printChoiceHtml}
            <div class="table-responsive"><table class="if-tbl">
                <thead><tr><th>Tarikh / Type</th><th>Detail</th><th style="text-align:right;">Out</th><th style="text-align:right;">In/Lott</th><th style="text-align:right;">Action</th></tr></thead>
                <tbody>${rows.length ? rows.map(({ sheetId, r }, i) => {
                    const gQ = E().safeInt(r.gayiQty), aQ = E().safeInt(r.aayiQty) + E().safeInt(r.damagePcs);
                    const isOutRow = gQ > 0, isOutst = isOutRow && (r.isOutstation || isGroupOutst);
                    const items = isOutRow ? E().safeArr(r.gayiItems) : E().safeArr(r.aayiItems);
                    const det = items.length ? items.map((it) => `${IF.esc(it.karigar || '-')} (${IF.esc(it.saree || 'Saree')} · ${it.qty} Pc)`).join('<br>') : '-';
                    return `<tr class="if-nav-row ${i === s.regNav ? 'active' : ''}" onclick="IF.jwRegPick(${i})">
                        <td>${IF.fmtDate(r.date)}<br><strong>${isOutRow ? 'OUT' : 'IN'}</strong></td>
                        <td>${det}${isOutst && r.jwNo ? `<br><small>${IF.esc(r.jwNo)} · ${IF.esc(r.transport || '-')}</small>` : ''}</td>
                        <td style="text-align:right;">${gQ > 0 ? `-${gQ}` : '-'}</td>
                        <td style="text-align:right;"><strong>${aQ > 0 ? `+${aQ}` : '-'}</strong></td>
                        <td style="white-space:nowrap; text-align:right;">
                            <button type="button" class="if-btn" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.jwStartRegEdit('${IF.esc(sheetId)}','${IF.esc(r.id)}')">Edit</button>
                            <button type="button" class="if-btn" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); ${isOutst ? `IF.jwAskRegPrint('${IF.esc(sheetId)}','${IF.esc(r.id)}')` : `IF.jwPrintRow('${IF.esc(sheetId)}','${IF.esc(r.id)}','challan')`}">Print</button>
                            <button type="button" class="if-btn-del" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.jwAskRegDel('${IF.esc(sheetId)}','${IF.esc(r.id)}')">Del</button>
                        </td>
                    </tr>`;
                }).join('') : `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--if-muted);">Koi entry nahi mili</td></tr>`}</tbody>
            </table></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete Entry?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>`;

        const showRowSide = (rw) => {
            if (!rw) return IF.renderSide(w.name, '0 Entries', [], false);
            const r = rw.r, isOut = E().safeInt(r.gayiQty) > 0;
            const items = isOut ? E().safeArr(r.gayiItems) : E().safeArr(r.aayiItems);
            IF.renderSide(`${isOut ? 'OUT' : 'IN'} · ${IF.fmtDate(r.date)}`, r.jwNo || w.name, items.map((it) => ({ label: `${it.karigar || '-'} · ${it.saree || 'Saree'}`, meta: `${it.qty} Pc` })), false);
        };

        IF.renderShell(headL, left, '[↑ ↓] Row · [E] Edit · [P] Print A4 · [Esc] Back');
        showRowSide(rows[s.regNav]);

        if (!s.editRowInfo && !s.regPrintInfo) {
            if (document.activeElement && document.activeElement !== document.body && document.activeElement.tagName !== 'INPUT') {
                document.activeElement.blur();
            }
            IF.bindFormControls({
                listNav: {
                    selector: '#if-left .if-nav-row',
                    getIdx: () => s.regNav, setIdx: (i) => { s.regNav = i; },
                    onHighlight: (i) => showRowSide(rows[i]),
                    onEnter: (i) => { const row = rows[i]; if (row) IF.jwStartRegEdit(row.sheetId, row.r.id); },
                    onKey: (k) => {
                        const cur = rows[s.regNav]; if (!cur) return false;
                        if (k === 'e') { IF.jwStartRegEdit(cur.sheetId, cur.r.id); return true; }
                        if (k === 'p') {
                            const isOutst = E().safeInt(cur.r.gayiQty) > 0 && (cur.r.isOutstation || isGroupOutst);
                            if (isOutst) IF.jwAskRegPrint(cur.sheetId, cur.r.id); else IF.jwPrintRow(cur.sheetId, cur.r.id, 'challan');
                            return true;
                        }
                        return false;
                    }
                }
            });
        } else if (s.editRowInfo) {
            IF.focusField('jw-eh-date');
        }
    }

    IF.jwApplyRegDates = () => { s.regFrom = document.getElementById('jw-reg-from')?.value || ''; s.regTo = document.getElementById('jw-reg-to')?.value || ''; s.regNav = 0; renderWorkerRegister(); };
    IF.jwClearRegDates = () => { s.regFrom = ''; s.regTo = ''; s.regNav = 0; renderWorkerRegister(); };
    IF.jwRegPick = (i) => { s.regNav = i; renderWorkerRegister(); };
    IF.jwStartRegEdit = (sheetId, rowId) => { s.regPrintInfo = null; s.editRowInfo = { sheetId, rowId }; renderWorkerRegister(); };
    IF.jwCancelRegEdit = () => { s.editRowInfo = null; renderWorkerRegister(); };
    IF.jwAskRegPrint = (sheetId, rowId) => { s.editRowInfo = null; s.regPrintInfo = { sheetId, rowId }; renderWorkerRegister(); };
    IF.jwCloseRegPrint = () => { s.regPrintInfo = null; renderWorkerRegister(); };

    IF.jwSaveRegEdit = async (sheetId, rowId) => {
        if (s.isBusy) return IF.toast('⏳ Save chal raha hai...');
        const sheets = E().safeArr(E().getStoreSync(`jobwork_sheets_${s.activeWorkerId}`));
        const sh = sheets.find((x) => String(x.id) === String(sheetId));
        const r = sh ? E().safeArr(sh.rows).find((x) => String(x.id) === String(rowId)) : null;
        if (!r) return IF.toast('⚠️ Entry nahi mili!');
        const items = E().safeInt(r.gayiQty) > 0 ? E().safeArr(r.gayiItems) : E().safeArr(r.aayiItems);

        s.isBusy = true;
        try {
            await E().saveWorkerHistEdit({
                workerId: s.activeWorkerId, sheetId, rowId,
                newDate: document.getElementById('jw-eh-date')?.value,
                jwNo: document.getElementById('jw-eh-jwno')?.value,
                transport: document.getElementById('jw-eh-trans')?.value,
                lrNo: document.getElementById('jw-eh-lr')?.value,
                designNote: document.getElementById('jw-eh-design')?.value,
                qtys: items.map((_, i) => document.getElementById(`jw-eh-qty-${i}`)?.value),
                dests: items.map((_, i) => document.getElementById(`jw-eh-dest-${i}`)?.value)
            });
            s.editRowInfo = null;
            IF.toast('✅ Entry Update Ho Gayi!');
            renderWorkerRegister();
        } catch (err) {
            console.error('[jobwork:saveRegEdit]', err);
            IF.toast(`❌ ${err?.message || 'Update fail'}`);
        } finally {
            s.isBusy = false;
        }
    };

    IF.jwAskRegDel = (sheetId, rowId) => {
        if (s.isBusy) return;
        IF.askAccept(async () => {
            if (s.isBusy) return;
            s.isBusy = true;
            try {
                await E().deleteWorkerHistRow(s.activeWorkerId, sheetId, rowId);
                s.editRowInfo = null;
                s.regPrintInfo = null;
                IF.toast('🗑️ Entry Delete Ho Gayi!');
                renderWorkerRegister();
            } catch (err) {
                console.error('[jobwork:askRegDel]', err);
                IF.toast(`❌ ${err?.message || 'Delete fail'}`);
            } finally {
                s.isBusy = false;
            }
        }, null, '🗑️ Is entry ko delete karein?');
    };

    IF.jwPrintRow = (sheetId, rowId, mode = 'challan') => {
        const w = getSnap().workers.find((x) => x.id === s.activeWorkerId);
        const sh = E().safeArr(E().getStoreSync(`jobwork_sheets_${s.activeWorkerId}`)).find((x) => String(x.id) === String(sheetId));
        const r = sh ? E().safeArr(sh.rows).find((x) => String(x.id) === String(rowId)) : null;
        if (!w || !r) return;
        const isOut = E().safeInt(r.gayiQty) > 0, isOutst = isOut && (r.isOutstation || E().getGroupObj(w.group).outstation);
        if (s.regPrintInfo) { s.regPrintInfo = null; renderWorkerRegister(); }
        if (isOutst) {
            const p = E().buildOutstationPayloadFromRow(w, r);
            if (mode === 'both') return E().printOutstationBoth(p);
            if (mode === 'slip') return E().printPackingSlip(p);
            return E().printOutstationChallan(p);
        }
        const items = isOut ? E().safeArr(r.gayiItems) : E().safeArr(r.aayiItems);
        E().printBatchChallan({
            title: `${E().grpLabel(w.group).toUpperCase()} ${isOut ? 'OUT' : 'IN'}`,
            party: `${w.name} (${E().grpLabel(w.group)})`, date: r.date,
            items: items.map((it) => ({ maker: it.karigar || '-', saree: it.saree || 'Saree', trail: E().formatTrail(it.doneStages || [], it.destBucket || 'unfinished'), qty: it.qty }))
        });
    };

    IF.jwPrintStatement = (wId) => {
        const w = getSnap().workers.find((x) => x.id === (wId || s.activeWorkerId));
        if (!w) return;
        const firm = E().getFirmProfile();
        const openWin = E().openA4Window || E().openA6Window;

        const rows = [];
        E().safeArr(E().getStoreSync(`jobwork_sheets_${w.id}`)).forEach((sh) => E().safeArr(sh.rows).forEach((r) => {
            const iso = E().toIso(r.date);
            if (s.regFrom && (!iso || iso < s.regFrom)) return;
            if (s.regTo && (!iso || iso > s.regTo)) return;
            rows.push(r);
        }));

        let fOut = 0, fIn = 0;
        const rHtml = rows.length ? rows.map((r) => {
            const gQ = E().safeInt(r.gayiQty);
            const aQ = E().safeInt(r.aayiQty) + E().safeInt(r.damagePcs);
            fOut += gQ;
            fIn += aQ;
            const isOut = gQ > 0;
            const items = isOut ? E().safeArr(r.gayiItems) : E().safeArr(r.aayiItems);
            const det = items.length
                ? items.map((it) => `${IF.esc(it.karigar || '-')} · ${IF.esc(it.saree || 'Saree')} (${it.qty} Pc)`).join('<br>')
                : '-';
            return `<tr>
                <td style="width:92px;">${IF.esc(IF.fmtDate(r.date))}</td>
                <td style="width:65px;"><b>${isOut ? 'OUT' : 'IN'}</b></td>
                <td>${det}${r.jwNo ? ` <small>[${IF.esc(r.jwNo)}]</small>` : ''}</td>
                <td style="text-align:right; width:75px;">${gQ || '-'}</td>
                <td style="text-align:right; width:75px;">${aQ || '-'}</td>
            </tr>`;
        }).join('') : '<tr><td colspan="5" style="text-align:center;">Koi entry nahi mili</td></tr>';

        const rangeTxt = (s.regFrom || s.regTo)
            ? `${IF.fmtDate(s.regFrom) || '...'} to ${IF.fmtDate(s.regTo) || '...'}`
            : 'All Dates';

        openWin(`Statement-${w.name}`, `
            <div class="hdr">
                <div>
                    <h3>${IF.esc(firm.name || 'INDIAN FABRICS')}</h3>
                    <div style="font-size:12px; font-weight:700; margin-top:3px;">${IF.esc(E().grpLabel(w.group).toUpperCase())} KHATA STATEMENT</div>
                </div>
                <div style="text-align:right; font-size:12px;">
                    <div><strong>Period:</strong> ${IF.esc(rangeTxt)}</div>
                    <div><strong>Print Date:</strong> ${IF.esc(IF.fmtDate(IF.today()))}</div>
                </div>
            </div>
            <div class="meta">
                <div><strong>Worker:</strong> ${IF.esc(w.name)} (${IF.esc(E().grpLabel(w.group))})${w.mobile ? ` &nbsp;|&nbsp; <strong>Mob:</strong> ${IF.esc(w.mobile)}` : ''}</div>
            </div>
            <table>
                <thead><tr><th>TARIKH</th><th>TYPE</th><th>SAREE &amp; KARIGER DETAIL</th><th style="text-align:right;">OUT</th><th style="text-align:right;">IN/LOTT</th></tr></thead>
                <tbody>${rHtml}</tbody>
                <tfoot><tr><th colspan="3">FILTERED TOTAL (${rows.length} Entries)</th><th style="text-align:right;">${fOut} Pc</th><th style="text-align:right;">${fIn} Pc</th></tr></tfoot>
            </table>
            <div class="tot">OVERALL KHATA — DIYA: ${w.diya} Pcs &nbsp;|&nbsp; AAI: ${w.aai} Pcs &nbsp;|&nbsp; PENDING: ${w.pending} Pcs</div>
            <div class="sign"><div>Worker Signature<br><br>________________</div><div style="text-align:right;">For ${IF.esc(firm.name || 'INDIAN FABRICS')}<br><br>________________</div></div>
        `);
    };

    JW.renderGateway = renderGateway;
    JW.jumpToWorker = (wId) => { s.activeWorkerId = wId; s.wrkMenuIdx = 0; openWorkerMenu(); };
    JW.shareWA = (wId) => IF.jwShareWA(wId);

    if (!window._ifJwKeyBound) {
        window._ifJwKeyBound = true;
        document.addEventListener('keydown', (e) => {
            if (!e || !e.key || !String(IF.screen || '').startsWith('jw-')) return;
            const acc = document.getElementById('if-accept-box');
            if (acc && acc.style.display === 'flex' && IF.screen === 'jw-voucher') {
                const k = e.key.toLowerCase();
                if (k === 'p') { e.preventDefault(); e.stopImmediatePropagation(); IF.jwCommitVch('challan'); return; }
                if (k === 'l') { e.preventDefault(); e.stopImmediatePropagation(); IF.jwCommitVch('slip'); return; }
                if (k === 'b') { e.preventDefault(); e.stopImmediatePropagation(); IF.jwCommitVch('both'); return; }
            }
            if (e.altKey && e.key.toLowerCase() === 'p' && IF.screen === 'jw-worker-hist') {
                e.preventDefault(); e.stopImmediatePropagation();
                IF.jwPrintStatement(s.activeWorkerId);
            }
        }, true);
    }
})();