(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const JW = IF._JW = IF._JW || {};
    const E = () => IF._JWE;
    const getSnap = () => IF.getJobWorkState();

    const s = {
        foMenuIdx: 0, foBatch: [], foMeta: { date: '', note: 'Godam Finished' },
        foSelMaker: null, foSelBatchKey: null, foSelSareeText: '',
        foRegSearch: '', foRegFrom: '', foRegTo: '', foRegPage: 1, foRegNav: 0, editFoId: null,

        billMenuIdx: 0, billListMode: 'pending', billSearch: '', billPage: 1, billNav: 0,
        activeBillId: null, billSelWorkerId: null,
        billLinkedSet: new Set(), billUptoDate: '', billPcsManual: false,
        payWorkerId: null, payType: 'agst_ref',
        adjWorkerId: null,
        ledWorkerId: null, ledTab: 'bills', ledBackToWorker: false,
        isBusy: false
    };

    /* ========================================================================
       1. FINAL OUT (WIP -> FINISHED STOCK + REGISTER)
    ======================================================================== */
    function openFinalOutMenu() {
        IF.screen = 'jw-final-out-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => JW.renderGateway?.();

        const dukanHist = E().safeArr(E().getStoreSync(E().KEYS.DUKAN_HIST_KEY));
        const totPcs = dukanHist.reduce((sum, d) => sum + E().safeInt(d.pcs), 0);

        const opts = [
            {
                label: '1. Final Out (WIP ➔ Finished Stock)', meta: 'Finished Stock Banega',
                fn: () => { s.foBatch = []; s.foSelMaker = null; s.foSelBatchKey = null; s.foSelSareeText = ''; s.foMeta = { date: IF.today(), note: 'Godam Finished' }; renderFinalOutEntry(); }
            },
            {
                label: '2. Final Out Register', meta: `${dukanHist.length} Entries · ${totPcs} Pc`,
                fn: () => { s.editFoId = null; s.foRegSearch = ''; s.foRegFrom = ''; s.foRegTo = ''; s.foRegPage = 1; s.foRegNav = 0; renderFinalOutReg(); }
            }
        ];
        if (s.foMenuIdx < 0 || s.foMenuIdx >= opts.length) s.foMenuIdx = 0;
        IF.jwRunFoMenu = (i) => { s.foMenuIdx = i; opts[i]?.fn(); };

        IF.renderShell('<h2>Final Out (Finished Stock)</h2>', opts.map((o, i) => `
            <button type="button" class="if-choice-btn ${i === s.foMenuIdx ? 'active' : ''}" onclick="IF.jwRunFoMenu(${i})">
                <span>${o.label}</span><span class="if-cnt-pill">${IF.esc(o.meta)}</span>
            </button>`).join(''), '[↑ ↓] Option · [Enter] Kholein · [Esc] JobWork Hub');

        IF.renderSide('Final Out Summary', `${totPcs} Pc Finished`, dukanHist.slice(0, 15).map((d) => ({
            label: `${d.sareeName} (${d.karigerName || '-'})`, meta: `${d.pcs} Pc`
        })), false);

        IF.bindFormControls({ listNav: { selector: '#if-left .if-choice-btn', getIdx: () => s.foMenuIdx, setIdx: (i) => { s.foMenuIdx = i; }, onEnter: (i) => IF.jwRunFoMenu(i) } });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.foMenuIdx]?.focus(), 20);
    }

    function getFoKarigerList(allBatches, query = '') {
        const q = String(query || '').trim().toLowerCase();
        const active = E().buildKarigerPickerList(allBatches, s.foBatch, query).map((k) => ({ maker: k.maker, label: k.maker, meta: `${k.stagesCount} Stage · ${k.totalPcs} Pc` }));
        const seen = new Set(active.map((x) => x.maker));
        E().safeArr(E().getStoreSync(E().KEYS.KARIGERS_KEY)).forEach((k) => {
            if (!k || !k.name) return;
            const nm = E().normText(k.name);
            if (!seen.has(nm) && (!q || nm.toLowerCase().includes(q))) { seen.add(nm); active.push({ maker: nm, label: nm, meta: '0 Pc (Tally Mode)' }); }
        });
        return active.slice(0, 70);
    }

    function getFoStageList(allBatches, makerName, query = '') {
        const ql = String(query || '').trim().toLowerCase();
        const list = [], seen = new Set();
        if (makerName) {
            E().buildStagePickerList(allBatches, makerName, s.foBatch)
                .filter((b) => !ql || `${b.saree} ${E().formatTrail(b.doneStages, b.bucket)}`.toLowerCase().includes(ql))
                .forEach((b) => { seen.add(b.saree); list.push({ key: b.key, availPcs: b.availPcs, saree: b.saree, doneStages: b.doneStages, label: `${b.saree} [${E().formatTrail(b.doneStages, b.bucket)}]`, meta: `${b.availPcs} Pc` }); });
        }
        const extra = new Set();
        E().safeArr(E().getStoreSync('if_designs')).forEach((d) => { const sn = E().normText(d.sareeName || d.design); if (sn) extra.add(sn); });
        E().safeArr(E().getStoreSync('if_stock_in')).forEach((st) => { const sn = E().normText(st.designName); if (sn) extra.add(sn); });
        extra.forEach((sn) => { if (!seen.has(sn) && (!ql || sn.toLowerCase().includes(ql))) list.push({ key: '', availPcs: 0, saree: sn, doneStages: [], label: sn, meta: '0 Pc (Manual)' }); });
        return list.slice(0, 60);
    }

    function renderFinalOutEntry(focusTarget = 'jw-fo-kar') {
        const allBatches = getSnap().godamBatches.filter((b) => b.bucket === 'unfinished' && b.pcs > 0);
        IF.screen = 'jw-final-out';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openFinalOutMenu();
        const totPcs = s.foBatch.reduce((sum, x) => sum + E().safeInt(x.qty), 0);

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-fo-date" type="date" value="${IF.esc(s.foMeta.date || IF.today())}"></div>
            <div class="if-row"><label>Remark / Godam :</label><input id="jw-fo-note" value="${IF.esc(s.foMeta.note || 'Godam Finished')}" placeholder="Godam / Batch note..."></div>
            <div class="if-sec">2-Step Batch Entry (1. Kariger → 2. Stage / Saree → 3. Pcs)</div>
            <div class="if-row"><label>1. Kariger :</label><input id="jw-fo-kar" value="${IF.esc(s.foSelMaker || '')}" placeholder="Kariger chunein (Khali Enter = Save)" autocomplete="off"></div>
            <div class="if-row"><label>2. Stage / Saree :</label><input id="jw-fo-stg" value="${IF.esc(s.foSelSareeText || '')}" placeholder="Stage chunein ya Saree likhein..." autocomplete="off"></div>
            <div class="if-row"><label>3. Pcs :</label><div style="display:flex; gap:8px;"><input id="jw-fo-qty" type="number" min="1" placeholder="0" style="flex:1;"><button type="button" class="if-btn-gold" onclick="IF.jwAddFoRow()">+ Add [Enter]</button></div></div>
            <div class="table-responsive" style="max-height:200px; overflow-y:auto; margin-top:8px;">
                <table class="if-tbl"><thead><tr><th>#</th><th>Kariger</th><th>Saree &amp; Trail</th><th style="text-align:right;">Pcs</th><th></th></tr></thead><tbody>
                ${s.foBatch.length ? s.foBatch.map((it, i) => `<tr><td>${i + 1}</td><td><strong>${IF.esc(it.maker)}</strong></td><td>${IF.esc(it.saree)}<br><small>${IF.esc(E().formatTrail(it.doneStages, it.bucket))}</small></td><td style="text-align:right;"><strong>${it.qty} Pc</strong></td><td><button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.jwDelFoRow(${i})">✕</button></td></tr>`).join('') : `<tr><td colspan="5" style="text-align:center; padding:12px; color:var(--if-muted);">Batch khali hai</td></tr>`}
                </tbody></table>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; flex-wrap:wrap; gap:8px;">
                <strong style="color:var(--if-primary);">Total Finished: ${totPcs} Pcs</strong>
                <div style="display:flex; gap:8px;"><button type="button" class="if-btn" onclick="IF.jwCommitFo(true)">🖨️ Save &amp; Print</button><button type="button" class="if-btn-gold" onclick="IF.jwAskFoAccept()">💾 Save [Ctrl+Enter]</button></div>
            </div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Save?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" onclick="IF.jwCommitFo(true)">Print (P)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>`;

        IF.renderShell('<h2>Final Out — Finished Entry</h2>', left, '[Enter] Agla Box · Khali Kariger Enter = Save · [Ctrl+Enter] Save · [Esc] Menu');
        IF.onCustomFieldEnter = (id) => { if (id === 'jw-fo-qty') { IF.jwAddFoRow(); return true; } return false; };

        IF.bindFormControls({
            focusOrder: ['jw-fo-date', 'jw-fo-note', 'jw-fo-kar', 'jw-fo-stg', 'jw-fo-qty'],
            sideBindings: {
                'jw-fo-kar': {
                    title: s.foBatch.length ? '1. Kariger (Khali Enter = Save)' : '1. List of Karigers', noAutoHighlight: s.foBatch.length > 0,
                    getItems: (q) => getFoKarigerList(allBatches, q),
                    onPick: (it) => { s.foMeta.date = document.getElementById('jw-fo-date')?.value || s.foMeta.date; s.foMeta.note = document.getElementById('jw-fo-note')?.value || s.foMeta.note; s.foSelMaker = it.maker; s.foSelBatchKey = null; s.foSelSareeText = ''; document.getElementById('jw-fo-kar').value = it.maker; document.getElementById('jw-fo-stg').value = ''; IF.focusField('jw-fo-stg'); },
                    onEmptyEnter: () => { if (s.foBatch.length) IF.jwAskFoAccept(); }
                },
                'jw-fo-stg': {
                    title: s.foSelMaker ? `2. ${s.foSelMaker} ke Stages` : '2. Stage / Saree Batches', noAutoHighlight: false,
                    getItems: (q) => getFoStageList(allBatches, E().normText(document.getElementById('jw-fo-kar')?.value || s.foSelMaker || ''), q),
                    onPick: (it) => { s.foSelBatchKey = it.key || null; s.foSelSareeText = it.saree; document.getElementById('jw-fo-stg').value = it.key ? `${it.saree} — ${it.availPcs} Pc` : it.saree; if (it.availPcs > 0) document.getElementById('jw-fo-qty').value = it.availPcs; IF.focusField('jw-fo-qty'); }
                }
            },
            defaultSide: () => IF.renderSide('Finished Batch', `${s.foBatch.length} Items`, s.foBatch.map((x) => ({ label: `${x.maker} · ${x.saree}`, meta: `${x.qty} Pc` })), false),
            onFinishForm: () => IF.jwAskFoAccept()
        });
        document.getElementById('jw-fo-stg')?.addEventListener('input', (e) => { s.foSelBatchKey = null; s.foSelSareeText = e.target.value; });
        document.getElementById('jw-fo-kar')?.addEventListener('input', (e) => { s.foSelMaker = E().normText(e.target.value) || null; s.foSelBatchKey = null; });
        IF.focusField(focusTarget);
    }

    IF.jwAddFoRow = () => {
        s.foMeta.date = document.getElementById('jw-fo-date')?.value || s.foMeta.date;
        s.foMeta.note = document.getElementById('jw-fo-note')?.value || s.foMeta.note;
        const allBatches = getSnap().godamBatches.filter((b) => b.bucket === 'unfinished' && b.pcs > 0);
        const batch = s.foSelBatchKey ? allBatches.find((b) => b.key === s.foSelBatchKey) : null;
        const maker = batch ? batch.maker : E().normText(document.getElementById('jw-fo-kar')?.value || s.foSelMaker || '');
        const saree = batch ? batch.saree : E().normText(document.getElementById('jw-fo-stg')?.value || s.foSelSareeText || '');
        const qty = E().safeInt(document.getElementById('jw-fo-qty')?.value);
        if (!maker) { IF.toast('⚠️ Kariger chunein!'); return IF.focusField('jw-fo-kar'); }
        if (!saree) { IF.toast('⚠️ Saree chunein!'); return IF.focusField('jw-fo-stg'); }
        if (qty <= 0) { IF.toast('⚠️ Sahi Pcs daalein!'); return IF.focusField('jw-fo-qty'); }
        s.foBatch.push({ batchKey: batch ? batch.key : `manual_${maker}_${saree}`, saree, maker, karkhanaId: batch ? batch.karkhanaId : 'k_main', doneStages: batch ? [...batch.doneStages] : [], bucket: batch ? batch.bucket : 'unfinished', qty });
        s.foSelMaker = null; s.foSelBatchKey = null; s.foSelSareeText = '';
        renderFinalOutEntry('jw-fo-kar');
    };
    IF.jwDelFoRow = (i) => { s.foBatch.splice(i, 1); renderFinalOutEntry('jw-fo-kar'); };
    IF.jwAskFoAccept = () => {
        if (!s.foBatch.length) return IF.toast('⚠️ Batch khali hai!');
        if (s.isBusy) return;
        IF.askAccept(() => IF.jwCommitFo(false), () => IF.focusField('jw-fo-kar'), `Save Finished Stock (${s.foBatch.reduce((a, b) => a + E().safeInt(b.qty), 0)} Pcs)?`);
    };
    IF.jwCommitFo = async (doPrint = false) => {
        if (s.isBusy || !s.foBatch.length) return;
        const acc = document.getElementById('if-accept-box'); if (acc) acc.style.display = 'none';
        s.isBusy = true;
        try {
            const payload = await E().commitFinalOutBatch({ date: document.getElementById('jw-fo-date')?.value || s.foMeta.date, note: document.getElementById('jw-fo-note')?.value || s.foMeta.note, batch: s.foBatch });
            s.foBatch = []; s.foSelMaker = null; s.foSelBatchKey = null; s.foSelSareeText = '';
            IF.toast('✅ Finished Stock Save Ho Gaya!');
            if (doPrint) E().printBatchChallan(payload);
            renderFinalOutEntry('jw-fo-kar');
        } catch (err) { IF.toast(`❌ ${err?.message || 'Save fail'}`); }
        finally { s.isBusy = false; }
    };

    function renderFinalOutReg() {
        IF.screen = 'jw-final-out-reg';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => { if (s.editFoId) { s.editFoId = null; renderFinalOutReg(); return; } openFinalOutMenu(); };
        const allHist = E().safeArr(E().getStoreSync(E().KEYS.DUKAN_HIST_KEY)).slice().sort((a, b) => E().safeNum(b.timestamp, 0) - E().safeNum(a.timestamp, 0));
        const q = s.foRegSearch.trim().toLowerCase();
        const flt = allHist.filter((d) => {
            const iso = E().toIso(d.date);
            if (s.foRegFrom && (!iso || iso < s.foRegFrom)) return false;
            if (s.foRegTo && (!iso || iso > s.foRegTo)) return false;
            return !q || `${d.sareeName || ''} ${d.karigerName || ''} ${d.note || ''}`.toLowerCase().includes(q);
        });
        const pg = IF.paginate(flt, s.foRegPage, 25);
        s.foRegPage = pg.page;
        if (s.foRegNav >= pg.rows.length) s.foRegNav = Math.max(0, pg.rows.length - 1);

        let editBox = '';
        if (s.editFoId) {
            const t = allHist.find((x) => String(x.id) === String(s.editFoId));
            if (t) {
                editBox = `<div style="background:var(--if-cream); border:1.5px solid var(--if-gold); border-radius:8px; padding:10px 12px; margin-bottom:10px;"><strong>Edit: ${IF.esc(t.sareeName)}</strong><div style="display:grid; grid-template-columns:135px 1fr 90px auto auto; gap:8px; margin-top:8px;"><input id="jw-efo-date" type="date" value="${IF.esc(E().toIso(t.date) || IF.today())}"><input id="jw-efo-note" value="${IF.esc(t.note || '')}"><input id="jw-efo-pcs" type="number" min="1" value="${E().safeInt(t.pcs)}"><button type="button" class="if-btn-gold" onclick="IF.jwSaveFoEdit('${IF.esc(t.id)}')">Save</button><button type="button" class="if-btn" onclick="IF.jwCancelFoEdit()">Cancel</button></div></div>`;
            }
        }

        IF.jwSetFoPage = (p) => { s.foRegPage = p; s.foRegNav = 0; renderFinalOutReg(); };
        IF.jwEditFo = (id) => { s.editFoId = id; renderFinalOutReg(); };
        IF.jwCancelFoEdit = () => { s.editFoId = null; renderFinalOutReg(); };
        IF.jwSaveFoEdit = async (id) => {
            if (s.isBusy) return; s.isBusy = true;
            try { await E().saveFinalOutEdit(id, document.getElementById('jw-efo-date')?.value, document.getElementById('jw-efo-note')?.value, document.getElementById('jw-efo-pcs')?.value); s.editFoId = null; IF.toast('✅ Updated!'); renderFinalOutReg(); }
            catch (err) { IF.toast(`❌ ${err?.message || 'Fail'}`); } finally { s.isBusy = false; }
        };
        IF.jwDelFo = (id) => IF.askAccept(async () => {
            if (s.isBusy) return; s.isBusy = true;
            try { await E().deleteFinalOutEntry(id); s.editFoId = null; IF.toast('🗑️ Deleted!'); renderFinalOutReg(); }
            catch (err) { IF.toast(`❌ ${err?.message || 'Fail'}`); } finally { s.isBusy = false; }
        }, null, '🗑️ Delete karein?');
        IF.jwPrintFo = (id) => { const d = allHist.find((x) => String(x.id) === String(id)); if (d) E().printBatchChallan({ title: 'FINAL OUT SLIP', party: d.note || 'Godam Finished', date: d.date, items: [{ maker: d.karigerName || '-', saree: d.sareeName || 'Saree', trail: d.note || '-', qty: E().safeInt(d.pcs) }] }); };
        IF.jwApplyFoDates = () => { s.foRegFrom = document.getElementById('jw-foreg-from')?.value || ''; s.foRegTo = document.getElementById('jw-foreg-to')?.value || ''; s.foRegPage = 1; renderFinalOutReg(); };
        IF.jwClearFoDates = () => { s.foRegFrom = ''; s.foRegTo = ''; s.foRegPage = 1; renderFinalOutReg(); };

        IF.renderShell(`<h2>Final Out Register (${allHist.length})</h2>`, `
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                <input id="jw-foreg-q" value="${IF.esc(s.foRegSearch)}" placeholder="🔍 Search Saree / Kariger..." style="flex:1; min-width:160px;" autocomplete="off">
                <input id="jw-foreg-from" type="date" value="${IF.esc(s.foRegFrom)}" onchange="IF.jwApplyFoDates()" style="width:135px;">
                <input id="jw-foreg-to" type="date" value="${IF.esc(s.foRegTo)}" onchange="IF.jwApplyFoDates()" style="width:135px;">
                ${(s.foRegFrom || s.foRegTo) ? `<button type="button" class="if-btn" onclick="IF.jwClearFoDates()">All</button>` : ''}
            </div>
            ${editBox}
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Tarikh</th><th>Saree / Kariger</th><th>Remark</th><th style="text-align:right;">Pcs</th><th style="text-align:right;">Action</th></tr></thead><tbody>
                ${pg.rows.length ? pg.rows.map((d, i) => `<tr class="if-nav-row ${i === s.foRegNav ? 'active' : ''}" onclick="IF.jwEditFo('${IF.esc(d.id)}')"><td>${IF.fmtDate(d.date)}</td><td><strong>${IF.esc(d.sareeName)}</strong><br><small>${IF.esc(d.karigerName || '-')}</small></td><td>${IF.esc(d.note || '-')}</td><td style="text-align:right;"><strong>${E().safeInt(d.pcs)} Pc</strong></td><td style="white-space:nowrap; text-align:right;"><button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation();IF.jwPrintFo('${IF.esc(d.id)}')">Print</button> <button type="button" class="if-btn-del" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation();IF.jwDelFo('${IF.esc(d.id)}')">Del</button></td></tr>`).join('') : `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--if-muted);">Koi entry nahi</td></tr>`}
            </tbody></table></div>
            ${IF.pagerHTML(pg, 'IF.jwSetFoPage')}
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `, '[↑ ↓] Row · [Enter] Edit · [Esc] Menu');

        const qEl = document.getElementById('jw-foreg-q');
        if (qEl && !s.editFoId) { qEl.addEventListener('input', () => { s.foRegSearch = qEl.value; s.foRegPage = 1; renderFinalOutReg(); }); qEl.focus(); qEl.setSelectionRange(qEl.value.length, qEl.value.length); }
        IF.bindFormControls({
            focusOrder: s.editFoId ? ['jw-efo-date', 'jw-efo-note', 'jw-efo-pcs'] : [],
            listNav: s.editFoId ? null : { selector: 'tbody .if-nav-row', searchId: 'jw-foreg-q', getIdx: () => s.foRegNav, setIdx: (i) => { s.foRegNav = i; }, onEnter: (i) => { if (pg.rows[i]) IF.jwEditFo(pg.rows[i].id); } },
            onFinishForm: s.editFoId ? () => IF.jwSaveFoEdit(s.editFoId) : null
        });
    }

    /* ========================================================================
       2. TALLY BILLS & HISAB (AGST REF + ON ACCOUNT + ADJUST + JOBWORK LINK)
    ======================================================================== */
    function openBillsMenu() {
        const snap = getSnap();
        IF.screen = 'jw-bills-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => JW.renderGateway?.();

        const bills = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY));
        let totAmt = 0, totBaki = 0, pendCnt = 0, paidCnt = 0;
        bills.forEach((b) => {
            const bk = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
            totAmt += E().safeNum(b.billAmt); totBaki += bk;
            if (bk > 0) pendCnt++; else paidCnt++;
        });
        let totOnAccUnadj = 0, totCashOut = 0, onAccWorkers = 0;
        snap.workers.forEach((w) => {
            const l = E().getWorkerLedger(w.id);
            totOnAccUnadj += l.onAccountUnadj;
            totCashOut += l.totalCashPaid;
            if (l.onAccountUnadj > 0.01) onAccWorkers++;
        });

        const opts = [
            { label: '1. New Bill (Chadhana + JobWork Link)', meta: 'Create Bill', fn: () => { s.billSelWorkerId = null; s.billLinkedSet = new Set(); s.billUptoDate = ''; s.billPcsManual = false; openBillNew(); } },
            { label: '2. Payment Entry (Agst Ref / On Account)', meta: 'Cash / UPI / Bank', fn: () => { s.payWorkerId = null; s.payType = 'agst_ref'; openPaymentEntry(); } },
            { label: '3. Adjust On-Account ➔ Pending Bills', meta: `${onAccWorkers} Workers (₹${totOnAccUnadj.toFixed(0)})`, fn: () => { s.adjWorkerId = null; openAdjustOnAccount(); } },
            { label: '4. Worker Tally Ledger (Khata)', meta: `${snap.workers.length} Workers`, fn: () => { s.ledBackToWorker = false; s.ledWorkerId = null; s.ledTab = 'bills'; openWorkerLedger(); } },
            { label: '5. Pending Bills', meta: `${pendCnt} Bills`, fn: () => { s.billListMode = 'pending'; s.billSearch = ''; s.billPage = 1; s.billNav = 0; openBillsList(); } },
            { label: '6. Paid Bills', meta: `${paidCnt} Bills`, fn: () => { s.billListMode = 'paid'; s.billSearch = ''; s.billPage = 1; s.billNav = 0; openBillsList(); } }
        ];
        if (s.billMenuIdx < 0 || s.billMenuIdx >= opts.length) s.billMenuIdx = 0;
        IF.jwRunBillMenu = (i) => { s.billMenuIdx = i; opts[i]?.fn(); };

        const left = `
            <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:14px;">
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:9px; text-align:center;"><small>Kul Bills</small><div style="font-weight:800;">₹${totAmt.toFixed(0)}</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:9px; text-align:center;"><small>Kul Paid</small><div style="font-weight:800;">₹${totCashOut.toFixed(0)}</div></div>
                <div style="background:var(--if-gold-bg); border:1px solid var(--if-gold); border-radius:8px; padding:9px; text-align:center;"><small>On-Acc Advance</small><div style="font-weight:800;">₹${totOnAccUnadj.toFixed(0)}</div></div>
                <div style="background:var(--if-primary); color:#fff; border-radius:8px; padding:9px; text-align:center;"><small>Bills Baki</small><div style="font-weight:800;">₹${totBaki.toFixed(0)}</div></div>
            </div>
            ${opts.map((o, i) => `<button type="button" class="if-choice-btn ${i === s.billMenuIdx ? 'active' : ''}" onclick="IF.jwRunBillMenu(${i})"><span>${o.label}</span><span class="if-cnt-pill">${IF.esc(o.meta)}</span></button>`).join('')}
        `;

        IF.renderShell('<h2>Bills &amp; Tally Hisab</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [Esc] JobWork Hub');
        IF.renderSide('Tally Hisab', `${bills.length} Bills`, [
            { label: 'Pending Bills Baki', meta: `₹ ${totBaki.toFixed(2)}`, active: true },
            { label: 'On-Account Unadjusted', meta: `₹ ${totOnAccUnadj.toFixed(2)}` },
            { label: 'Net Dena Baki', meta: `₹ ${(totBaki - totOnAccUnadj).toFixed(2)}` }
        ], false);
        IF.bindFormControls({ listNav: { selector: '#if-left .if-choice-btn', getIdx: () => s.billMenuIdx, setIdx: (i) => { s.billMenuIdx = i; }, onEnter: (i) => IF.jwRunBillMenu(i) } });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.billMenuIdx]?.focus(), 20);
    }

    function openBillNew() {
        const snap = getSnap();
        IF.screen = 'jw-bills-new';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsMenu();

        const selW = s.billSelWorkerId ? snap.workers.find((w) => w.id === s.billSelWorkerId) : null;
        const ledger = selW ? E().getWorkerLedger(selW.id) : null;
        const unbilledIns = selW ? E().getUnbilledWorkerIns(selW.id) : [];

        const renderLinkedBox = () => {
            const box = document.getElementById('jw-b-linkbox');
            if (!box) return;
            if (!selW) { box.innerHTML = ''; return; }
            let selPcs = 0, selCnt = 0;
            unbilledIns.forEach((u) => { if (s.billLinkedSet.has(u.uid)) { selPcs += u.pcs; selCnt++; } });
            if (!s.billPcsManual) { const pEl = document.getElementById('jw-b-pcs'); if (pEl && selPcs > 0) pEl.value = selPcs; }

            box.innerHTML = `
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:9px; padding:10px 12px; margin-top:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                        <strong style="color:var(--if-primary);">📋 Unbilled Aai Entries (${selCnt}/${unbilledIns.length} Selected · ${selPcs} Pc)</strong>
                        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                            <small>Upto:</small>
                            <input id="jw-b-upto" type="date" value="${IF.esc(s.billUptoDate)}" style="width:132px; padding:4px 6px;">
                            <button type="button" class="if-btn" style="padding:4px 8px;" onclick="IF.jwBillSelUpto()">Tick Upto Date</button>
                            <button type="button" class="if-btn" style="padding:4px 8px;" onclick="IF.jwBillSelAll(true)">All</button>
                            <button type="button" class="if-btn" style="padding:4px 8px;" onclick="IF.jwBillSelAll(false)">Clear</button>
                        </div>
                    </div>
                    <div style="max-height:170px; overflow-y:auto;">
                        ${unbilledIns.length ? unbilledIns.map((u) => `
                            <label style="display:flex; justify-content:space-between; align-items:center; padding:5px 6px; border-bottom:1px solid var(--if-border); cursor:pointer; font-size:12px;">
                                <span><input type="checkbox" ${s.billLinkedSet.has(u.uid) ? 'checked' : ''} onchange="IF.jwToggleBillIn('${IF.esc(u.uid)}', this.checked)"> <strong>${IF.esc(u.jwNo)}</strong> · ${IF.fmtDate(u.date)} · <small>${IF.esc(u.summary)}</small></span>
                                <strong>${u.pcs} Pc</strong>
                            </label>`).join('') : `<div style="font-size:12px; color:var(--if-muted); padding:6px;">Sabhi IN entries pehle se billed hain (phir bhi manual bill bana sakte hain).</div>`}
                    </div>
                </div>`;
        };

        IF.jwToggleBillIn = (uid, chk) => { if (chk) s.billLinkedSet.add(uid); else s.billLinkedSet.delete(uid); renderLinkedBox(); };
        IF.jwBillSelAll = (all) => { s.billLinkedSet = new Set(all ? unbilledIns.map((u) => u.uid) : []); renderLinkedBox(); };
        IF.jwBillSelUpto = () => {
            const dt = document.getElementById('jw-b-upto')?.value || '';
            s.billUptoDate = dt;
            if (!dt) return IF.toast('⚠️ Upto Date chunein!');
            s.billLinkedSet = new Set(unbilledIns.filter((u) => !u.date || u.date <= dt).map((u) => u.uid));
            renderLinkedBox();
        };
        IF.jwFillMaxAdj = () => {
            if (!ledger) return;
            const amt = E().safeNum(document.getElementById('jw-b-amt')?.value);
            const maxAdj = amt > 0 ? Math.min(ledger.onAccountUnadj, amt) : ledger.onAccountUnadj;
            const el = document.getElementById('jw-b-adj'); if (el) el.value = maxAdj.toFixed(2);
        };

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-b-date" type="date" value="${IF.today()}"></div>
            <div class="if-row"><label>Job Worker * :</label><input id="jw-b-wrk" value="${IF.esc(selW?.name || '')}" placeholder="Side List se chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Bill No. :</label><input id="jw-b-no" placeholder="e.g. 101"></div>
            <div class="if-row"><label>Saree Pcs :</label><input id="jw-b-pcs" type="number" min="0" placeholder="0" oninput="IF.jwMarkManualPcs()"></div>
            <div class="if-row"><label>Total Bill (₹) * :</label><input id="jw-b-amt" type="number" step="0.01" placeholder="0.00"></div>
            ${ledger && ledger.onAccountUnadj > 0 ? `
                <div class="if-row">
                    <label style="color:var(--if-primary);">On-Acc Adj (₹) :</label>
                    <div style="display:flex; gap:8px; align-items:center;">
                        <input id="jw-b-adj" type="number" step="0.01" value="0" style="flex:1;">
                        <button type="button" class="if-btn" onclick="IF.jwFillMaxAdj()">Max ₹${ledger.onAccountUnadj.toFixed(0)}</button>
                    </div>
                </div>` : ''}
            <div class="if-row"><label>Paid Now (₹) :</label><input id="jw-b-paid" type="number" step="0.01" value="0"></div>
            <div class="if-row"><label>Pay Mode :</label><select id="jw-b-mode"><option>Cash</option><option>UPI / Online</option><option>Bank Transfer</option></select></div>
            <div class="if-row"><label>Note :</label><input id="jw-b-note" placeholder="2-3 Mahine ka Bill..."></div>
            <div id="jw-b-linkbox"></div>
            <div style="text-align:right; margin-top:12px;"><button type="button" class="if-btn-gold" onclick="IF.jwAskSaveBill()">💾 Save Bill [Ctrl+Enter]</button></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Save Bill?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.jwMarkManualPcs = () => { s.billPcsManual = true; };
        IF.jwAskSaveBill = () => {
            if (s.isBusy) return;
            if (!s.billSelWorkerId) { IF.toast('⚠️ Job Worker chunein!'); return IF.focusField('jw-b-wrk'); }
            const amt = E().safeNum(document.getElementById('jw-b-amt')?.value);
            if (amt <= 0) { IF.toast('⚠️ Bill Amount bharein!'); return IF.focusField('jw-b-amt'); }
            IF.askAccept(async () => {
                if (s.isBusy) return; s.isBusy = true;
                try {
                    const linkedRows = unbilledIns.filter((u) => s.billLinkedSet.has(u.uid));
                    const linkedJwNos = Array.from(new Set(linkedRows.map((u) => u.jwNo).filter(Boolean)));
                    const linkedPcs = linkedRows.reduce((a, u) => a + u.pcs, 0);
                    const isPaid = await E().saveNewBill({
                        date: document.getElementById('jw-b-date')?.value,
                        workerId: s.billSelWorkerId,
                        billNo: document.getElementById('jw-b-no')?.value,
                        pcs: document.getElementById('jw-b-pcs')?.value,
                        amt,
                        paidNow: Math.max(0, E().safeNum(document.getElementById('jw-b-paid')?.value)),
                        adjOnAccountAmt: Math.max(0, E().safeNum(document.getElementById('jw-b-adj')?.value)),
                        mode: document.getElementById('jw-b-mode')?.value,
                        note: document.getElementById('jw-b-note')?.value,
                        linkedInIds: linkedRows.map((u) => u.uid),
                        linkedJwNos, linkedPcs
                    });
                    IF.toast(isPaid ? '✅ Bill Full Paid / Settled!' : '✅ Pending Bill Save Ho Gaya!');
                    openBillsMenu();
                } catch (err) { IF.toast(`❌ ${err?.message || 'Save fail'}`); }
                finally { s.isBusy = false; }
            }, () => IF.focusField('jw-b-wrk'), 'Save New JobWork Bill?');
        };

        IF.renderShell('<h2>New JobWork Bill (With JobWork Link)</h2>', left, '[Enter] Agla Box · [Ctrl+Enter] Save · [Esc] Bills Menu');
        renderLinkedBox();

        IF.bindFormControls({
            focusOrder: ['jw-b-date', 'jw-b-wrk', 'jw-b-no', 'jw-b-pcs', 'jw-b-amt', ...(ledger?.onAccountUnadj > 0 ? ['jw-b-adj'] : []), 'jw-b-paid', 'jw-b-mode', 'jw-b-note'],
            sideBindings: {
                'jw-b-wrk': {
                    title: `Job Workers (${snap.workers.length})`,
                    getItems: (q) => snap.workers.filter((w) => !q || `${w.name} ${E().grpLabel(w.group)}`.toLowerCase().includes(q.toLowerCase())).map((w) => ({ id: w.id, label: w.name, meta: E().grpLabel(w.group), active: w.id === s.billSelWorkerId })),
                    onPick: (it) => { s.billSelWorkerId = it.id; s.billLinkedSet = new Set(); s.billPcsManual = false; openBillNew(); }
                }
            },
            onFinishForm: () => IF.jwAskSaveBill()
        });
        IF.focusField(selW ? 'jw-b-no' : 'jw-b-wrk');
    }

    function openPaymentEntry() {
        const snap = getSnap();
        IF.screen = 'jw-pay-entry';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsMenu();

        const selW = s.payWorkerId ? snap.workers.find((w) => w.id === s.payWorkerId) : null;
        const ledger = selW ? E().getWorkerLedger(selW.id) : null;
        const pendBills = ledger ? ledger.bills.filter((b) => E().safeNum(b.billAmt) - E().safeNum(b.paidAmt) > 0.01) : [];

        IF.jwSetPayType = (t) => { s.payType = t; openPaymentEntry(); };
        IF.jwPayFillFull = (bId, baki) => { const el = document.getElementById(`jw-pa-${bId}`); if (el) el.value = baki.toFixed(2); };
        IF.jwAskSavePay = () => {
            if (s.isBusy || !selW) return IF.toast('⚠️ Job Worker chunein!');
            IF.askAccept(async () => {
                if (s.isBusy) return; s.isBusy = true;
                try {
                    const allocations = pendBills.map((b) => ({ billId: b.id, amount: E().safeNum(document.getElementById(`jw-pa-${b.id}`)?.value) }));
                    await E().saveTallyPayment({
                        workerId: selW.id,
                        date: document.getElementById('jw-p-date')?.value,
                        payType: s.payType,
                        mode: document.getElementById('jw-p-mode')?.value,
                        note: document.getElementById('jw-p-note')?.value,
                        allocations,
                        onAccountAmt: E().safeNum(document.getElementById('jw-p-onacc')?.value)
                    });
                    IF.toast(s.payType === 'on_account' ? '✅ On Account Payment Save Ho Gaya!' : '✅ Agst Ref Payment Save Ho Gaya!');
                    openBillsMenu();
                } catch (err) { IF.toast(`❌ ${err?.message || 'Save fail'}`); }
                finally { s.isBusy = false; }
            }, null, `Save ${s.payType === 'on_account' ? 'On Account' : 'Against Bill'} Payment?`);
        };

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-p-date" type="date" value="${IF.today()}"></div>
            <div class="if-row"><label>Job Worker * :</label><input id="jw-p-wrk" value="${IF.esc(selW?.name || '')}" placeholder="Side List se chunein..." autocomplete="off"></div>
            <div class="if-row">
                <label>Method (Tally) :</label>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-tab ${s.payType === 'agst_ref' ? 'active' : ''}" onclick="IF.jwSetPayType('agst_ref')">Agst Ref (Against Bill)</button>
                    <button type="button" class="if-tab ${s.payType === 'on_account' ? 'active' : ''}" onclick="IF.jwSetPayType('on_account')">On Account (Advance)</button>
                </div>
            </div>
            <div class="if-row"><label>Pay Mode :</label><select id="jw-p-mode"><option>Cash</option><option>UPI / Online</option><option>Bank Transfer</option></select></div>
            <div class="if-row"><label>Note :</label><input id="jw-p-note" placeholder="Kharchi / Payment detail..."></div>

            ${selW ? (s.payType === 'on_account' ? `
                <div class="if-sec">On Account / Bina Bill Payment</div>
                <div class="if-row"><label>Amount (₹) * :</label><input id="jw-p-onacc" type="number" step="0.01" placeholder="0.00"></div>
            ` : `
                <div class="if-sec">Pending Bills (Jis Bill ka dena hai usme Amount bharein)</div>
                <div class="table-responsive"><table class="if-tbl">
                    <thead><tr><th>Bill # / Date</th><th style="text-align:right;">Total</th><th style="text-align:right;">Baki</th><th style="width:155px;">Pay Now (₹)</th></tr></thead>
                    <tbody>${pendBills.length ? pendBills.map((b) => {
                        const bk = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                        return `<tr><td><strong>#${IF.esc(b.billNo || '-')}</strong><br><small>${IF.fmtDate(b.date)}</small></td><td style="text-align:right;">₹${E().safeNum(b.billAmt).toFixed(0)}</td><td style="text-align:right;"><strong>₹${bk.toFixed(2)}</strong></td><td><div style="display:flex;gap:4px;"><input id="jw-pa-${IF.esc(b.id)}" type="number" step="0.01" max="${bk}" placeholder="0" style="width:92px;"><button type="button" class="if-btn" style="padding:4px 7px;" onclick="IF.jwPayFillFull('${IF.esc(b.id)}',${bk})">Full</button></div></td></tr>`;
                    }).join('') : `<tr><td colspan="4" style="text-align:center; padding:12px; color:var(--if-muted);">Koi Pending Bill nahi — Advance ke liye "On Account" chunein.</td></tr>`}</tbody>
                </table></div>
            `) : ''}

            <div style="text-align:right; margin-top:12px;"><button type="button" class="if-btn-gold" onclick="IF.jwAskSavePay()">💾 Save Payment [Ctrl+Enter]</button></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Confirm?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell('<h2>Tally Payment Entry (Agst Ref / On Account)</h2>', left, '[Enter] Agla Box · [Ctrl+Enter] Save · [Esc] Bills Menu');
        if (ledger) IF.renderSide(selW.name, 'Ledger Summary', [
            { label: 'Pending Bills', meta: `₹ ${ledger.pendingBillsAmt.toFixed(2)}`, active: true },
            { label: 'On Account (Unadj)', meta: `₹ ${ledger.onAccountUnadj.toFixed(2)}` },
            { label: 'Net Balance', meta: `₹ ${ledger.netClosing.toFixed(2)}` }
        ], false);

        IF.bindFormControls({
            focusOrder: ['jw-p-date', 'jw-p-wrk', 'jw-p-mode', 'jw-p-note', ...(s.payType === 'on_account' ? ['jw-p-onacc'] : pendBills.map((b) => `jw-pa-${b.id}`))],
            sideBindings: {
                'jw-p-wrk': {
                    title: `Job Workers (${snap.workers.length})`,
                    getItems: (q) => snap.workers.filter((w) => !q || w.name.toLowerCase().includes(q.toLowerCase())).map((w) => ({ id: w.id, label: w.name, meta: E().grpLabel(w.group), active: w.id === s.payWorkerId })),
                    onPick: (it) => { s.payWorkerId = it.id; openPaymentEntry(); }
                }
            },
            onFinishForm: () => IF.jwAskSavePay()
        });
        IF.focusField(selW ? (s.payType === 'on_account' ? 'jw-p-onacc' : 'jw-p-mode') : 'jw-p-wrk');
    }

    function openAdjustOnAccount() {
        const snap = getSnap();
        IF.screen = 'jw-adj-onacc';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsMenu();

        const eligibleWorkers = snap.workers.filter((w) => E().getWorkerLedger(w.id).onAccountUnadj > 0.01);
        const selW = s.adjWorkerId ? snap.workers.find((w) => w.id === s.adjWorkerId) : null;
        const ledger = selW ? E().getWorkerLedger(selW.id) : null;
        const pendBills = ledger ? ledger.bills.filter((b) => E().safeNum(b.billAmt) - E().safeNum(b.paidAmt) > 0.01) : [];

        IF.jwAutoFillAdj = () => {
            if (!ledger) return;
            let rem = ledger.onAccountUnadj;
            pendBills.forEach((b) => {
                const bk = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                const take = Math.min(rem, bk);
                rem -= take;
                const el = document.getElementById(`jw-adj-${b.id}`);
                if (el) el.value = take > 0 ? take.toFixed(2) : '';
            });
        };
        IF.jwAskSaveAdj = () => {
            if (s.isBusy || !selW) return IF.toast('⚠️ Worker chunein!');
            IF.askAccept(async () => {
                if (s.isBusy) return; s.isBusy = true;
                try {
                    const allocations = pendBills.map((b) => ({ billId: b.id, amount: E().safeNum(document.getElementById(`jw-adj-${b.id}`)?.value) }));
                    await E().adjustOnAccountToBills({ workerId: selW.id, date: document.getElementById('jw-adj-date')?.value, allocations });
                    IF.toast('✅ On Account Bills ke Against Adjust Ho Gaya!');
                    openBillsMenu();
                } catch (err) { IF.toast(`❌ ${err?.message || 'Adjust fail'}`); }
                finally { s.isBusy = false; }
            }, null, 'On Account Advance ko Pending Bills me Adjust karein?');
        };

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-adj-date" type="date" value="${IF.today()}"></div>
            <div class="if-row"><label>Job Worker * :</label><input id="jw-adj-wrk" value="${IF.esc(selW?.name || '')}" placeholder="Side List se chunein..." autocomplete="off"></div>
            ${selW && ledger ? `
                <div style="background:var(--if-gold-bg); border:1px solid var(--if-gold); border-radius:9px; padding:10px 12px; margin:10px 0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                    <strong>Available On-Account Advance: ₹ ${ledger.onAccountUnadj.toFixed(2)}</strong>
                    ${pendBills.length ? `<button type="button" class="if-btn" onclick="IF.jwAutoFillAdj()">⚡ Auto Adjust Oldest Bills</button>` : ''}
                </div>
                <div class="table-responsive"><table class="if-tbl">
                    <thead><tr><th>Bill # / Date</th><th style="text-align:right;">Baki</th><th style="width:140px;">Adjust (₹)</th></tr></thead>
                    <tbody>${pendBills.length ? pendBills.map((b) => {
                        const bk = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                        return `<tr><td><strong>#${IF.esc(b.billNo || '-')}</strong> (${IF.fmtDate(b.date)})</td><td style="text-align:right;"><strong>₹${bk.toFixed(2)}</strong></td><td><input id="jw-adj-${IF.esc(b.id)}" type="number" step="0.01" max="${bk}" placeholder="0" style="width:120px;"></td></tr>`;
                    }).join('') : `<tr><td colspan="3" style="text-align:center; padding:12px; color:var(--if-muted);">Koi Pending Bill nahi hai. Pehle Bill banayein!</td></tr>`}</tbody>
                </table></div>
                <div style="text-align:right; margin-top:12px;"><button type="button" class="if-btn-gold" onclick="IF.jwAskSaveAdj()">🔄 Confirm Adjust [Ctrl+Enter]</button></div>
            ` : ''}
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Confirm?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell('<h2>Adjust On-Account ➔ Agst Ref Bills</h2>', left, '[Enter] Agla Box · [Ctrl+Enter] Adjust · [Esc] Bills Menu');
        IF.bindFormControls({
            focusOrder: ['jw-adj-date', 'jw-adj-wrk', ...pendBills.map((b) => `jw-adj-${b.id}`)],
            sideBindings: {
                'jw-adj-wrk': {
                    title: `On-Account Workers (${eligibleWorkers.length})`,
                    getItems: (q) => eligibleWorkers.filter((w) => !q || w.name.toLowerCase().includes(q.toLowerCase())).map((w) => ({ id: w.id, label: w.name, meta: `Adv ₹${E().getWorkerLedger(w.id).onAccountUnadj.toFixed(0)}`, active: w.id === s.adjWorkerId })),
                    onPick: (it) => { s.adjWorkerId = it.id; openAdjustOnAccount(); }
                }
            },
            onFinishForm: () => IF.jwAskSaveAdj()
        });
        IF.focusField(selW ? (pendBills[0] ? `jw-adj-${pendBills[0].id}` : 'jw-adj-wrk') : 'jw-adj-wrk');
    }

    function openWorkerLedger() {
        const snap = getSnap();
        IF.screen = 'jw-worker-ledger';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => {
            if (s.ledBackToWorker && s.ledWorkerId) return JW.jumpToWorker?.(s.ledWorkerId);
            if (s.ledWorkerId && !s.ledBackToWorker) { s.ledWorkerId = null; openWorkerLedger(); return; }
            openBillsMenu();
        };

        if (!s.ledWorkerId) {
            const left = `
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:12px;"><strong>Worker Chunein — Tally Khata Dekhne Ke Liye</strong></div>
                <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Worker / Group</th><th style="text-align:right;">Bills Baki</th><th style="text-align:right;">On-Account</th><th style="text-align:right;">Net Closing</th></tr></thead><tbody>
                ${snap.workers.map((w) => {
                    const l = E().getWorkerLedger(w.id);
                    return `<tr class="if-nav-row" onclick="IF.jwOpenLed('${IF.esc(w.id)}')"><td><strong>${IF.esc(w.name)}</strong><br><small>${IF.esc(E().grpLabel(w.group))}</small></td><td style="text-align:right;">₹${l.pendingBillsAmt.toFixed(0)}</td><td style="text-align:right;">₹${l.onAccountUnadj.toFixed(0)}</td><td style="text-align:right;"><strong>${l.netClosing >= 0 ? `₹${l.netClosing.toFixed(0)} Baki` : `₹${Math.abs(l.netClosing).toFixed(0)} Adv`}</strong></td></tr>`;
                }).join('')}
                </tbody></table></div>`;
            IF.jwOpenLed = (id) => { s.ledWorkerId = id; openWorkerLedger(); };
            IF.renderShell('<h2>Worker Tally Ledger</h2>', left, '[Click] Worker Khata Kholein · [Esc] Bills Menu');
            IF.renderSide('Tally Ledger', `${snap.workers.length} Workers`, [], false);
            return;
        }

        const w = snap.workers.find((x) => x.id === s.ledWorkerId);
        if (!w) { s.ledWorkerId = null; return openWorkerLedger(); }
        const l = E().getWorkerLedger(w.id);

        IF.jwLedTab = (t) => { s.ledTab = t; openWorkerLedger(); };
        IF.jwLedNewBill = () => { s.billSelWorkerId = w.id; s.billLinkedSet = new Set(); s.billPcsManual = false; openBillNew(); };
        IF.jwLedNewPay = () => { s.payWorkerId = w.id; s.payType = 'agst_ref'; openPaymentEntry(); };
        IF.jwLedAdj = () => { s.adjWorkerId = w.id; openAdjustOnAccount(); };
        IF.jwDelLedPay = (pId, bId) => IF.askAccept(async () => {
            if (s.isBusy) return; s.isBusy = true;
            try { await E().deleteBillPay(pId, bId); IF.toast('🗑️ Payment Deleted!'); openWorkerLedger(); }
            catch (err) { IF.toast(`❌ ${err?.message || 'Fail'}`); } finally { s.isBusy = false; }
        }, null, '🗑️ Is payment entry ko delete karein?');

        const headL = `<h2>${IF.esc(w.name)} — Tally Khata</h2>
            <button type="button" class="if-tab ${s.ledTab === 'bills' ? 'active' : ''}" onclick="IF.jwLedTab('bills')">Bills (${l.bills.length})</button>
            <button type="button" class="if-tab ${s.ledTab === 'pays' ? 'active' : ''}" onclick="IF.jwLedTab('pays')">Payments &amp; On-Acc (${l.pays.length})</button>`;

        const bodyTable = s.ledTab === 'bills' ? `
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Date / Bill #</th><th>Linked JobWorks</th><th style="text-align:right;">Total</th><th style="text-align:right;">Paid/Adj</th><th style="text-align:right;">Baki</th></tr></thead><tbody>
                ${l.bills.length ? l.bills.slice().reverse().map((b) => {
                    const bk = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                    return `<tr class="if-nav-row" onclick="IF.jwOpenBill('${IF.esc(b.id)}')"><td>${IF.fmtDate(b.date)}<br><strong>#${IF.esc(b.billNo || '-')}</strong></td><td><small>${IF.esc(E().safeArr(b.linkedJwNos).join(', ') || b.note || '-')}</small></td><td style="text-align:right;">₹${E().safeNum(b.billAmt).toFixed(0)}</td><td style="text-align:right;">₹${E().safeNum(b.paidAmt).toFixed(0)}</td><td style="text-align:right;"><strong>${bk > 0 ? `₹${bk.toFixed(0)}` : '✅ Paid'}</strong></td></tr>`;
                }).join('') : `<tr><td colspan="5" style="text-align:center; padding:14px; color:var(--if-muted);">Koi bill nahi hai</td></tr>`}
            </tbody></table></div>` : `
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Tarikh</th><th>Type / Ref</th><th>Mode &amp; Note</th><th style="text-align:right;">Amount</th><th style="text-align:right;">Action</th></tr></thead><tbody>
                ${l.pays.length ? l.pays.slice().reverse().map((p) => {
                    const isOn = p.payType === 'on_account';
                    const unadj = isOn ? Math.max(0, E().safeNum(p.amount) - E().safeNum(p.adjAmt)) : 0;
                    return `<tr><td>${IF.fmtDate(p.date)}</td><td><strong>${isOn ? 'ON ACCOUNT' : `Agst #${IF.esc(p.billNo || '-')}`}</strong>${isOn ? `<br><small>Unadj: ₹${unadj.toFixed(0)}</small>` : ''}</td><td>${IF.esc(p.mode || 'Cash')} · ${IF.esc(p.note || '')}</td><td style="text-align:right;"><strong>₹${E().safeNum(p.amount).toFixed(2)}</strong></td><td style="text-align:right;"><button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.jwDelLedPay('${IF.esc(p.id)}','${IF.esc(p.billId || '')}')">Del</button></td></tr>`;
                }).join('') : `<tr><td colspan="5" style="text-align:center; padding:14px; color:var(--if-muted);">Koi payment nahi</td></tr>`}
            </tbody></table></div>`;

        const left = `
            <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:12px;">
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Kul Bills</small><div style="font-weight:800;">₹${l.totalBills.toFixed(0)}</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Kul Paid</small><div style="font-weight:800;">₹${l.totalCashPaid.toFixed(0)}</div></div>
                <div style="background:var(--if-gold-bg); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>On-Acc Unadj</small><div style="font-weight:800;">₹${l.onAccountUnadj.toFixed(0)}</div></div>
                <div style="background:var(--if-primary); color:#fff; border-radius:8px; padding:8px; text-align:center;"><small>${l.netClosing >= 0 ? 'Net Baki' : 'Net Advance'}</small><div style="font-weight:800;">₹${Math.abs(l.netClosing).toFixed(0)}</div></div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
                <button type="button" class="if-btn-gold" onclick="IF.jwLedNewBill()">+ New Bill</button>
                <button type="button" class="if-btn" onclick="IF.jwLedNewPay()">💸 Payment (Agst / On-Acc)</button>
                ${l.onAccountUnadj > 0 ? `<button type="button" class="if-btn" onclick="IF.jwLedAdj()">🔄 Adjust On-Acc (₹${l.onAccountUnadj.toFixed(0)})</button>` : ''}
            </div>
            ${bodyTable}
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Confirm?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;
        IF.jwOpenBill = (id) => { s.activeBillId = id; openBillDetail(); };
        IF.renderShell(headL, left, '[Click] Bill Detail · [Esc] Back');
        IF.renderSide(w.name, 'Closing', [
            { label: 'Bills Baki', meta: `₹ ${l.pendingBillsAmt.toFixed(2)}` },
            { label: 'On-Account Advance', meta: `₹ ${l.onAccountUnadj.toFixed(2)}` },
            { label: 'Net Balance', meta: `₹ ${l.netClosing.toFixed(2)}`, active: true }
        ], false);
    }

    function openBillsList() {
        const isPend = s.billListMode === 'pending';
        IF.screen = 'jw-bills-list';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsMenu();

        const q = s.billSearch.trim().toLowerCase();
        const bills = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY)).slice().reverse();
        const flt = bills.filter((b) => {
            const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
            if (isPend ? baki <= 0 : baki > 0) return false;
            return !q || `${b.workerName} ${b.billNo} ${b.date} ${E().safeArr(b.linkedJwNos).join(' ')}`.toLowerCase().includes(q);
        });
        const pg = IF.paginate(flt, s.billPage, 25);
        s.billPage = pg.page;
        if (s.billNav >= pg.rows.length) s.billNav = Math.max(0, pg.rows.length - 1);

        const showSide = (b) => {
            if (!b) return IF.renderSide('Bill Info', '0', [], false);
            const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
            IF.renderSide(`Bill #${b.billNo || '-'}`, b.workerName, [
                { label: 'Total Bill', meta: `₹ ${E().safeNum(b.billAmt).toFixed(2)}` },
                { label: 'Paid / Adj', meta: `₹ ${E().safeNum(b.paidAmt).toFixed(2)}` },
                { label: 'Baki', meta: `₹ ${baki.toFixed(2)}`, active: true }
            ], false);
        };

        IF.jwOpenBill = (id) => { s.activeBillId = id; openBillDetail(); };
        IF.jwSetBillPage = (p) => { s.billPage = p; s.billNav = 0; openBillsList(); };

        IF.renderShell(`<h2>${isPend ? 'Pending Bills' : 'Paid Bills'} (${flt.length})</h2>`, `
            <div class="if-row"><label>🔍 Search Bill :</label><input id="jw-bl-q" value="${IF.esc(s.billSearch)}" placeholder="Worker, Bill No, JobWork No..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Date / Bill #</th><th>Worker &amp; JobWorks</th><th style="text-align:right;">Total</th><th style="text-align:right;">Baki</th></tr></thead><tbody id="jw-bl-tb">
                ${pg.rows.length ? pg.rows.map((b, i) => {
                    const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                    return `<tr class="if-nav-row ${i === s.billNav ? 'active' : ''}" onclick="IF.jwOpenBill('${IF.esc(b.id)}')"><td>${IF.fmtDate(b.date)}<br><strong>#${IF.esc(b.billNo || '-')}</strong></td><td><strong>${IF.esc(b.workerName)}</strong><br><small>${IF.esc(E().safeArr(b.linkedJwNos).join(', ') || E().grpLabel(b.workType || 'cutting'))}</small></td><td style="text-align:right;">₹ ${E().safeNum(b.billAmt).toFixed(2)}</td><td style="text-align:right;"><strong>₹ ${baki.toFixed(2)}</strong></td></tr>`;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi bill nahi mila</td></tr>`}
            </tbody></table></div>
            ${IF.pagerHTML(pg, 'IF.jwSetBillPage')}
        `, '[↑ ↓] Bill · [Enter] Detail / Pay · [Esc] Bills Menu');
        showSide(pg.rows[s.billNav]);

        const qEl = document.getElementById('jw-bl-q');
        if (qEl) { qEl.addEventListener('input', () => { s.billSearch = qEl.value; s.billPage = 1; s.billNav = 0; openBillsList(); }); qEl.focus(); qEl.setSelectionRange(qEl.value.length, qEl.value.length); }
        IF.bindFormControls({
            listNav: { selector: '#jw-bl-tb .if-nav-row', searchId: 'jw-bl-q', getIdx: () => s.billNav, setIdx: (i) => { s.billNav = i; }, onHighlight: (i) => showSide(pg.rows[i]), onEnter: (i) => { if (pg.rows[i]) IF.jwOpenBill(pg.rows[i].id); } }
        });
    }

    function openBillDetail() {
        const b = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY)).find((x) => String(x.id) === String(s.activeBillId));
        if (!b) return openBillsList();
        const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
        const allPays = E().safeArr(E().getStoreSync(E().KEYS.PAYS_KEY));
        const directPays = allPays.filter((p) => String(p.billId) === String(b.id));
        const adjLogs = [];
        allPays.forEach((p) => {
            if (p.payType !== 'on_account') return;
            E().safeArr(p.adjRefs).forEach((r) => {
                if (String(r.billId) === String(b.id)) adjLogs.push({ id: r.id, date: r.date, mode: p.mode || 'Cash', note: `On-Account (${IF.fmtDate(p.date)})`, amount: r.amount, isAdj: true });
            });
        });
        const combinedPays = [...directPays, ...adjLogs];
        const jwTxt = E().safeArr(b.linkedJwNos).join(', ');

        IF.screen = 'jw-bill-detail';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => (s.ledWorkerId ? openWorkerLedger() : openBillsList());

        IF.jwPrintBill = () => E().printBillReceipt(b, combinedPays, getSnap().workers.find((w) => String(w.id) === String(b.workerId)) || {});
        IF.jwAskPayBill = () => {
            const amt = E().safeNum(document.getElementById('jw-bp-amt')?.value);
            if (amt <= 0) return IF.toast('⚠️ Sahi Payment Amount daalein!');
            IF.askAccept(async () => {
                if (s.isBusy) return; s.isBusy = true;
                try { await E().saveBillPayment({ billId: b.id, date: document.getElementById('jw-bp-date')?.value, amt, mode: document.getElementById('jw-bp-mode')?.value, note: document.getElementById('jw-bp-note')?.value }); IF.toast('✅ Payment Save Ho Gaya!'); openBillDetail(); }
                catch (err) { IF.toast(`❌ ${err?.message || 'Fail'}`); } finally { s.isBusy = false; }
            }, null, `Save Payment ₹ ${amt.toFixed(2)}?`);
        };
        IF.jwDelPay = (payId) => IF.askAccept(async () => {
            if (s.isBusy) return; s.isBusy = true;
            try { await E().deleteBillPay(payId, b.id); IF.toast('🗑️ Payment Delete Ho Gaya!'); openBillDetail(); }
            catch (err) { IF.toast(`❌ ${err?.message || 'Fail'}`); } finally { s.isBusy = false; }
        }, null, '🗑️ Is payment ko delete karein?');
        IF.jwDelBill = () => IF.askAccept(async () => {
            if (s.isBusy) return; s.isBusy = true;
            try { await E().deleteBill(b.id); IF.toast('🗑️ Bill Delete Ho Gaya!'); s.ledWorkerId ? openWorkerLedger() : openBillsList(); }
            catch (err) { IF.toast(`❌ ${err?.message || 'Fail'}`); } finally { s.isBusy = false; }
        }, null, `🗑️ Bill #${b.billNo || '-'} delete karein?`);

        const headL = `<h2>Bill #${IF.esc(b.billNo || '-')} — ${IF.esc(b.workerName)}</h2>
            <button type="button" class="if-tab" onclick="IF.jwPrintBill()">🖨️ Print A4 Bill</button>
            <button type="button" class="if-btn-del" onclick="IF.jwDelBill()">🗑️ Delete Bill</button>`;

        const left = `
            ${jwTxt ? `<div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px 12px; margin-bottom:10px; font-size:12px;"><strong>Linked JobWorks (${E().safeInt(b.pcs)} Pc):</strong> ${IF.esc(jwTxt)}</div>` : ''}
            ${baki > 0 ? `
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                    <strong style="color:var(--if-primary);">Payment Entry (Agst Ref · Baki: ₹ ${baki.toFixed(2)})</strong>
                    <div class="if-row" style="margin-top:8px;"><label>Tarikh :</label><input id="jw-bp-date" type="date" value="${IF.today()}"></div>
                    <div class="if-row"><label>Amount (₹) :</label><input id="jw-bp-amt" type="number" step="0.01" value="${baki}"></div>
                    <div class="if-row"><label>Mode :</label><select id="jw-bp-mode"><option>Cash</option><option>UPI / Online</option><option>Bank Transfer</option></select></div>
                    <div class="if-row"><label>Note :</label><input id="jw-bp-note" value="Agst Bill #${IF.esc(b.billNo || '')}"></div>
                    <div style="text-align:right;"><button type="button" class="if-btn-gold" onclick="IF.jwAskPayBill()">💾 Save Payment [Ctrl+Enter]</button></div>
                </div>` : ''}
            <div class="if-sec">Payment &amp; On-Account Adjustment Passbook</div>
            <div class="table-responsive"><table class="if-tbl">
                <thead><tr><th>Tarikh</th><th>Mode &amp; Note</th><th style="text-align:right;">Paid / Adj</th><th style="text-align:right;">Action</th></tr></thead>
                <tbody>${combinedPays.length ? combinedPays.map((p) => `<tr><td>${IF.fmtDate(p.date)}</td><td>${IF.esc(p.mode || 'Cash')}${p.isAdj ? ' <b>(On-Acc Adj)</b>' : ''} · ${IF.esc(p.note || '')}</td><td style="text-align:right;"><strong>₹ ${E().safeNum(p.amount).toFixed(2)}</strong></td><td style="text-align:right;">${p.isAdj ? '<small>Auto-Adj</small>' : `<button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.jwDelPay('${IF.esc(p.id)}')">Del</button>`}</td></tr>`).join('') : `<tr><td colspan="4" style="text-align:center; padding:14px; color:var(--if-muted);">Koi payment nahi hai</td></tr>`}</tbody>
            </table></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Confirm?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [Ctrl+Enter] Save Payment · [Esc] Back');
        IF.renderSide(`Bill #${b.billNo || '-'}`, b.workerName, [
            { label: 'Total Bill', meta: `₹ ${E().safeNum(b.billAmt).toFixed(2)}` },
            { label: 'Paid / Adj', meta: `₹ ${E().safeNum(b.paidAmt).toFixed(2)}` },
            { label: 'Baki', meta: `₹ ${baki.toFixed(2)}`, active: true }
        ], false);
        IF.bindFormControls({ focusOrder: baki > 0 ? ['jw-bp-date', 'jw-bp-amt', 'jw-bp-mode', 'jw-bp-note'] : [], onFinishForm: baki > 0 ? () => IF.jwAskPayBill() : null });
        if (baki > 0) IF.focusField('jw-bp-amt');
    }

    JW.openFinalOutMenu = openFinalOutMenu;
    JW.openBillsMenu = openBillsMenu;
    JW.openWorkerLedger = (wId) => { s.ledBackToWorker = true; s.ledWorkerId = wId; s.ledTab = 'bills'; openWorkerLedger(); };

    if (!window._ifJwAccKeyBound) {
        window._ifJwAccKeyBound = true;
        document.addEventListener('keydown', (e) => {
            if (!e || !e.key || IF.screen !== 'jw-final-out') return;
            const acc = document.getElementById('if-accept-box');
            if (acc && acc.style.display === 'flex' && e.key.toLowerCase() === 'p') { e.preventDefault(); e.stopImmediatePropagation(); IF.jwCommitFo(true); }
        }, true);
    }
})();
