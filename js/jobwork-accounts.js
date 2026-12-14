(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const JW = IF._JW = IF._JW || {};
    const E = () => IF._JWE;
    const getSnap = () => IF.getJobWorkState();

    const s = {
        foMenuIdx: 0,
        foBatch: [],
        foMeta: { date: '', note: 'Godam Finished' },
        foSelMaker: null,
        foSelBatchKey: null,
        foSelSareeText: '',
        foRegSearch: '',
        foRegFrom: '',
        foRegTo: '',
        foRegNav: 0,
        editFoId: null,

        billMenuIdx: 0,
        billListMode: 'pending',
        billSearch: '',
        billNav: 0,
        activeBillId: null,
        billSelWorkerId: null,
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
                label: '1. Final Out (WIP ➔ Finished Stock)',
                meta: 'Finished Stock Banega',
                fn: () => {
                    s.foBatch = [];
                    s.foSelMaker = null;
                    s.foSelBatchKey = null;
                    s.foSelSareeText = '';
                    s.foMeta = { date: IF.today(), note: 'Godam Finished' };
                    renderFinalOutEntry();
                }
            },
            {
                label: '2. Final Out Register',
                meta: `${dukanHist.length} Entries · ${totPcs} Pc`,
                fn: () => {
                    s.editFoId = null;
                    s.foRegSearch = '';
                    s.foRegFrom = '';
                    s.foRegTo = '';
                    s.foRegNav = 0;
                    renderFinalOutReg();
                }
            }
        ];
        if (s.foMenuIdx < 0 || s.foMenuIdx >= opts.length) s.foMenuIdx = 0;

        IF.jwRunFoMenu = (i) => { s.foMenuIdx = i; opts[i]?.fn(); };

        IF.renderShell('<h2>Final Out (Finished Stock)</h2>', opts.map((o, i) => `
            <button type="button" class="if-choice-btn ${i === s.foMenuIdx ? 'active' : ''}" onclick="IF.jwRunFoMenu(${i})">
                <span>${o.label}</span>
                <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
            </button>
        `).join(''), '[↑ ↓] Option · [Enter] Kholein · [Esc] JobWork Hub');

        IF.renderSide('Final Out Summary', `${totPcs} Pc Finished`, dukanHist.slice(0, 15).map((d) => ({
            label: `${d.sareeName} (${d.karigerName || '-'})`,
            meta: `${d.pcs} Pc`
        })), false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.foMenuIdx,
                setIdx: (i) => { s.foMenuIdx = i; },
                onEnter: (i) => IF.jwRunFoMenu(i)
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.foMenuIdx]?.focus(), 20);
    }

    function getFoKarigerList(allBatches, query = '') {
        const q = String(query || '').trim().toLowerCase();
        const active = E().buildKarigerPickerList(allBatches, s.foBatch, query).map((k) => ({
            maker: k.maker,
            label: k.maker,
            meta: `${k.stagesCount} Stage · ${k.totalPcs} Pc`
        }));
        const seen = new Set(active.map((x) => x.maker));

        E().safeArr(E().getStoreSync(E().KEYS.KARIGERS_KEY)).forEach((k) => {
            if (!k || !k.name) return;
            const nm = E().normText(k.name);
            if (seen.has(nm)) return;
            if (q && !nm.toLowerCase().includes(q)) return;
            seen.add(nm);
            active.push({ maker: nm, label: nm, meta: '0 Pc (Tally Mode)' });
        });
        return active.slice(0, 70);
    }

    function getFoStageList(allBatches, makerName, query = '') {
        const ql = String(query || '').trim().toLowerCase();
        const list = [];
        const seen = new Set();

        if (makerName) {
            E().buildStagePickerList(allBatches, makerName, s.foBatch)
                .filter((b) => !ql || `${b.saree} ${E().formatTrail(b.doneStages, b.bucket)}`.toLowerCase().includes(ql))
                .forEach((b) => {
                    seen.add(b.saree);
                    list.push({
                        key: b.key,
                        availPcs: b.availPcs,
                        saree: b.saree,
                        doneStages: b.doneStages,
                        label: `${b.saree} [${E().formatTrail(b.doneStages, b.bucket)}]`,
                        meta: `${b.availPcs} Pc`
                    });
                });
        }

        const extraSarees = new Set();
        E().safeArr(E().getStoreSync('if_designs')).forEach((d) => {
            const sn = E().normText(d.sareeName || d.design);
            if (sn) extraSarees.add(sn);
        });
        E().safeArr(E().getStoreSync('if_stock_in')).forEach((st) => {
            const sn = E().normText(st.designName);
            if (sn) extraSarees.add(sn);
        });

        extraSarees.forEach((sn) => {
            if (seen.has(sn)) return;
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

    function renderFinalOutEntry(focusTarget = 'jw-fo-kar') {
        const snap = getSnap();
        const allBatches = snap.godamBatches.filter((b) => b.bucket === 'unfinished' && b.pcs > 0);
        IF.screen = 'jw-final-out';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openFinalOutMenu();

        const totPcs = s.foBatch.reduce((sum, x) => sum + E().safeInt(x.qty), 0);

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-fo-date" type="date" value="${IF.esc(s.foMeta.date || IF.today())}"></div>
            <div class="if-row"><label>Remark / Godam :</label><input id="jw-fo-note" value="${IF.esc(s.foMeta.note || 'Godam Finished')}" placeholder="Godam / Batch note..."></div>

            <div class="if-sec">2-Step Batch Entry (1. Kariger → 2. Stage / Saree → 3. Pcs · 0 Stock par bhi allow)</div>
            <div class="if-row"><label>1. Kariger :</label><input id="jw-fo-kar" value="${IF.esc(s.foSelMaker || '')}" placeholder="Kariger chunein ya likhein (Khali Enter = Save)" autocomplete="off"></div>
            <div class="if-row"><label>2. Stage / Saree :</label><input id="jw-fo-stg" value="${IF.esc(s.foSelSareeText || '')}" placeholder="Stage chunein ya Saree likhein..." autocomplete="off"></div>
            <div class="if-row">
                <label>3. Pcs :</label>
                <div style="display:flex; gap:8px;">
                    <input id="jw-fo-qty" type="number" min="1" placeholder="0" style="flex:1;">
                    <button type="button" class="if-btn-gold" onclick="IF.jwAddFoRow()">+ Add [Enter]</button>
                </div>
            </div>

            <div class="table-responsive" style="max-height:210px; overflow-y:auto; margin-top:8px;">
                <table class="if-tbl">
                    <thead><tr><th>#</th><th>Kariger</th><th>Saree &amp; Trail</th><th style="text-align:right;">Pcs</th><th></th></tr></thead>
                    <tbody>
                        ${s.foBatch.length ? s.foBatch.map((it, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td><strong>${IF.esc(it.maker)}</strong></td>
                                <td>${IF.esc(it.saree)}<br><small>${IF.esc(E().formatTrail(it.doneStages, it.bucket))}</small></td>
                                <td style="text-align:right;"><strong>${it.qty} Pc</strong></td>
                                <td style="text-align:center;"><button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.jwDelFoRow(${i})">✕</button></td>
                            </tr>
                        `).join('') : `<tr><td colspan="5" style="text-align:center; padding:12px; color:var(--if-muted);">Batch khali hai</td></tr>`}
                    </tbody>
                </table>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; flex-wrap:wrap; gap:8px;">
                <strong style="color:var(--if-primary);">Total Finished Batch: ${totPcs} Pcs</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn" onclick="IF.jwCommitFo(true)">🖨️ Save &amp; Print A4</button>
                    <button type="button" class="if-btn-gold" onclick="IF.jwAskFoAccept()">💾 Save Finished [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Convert Batch to Finished Stock (${totPcs} Pcs)?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" onclick="IF.jwCommitFo(true)">Print A4 (P)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell('<h2>Final Out — Finished Entry</h2>', left, '[Enter] Agla Box · Khali Kariger Enter = Save · [Ctrl+Enter] Save · [Esc] Menu');

        IF.onCustomFieldEnter = (id) => {
            if (id === 'jw-fo-qty') { IF.jwAddFoRow(); return true; }
            return false;
        };

        IF.bindFormControls({
            focusOrder: ['jw-fo-date', 'jw-fo-note', 'jw-fo-kar', 'jw-fo-stg', 'jw-fo-qty'],
            sideBindings: {
                'jw-fo-kar': {
                    title: s.foBatch.length ? '1. Kariger (Khali Enter = Save)' : '1. List of Karigers',
                    noAutoHighlight: s.foBatch.length > 0,
                    getItems: (q) => getFoKarigerList(allBatches, q),
                    onPick: (it) => {
                        s.foMeta.date = document.getElementById('jw-fo-date')?.value || s.foMeta.date;
                        s.foMeta.note = document.getElementById('jw-fo-note')?.value || s.foMeta.note;
                        s.foSelMaker = it.maker;
                        s.foSelBatchKey = null;
                        s.foSelSareeText = '';
                        const kEl = document.getElementById('jw-fo-kar');
                        if (kEl) kEl.value = it.maker;
                        const stgEl = document.getElementById('jw-fo-stg');
                        if (stgEl) stgEl.value = '';
                        IF.focusField('jw-fo-stg');
                    },
                    onEmptyEnter: () => { if (s.foBatch.length) IF.jwAskFoAccept(); }
                },
                'jw-fo-stg': {
                    title: s.foSelMaker ? `2. ${s.foSelMaker} ke Stages / Saree` : '2. Stage / Saree Batches',
                    noAutoHighlight: false,
                    getItems: (q) => {
                        const maker = E().normText(document.getElementById('jw-fo-kar')?.value || s.foSelMaker || '');
                        return getFoStageList(allBatches, maker, q);
                    },
                    onPick: (it) => {
                        s.foSelBatchKey = it.key || null;
                        s.foSelSareeText = it.saree;
                        const stgEl = document.getElementById('jw-fo-stg');
                        const qtyEl = document.getElementById('jw-fo-qty');
                        if (stgEl) stgEl.value = it.key ? `${it.saree} — ${it.availPcs} Pc` : it.saree;
                        if (qtyEl && it.availPcs > 0) qtyEl.value = it.availPcs;
                        IF.focusField('jw-fo-qty');
                    }
                }
            },
            defaultSide: () => IF.renderSide('Finished Batch', `${s.foBatch.length} Items`, s.foBatch.map((x) => ({
                label: `${x.maker} · ${x.saree}`,
                meta: `${x.qty} Pc`
            })), false),
            onFinishForm: () => IF.jwAskFoAccept()
        });

        const stgInp = document.getElementById('jw-fo-stg');
        if (stgInp) {
            stgInp.addEventListener('input', () => {
                s.foSelBatchKey = null;
                s.foSelSareeText = stgInp.value;
            });
        }
        const karInp = document.getElementById('jw-fo-kar');
        if (karInp) {
            karInp.addEventListener('input', () => {
                s.foSelMaker = E().normText(karInp.value) || null;
                s.foSelBatchKey = null;
            });
        }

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

        if (!maker) { IF.toast('⚠️ Kariger chunein ya likhein!'); return IF.focusField('jw-fo-kar'); }
        if (!saree) { IF.toast('⚠️ Stage / Saree chunein ya likhein!'); return IF.focusField('jw-fo-stg'); }
        if (qty <= 0) { IF.toast('⚠️ Sahi Pcs (> 0) daalein!'); return IF.focusField('jw-fo-qty'); }

        const avail = batch ? (batch.pcs - E().getBatchUsedQty(s.foBatch, batch.key)) : 0;

        s.foBatch.push({
            batchKey: batch ? batch.key : `manual_${maker}_${saree}`,
            saree,
            maker,
            karkhanaId: batch ? batch.karkhanaId : 'k_main',
            doneStages: batch ? [...batch.doneStages] : [],
            bucket: batch ? batch.bucket : 'unfinished',
            qty
        });
        s.foSelMaker = null;
        s.foSelBatchKey = null;
        s.foSelSareeText = '';

        if (qty > avail) {
            IF.toast(`⚠️ Added (Negative WIP Stock: ${saree} ${avail - qty} Pc hoga)`);
        } else {
            IF.toast(`✅ Added: ${maker} · ${saree} (${qty} Pc)`);
        }
        renderFinalOutEntry('jw-fo-kar');
    };

    IF.jwDelFoRow = (i) => { s.foBatch.splice(i, 1); renderFinalOutEntry('jw-fo-kar'); };

    IF.jwAskFoAccept = () => {
        if (!s.foBatch.length) { IF.toast('⚠️ Batch khali hai!'); return IF.focusField('jw-fo-kar'); }
        if (s.isBusy) return IF.toast('⏳ Save chal raha hai...');
        const totPcs = s.foBatch.reduce((sum, x) => sum + E().safeInt(x.qty), 0);
        IF.askAccept(() => IF.jwCommitFo(false), () => IF.focusField('jw-fo-kar'), `Save Finished Stock (${totPcs} Pcs)?`);
    };

    IF.jwCommitFo = async (doPrint = false) => {
        if (s.isBusy) return;
        const acc = document.getElementById('if-accept-box');
        if (acc) acc.style.display = 'none';
        if (!s.foBatch.length) return IF.toast('⚠️ Batch khali hai!');
        s.isBusy = true;
        try {
            const payload = await E().commitFinalOutBatch({
                date: document.getElementById('jw-fo-date')?.value || s.foMeta.date,
                note: document.getElementById('jw-fo-note')?.value || s.foMeta.note,
                batch: s.foBatch
            });
            s.foBatch = [];
            s.foSelMaker = null;
            s.foSelBatchKey = null;
            s.foSelSareeText = '';
            IF.toast('✅ Finished Stock Me Save Ho Gaya!');
            if (doPrint) E().printBatchChallan(payload);
            renderFinalOutEntry('jw-fo-kar');
        } catch (err) {
            console.error('[jw-acc:commitFo]', err);
            IF.toast(`❌ ${err?.message || 'Save fail'}`);
        } finally {
            s.isBusy = false;
        }
    };

    function renderFinalOutReg() {
        IF.screen = 'jw-final-out-reg';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => {
            if (s.editFoId) { s.editFoId = null; renderFinalOutReg(); return; }
            openFinalOutMenu();
        };

        const allHist = E().safeArr(E().getStoreSync(E().KEYS.DUKAN_HIST_KEY)).slice().sort((a, b) => E().safeNum(b.timestamp, 0) - E().safeNum(a.timestamp, 0));

        const getFiltered = () => {
            const q = s.foRegSearch.trim().toLowerCase();
            return allHist.filter((d) => {
                const iso = E().toIso(d.date);
                if (s.foRegFrom && (!iso || iso < s.foRegFrom)) return false;
                if (s.foRegTo && (!iso || iso > s.foRegTo)) return false;
                if (q && !`${d.sareeName || ''} ${d.karigerName || ''} ${d.note || ''}`.toLowerCase().includes(q)) return false;
                return true;
            });
        };

        const showSide = (d) => {
            if (!d) return IF.renderSide('Final Out Register', '0', [], false);
            IF.renderSide(d.sareeName || '-', `${d.pcs} Pc`, [
                { label: 'Kariger', meta: d.karigerName || '-', active: true },
                { label: 'Tarikh', meta: IF.fmtDate(d.date) },
                { label: 'Remark', meta: d.note || '-' }
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            if (s.foRegNav >= flt.length) s.foRegNav = Math.max(0, flt.length - 1);
            const tb = document.getElementById('jw-foreg-tb');
            if (tb) {
                tb.innerHTML = flt.length ? flt.map((d, i) => `
                    <tr class="if-nav-row ${i === s.foRegNav ? 'active' : ''}" onclick="IF.jwEditFo('${IF.esc(d.id)}')">
                        <td>${IF.fmtDate(d.date)}</td>
                        <td><strong>${IF.esc(d.sareeName)}</strong><br><small>${IF.esc(d.karigerName || '-')}</small></td>
                        <td>${IF.esc(d.note || '-')}</td>
                        <td style="text-align:right;"><strong>${E().safeInt(d.pcs)} Pc</strong></td>
                        <td style="white-space:nowrap; text-align:right;">
                            <button type="button" class="if-btn" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.jwEditFo('${IF.esc(d.id)}')">Edit</button>
                            <button type="button" class="if-btn" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.jwPrintFo('${IF.esc(d.id)}')">Print A4</button>
                            <button type="button" class="if-btn-del" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.jwDelFo('${IF.esc(d.id)}')">Del</button>
                        </td>
                    </tr>
                `).join('') : `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--if-muted);">Koi Final Out entry nahi</td></tr>`;
            }
            showSide(flt[s.foRegNav]);
        };

        let editBox = '';
        if (s.editFoId) {
            const t = allHist.find((x) => String(x.id) === String(s.editFoId));
            if (t) {
                editBox = `
                    <div style="background:var(--if-cream); border:1.5px solid var(--if-gold); border-radius:8px; padding:10px 12px; margin-bottom:10px;">
                        <strong>Edit: ${IF.esc(t.sareeName)} (${IF.esc(t.karigerName || '-')})</strong>
                        <div style="display:grid; grid-template-columns:140px 1fr 90px auto auto; gap:8px; margin-top:8px;">
                            <input id="jw-efo-date" type="date" value="${IF.esc(E().toIso(t.date) || IF.today())}">
                            <input id="jw-efo-note" value="${IF.esc(t.note || '')}">
                            <input id="jw-efo-pcs" type="number" min="1" value="${E().safeInt(t.pcs)}">
                            <button type="button" class="if-btn-gold" onclick="IF.jwSaveFoEdit('${IF.esc(t.id)}')">Save</button>
                            <button type="button" class="if-btn" onclick="IF.jwCancelFoEdit()">Cancel</button>
                        </div>
                    </div>
                `;
            }
        }

        IF.jwEditFo = (id) => { s.editFoId = id; renderFinalOutReg(); };
        IF.jwCancelFoEdit = () => { s.editFoId = null; renderFinalOutReg(); };
        IF.jwSaveFoEdit = async (id) => {
            if (s.isBusy) return IF.toast('⏳ Save chal raha hai...');
            s.isBusy = true;
            try {
                await E().saveFinalOutEdit(id, document.getElementById('jw-efo-date')?.value, document.getElementById('jw-efo-note')?.value, document.getElementById('jw-efo-pcs')?.value);
                s.editFoId = null;
                IF.toast('✅ Final Out Update Ho Gaya!');
                renderFinalOutReg();
            } catch (err) {
                console.error('[jw-acc:saveFoEdit]', err);
                IF.toast(`❌ ${err?.message || 'Update fail'}`);
            } finally {
                s.isBusy = false;
            }
        };
        IF.jwDelFo = (id) => {
            if (s.isBusy) return;
            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    await E().deleteFinalOutEntry(id);
                    s.editFoId = null;
                    IF.toast('🗑️ Entry Delete Ho Gayi!');
                    renderFinalOutReg();
                } catch (err) {
                    console.error('[jw-acc:delFo]', err);
                    IF.toast(`❌ ${err?.message || 'Delete fail'}`);
                } finally {
                    s.isBusy = false;
                }
            }, null, '🗑️ Is Final Out entry ko delete karein? Stock wapas WIP me jayega.');
        };
        IF.jwPrintFo = (id) => {
            const d = allHist.find((x) => String(x.id) === String(id));
            if (!d) return;
            E().printBatchChallan({
                title: 'FINAL OUT (FINISHED SLIP)',
                party: d.note || 'Godam Finished',
                date: d.date,
                items: [{ maker: d.karigerName || '-', saree: d.sareeName || 'Saree', trail: d.note || '-', qty: E().safeInt(d.pcs) }]
            });
        };
        IF.jwApplyFoDates = () => { s.foRegFrom = document.getElementById('jw-foreg-from')?.value || ''; s.foRegTo = document.getElementById('jw-foreg-to')?.value || ''; s.foRegNav = 0; renderFinalOutReg(); };
        IF.jwClearFoDates = () => { s.foRegFrom = ''; s.foRegTo = ''; s.foRegNav = 0; renderFinalOutReg(); };

        IF.renderShell(`<h2>Final Out Register (${allHist.length})</h2>`, `
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                <input id="jw-foreg-q" value="${IF.esc(s.foRegSearch)}" placeholder="🔍 Search Saree / Kariger / Note..." style="flex:1; min-width:180px;" autocomplete="off">
                <input id="jw-foreg-from" type="date" value="${IF.esc(s.foRegFrom)}" onchange="IF.jwApplyFoDates()" style="width:140px;">
                <input id="jw-foreg-to" type="date" value="${IF.esc(s.foRegTo)}" onchange="IF.jwApplyFoDates()" style="width:140px;">
                ${(s.foRegFrom || s.foRegTo) ? `<button type="button" class="if-btn" onclick="IF.jwClearFoDates()">All</button>` : ''}
            </div>
            ${editBox}
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Tarikh</th><th>Saree / Kariger</th><th>Remark</th><th style="text-align:right;">Pcs</th><th style="text-align:right;">Action</th></tr></thead><tbody id="jw-foreg-tb"></tbody></table></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `, '[↑ ↓] Row · [Enter] Edit · [Esc] Menu');
        drawRows();

        const qEl = document.getElementById('jw-foreg-q');
        if (qEl) {
            qEl.addEventListener('input', () => { s.foRegSearch = qEl.value; s.foRegNav = 0; drawRows(); });
            if (!s.editFoId) qEl.focus();
        }
        IF.bindFormControls({
            focusOrder: s.editFoId ? ['jw-efo-date', 'jw-efo-note', 'jw-efo-pcs'] : [],
            listNav: s.editFoId ? null : {
                selector: '#jw-foreg-tb .if-nav-row',
                searchId: 'jw-foreg-q',
                getIdx: () => s.foRegNav,
                setIdx: (i) => { s.foRegNav = i; },
                onHighlight: (i) => showSide(getFiltered()[i]),
                onEnter: (i) => { const d = getFiltered()[i]; if (d) IF.jwEditFo(d.id); }
            },
            onFinishForm: s.editFoId ? () => IF.jwSaveFoEdit(s.editFoId) : null
        });
        if (s.editFoId) IF.focusField('jw-efo-pcs');
    }

    /* ========================================================================
       2. BILLS & HISAB
    ======================================================================== */
    function openBillsMenu() {
        IF.screen = 'jw-bills-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => JW.renderGateway?.();

        const bills = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY));
        let totAmt = 0, totPaid = 0, pendCnt = 0, paidCnt = 0;
        bills.forEach((b) => {
            totAmt += E().safeNum(b.billAmt);
            totPaid += E().safeNum(b.paidAmt);
            if (Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt)) > 0) pendCnt++;
            else paidCnt++;
        });
        const totBaki = Math.max(0, totAmt - totPaid);

        const opts = [
            { label: '1. New Bill (Entry)', meta: 'Create', fn: () => { s.billSelWorkerId = null; openBillNew(); } },
            { label: '2. Pending Bills', meta: `${pendCnt} Bills`, fn: () => { s.billListMode = 'pending'; s.billSearch = ''; s.billNav = 0; openBillsList(); } },
            { label: '3. Paid Bills', meta: `${paidCnt} Bills`, fn: () => { s.billListMode = 'paid'; s.billSearch = ''; s.billNav = 0; openBillsList(); } }
        ];
        if (s.billMenuIdx < 0 || s.billMenuIdx >= opts.length) s.billMenuIdx = 0;

        IF.jwRunBillMenu = (i) => { s.billMenuIdx = i; opts[i]?.fn(); };

        const left = `
            <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:14px;">
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:10px; text-align:center;"><small>Kul Bill</small><div style="font-weight:800;">₹ ${totAmt.toFixed(2)}</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:10px; text-align:center;"><small>Kul Paid</small><div style="font-weight:800;">₹ ${totPaid.toFixed(2)}</div></div>
                <div style="background:var(--if-primary); color:#fff; border-radius:8px; padding:10px; text-align:center;"><small>Dena Baki</small><div style="font-weight:800;">₹ ${totBaki.toFixed(2)}</div></div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === s.billMenuIdx ? 'active' : ''}" onclick="IF.jwRunBillMenu(${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.renderShell('<h2>Bills &amp; Hisab</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [Esc] JobWork Hub');
        IF.renderSide('Hisab Summary', `${bills.length} Bills`, [
            { label: 'Kul Bill Amount', meta: `₹ ${totAmt.toFixed(2)}` },
            { label: 'Kul Paid', meta: `₹ ${totPaid.toFixed(2)}` },
            { label: 'Dena Baki', meta: `₹ ${totBaki.toFixed(2)}`, active: true }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.billMenuIdx,
                setIdx: (i) => { s.billMenuIdx = i; },
                onEnter: (i) => IF.jwRunBillMenu(i)
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.billMenuIdx]?.focus(), 20);
    }

    function openBillNew() {
        const snap = getSnap();
        IF.screen = 'jw-bills-new';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsMenu();

        const left = `
            <div class="if-row"><label>Tarikh :</label><input id="jw-b-date" type="date" value="${IF.today()}"></div>
            <div class="if-row"><label>Job Worker * :</label><input id="jw-b-wrk" placeholder="Side List se chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Bill No. :</label><input id="jw-b-no" placeholder="e.g. 101"></div>
            <div class="if-row"><label>Saree Pcs :</label><input id="jw-b-pcs" type="number" min="0" placeholder="0"></div>
            <div class="if-row"><label>Total Bill (₹) * :</label><input id="jw-b-amt" type="number" step="0.01" placeholder="0.00"></div>
            <div class="if-row"><label>Paid Now (₹) :</label><input id="jw-b-paid" type="number" step="0.01" value="0"></div>
            <div class="if-row"><label>Pay Mode :</label><select id="jw-b-mode"><option>Cash</option><option>UPI / Online</option><option>Bank Transfer</option></select></div>
            <div class="if-row"><label>Note :</label><input id="jw-b-note" placeholder="Detail..."></div>
            <div style="text-align:right; margin-top:12px;"><button type="button" class="if-btn-gold" onclick="IF.jwAskSaveBill()">💾 Save Bill [Ctrl+Enter]</button></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Save Bill?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.jwAskSaveBill = () => {
            if (s.isBusy) return IF.toast('⏳ Save chal raha hai...');
            if (!s.billSelWorkerId) { IF.toast('⚠️ Job Worker chunein!'); return IF.focusField('jw-b-wrk'); }
            if (E().safeNum(document.getElementById('jw-b-amt')?.value) <= 0) { IF.toast('⚠️ Bill Amount bharein!'); return IF.focusField('jw-b-amt'); }
            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    const isPaid = await E().saveNewBill({
                        date: document.getElementById('jw-b-date')?.value,
                        workerId: s.billSelWorkerId,
                        billNo: document.getElementById('jw-b-no')?.value,
                        pcs: document.getElementById('jw-b-pcs')?.value,
                        amt: E().safeNum(document.getElementById('jw-b-amt')?.value),
                        paidNow: Math.max(0, E().safeNum(document.getElementById('jw-b-paid')?.value)),
                        mode: document.getElementById('jw-b-mode')?.value,
                        note: document.getElementById('jw-b-note')?.value
                    });
                    IF.toast(isPaid ? '✅ Paid Bill Me Save Ho Gaya!' : '✅ Pending Bill Me Save Ho Gaya!');
                    openBillsMenu();
                } catch (err) {
                    console.error('[jw-acc:saveBill]', err);
                    IF.toast(`❌ ${err?.message || 'Save fail'}`);
                } finally {
                    s.isBusy = false;
                }
            }, () => IF.focusField('jw-b-wrk'), 'Save New JobWork Bill?');
        };

        IF.renderShell('<h2>New JobWork Bill</h2>', left, '[Enter] Agla Box · [↑↓] Worker List · [Ctrl+Enter] Save · [Esc] Menu');

        IF.bindFormControls({
            focusOrder: ['jw-b-date', 'jw-b-wrk', 'jw-b-no', 'jw-b-pcs', 'jw-b-amt', 'jw-b-paid', 'jw-b-mode', 'jw-b-note'],
            sideBindings: {
                'jw-b-wrk': {
                    title: `Job Workers (${snap.workers.length})`,
                    getItems: (q) => {
                        const ql = (q || '').trim().toLowerCase();
                        return snap.workers
                            .filter((w) => !ql || `${w.name} ${E().grpLabel(w.group)}`.toLowerCase().includes(ql))
                            .map((w) => ({ id: w.id, label: w.name, meta: E().grpLabel(w.group) }));
                    },
                    onPick: (it) => {
                        s.billSelWorkerId = it.id;
                        const el = document.getElementById('jw-b-wrk');
                        if (el) el.value = it.label;
                        IF.focusField('jw-b-no');
                    }
                }
            },
            onFinishForm: () => IF.jwAskSaveBill()
        });
        IF.focusField('jw-b-wrk');
    }

    function openBillsList() {
        const isPend = s.billListMode === 'pending';
        IF.screen = 'jw-bills-list';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsMenu();

        const bills = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY));
        const getFiltered = () => {
            const q = s.billSearch.trim().toLowerCase();
            return bills.filter((b) => {
                const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                if (isPend ? baki <= 0 : baki > 0) return false;
                return !q || `${b.workerName} ${b.billNo} ${b.date}`.toLowerCase().includes(q);
            });
        };

        const showSide = (b) => {
            if (!b) return IF.renderSide('Bill Info', '0', [], false);
            const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
            IF.renderSide(`Bill #${b.billNo || '-'}`, b.workerName, [
                { label: 'Total Bill', meta: `₹ ${E().safeNum(b.billAmt).toFixed(2)}` },
                { label: 'Paid', meta: `₹ ${E().safeNum(b.paidAmt).toFixed(2)}` },
                { label: 'Baki', meta: `₹ ${baki.toFixed(2)}`, active: true }
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            if (s.billNav >= flt.length) s.billNav = Math.max(0, flt.length - 1);
            const tb = document.getElementById('jw-bl-tb');
            if (tb) {
                tb.innerHTML = flt.length ? flt.map((b, i) => {
                    const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
                    return `
                        <tr class="if-nav-row ${i === s.billNav ? 'active' : ''}" onclick="IF.jwOpenBill('${IF.esc(b.id)}')">
                            <td>${IF.fmtDate(b.date)}<br><strong>#${IF.esc(b.billNo || '-')}</strong></td>
                            <td><strong>${IF.esc(b.workerName)}</strong><br><small>${IF.esc(E().grpLabel(b.workType || 'cutting'))}</small></td>
                            <td style="text-align:right;">₹ ${E().safeNum(b.billAmt).toFixed(2)}</td>
                            <td style="text-align:right;"><strong>₹ ${baki.toFixed(2)}</strong></td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi bill nahi mila</td></tr>`;
            }
            showSide(flt[s.billNav]);
        };

        IF.jwOpenBill = (id) => { s.activeBillId = id; openBillDetail(); };

        IF.renderShell(`<h2>${isPend ? 'Pending Bills' : 'Paid Bills'}</h2>`, `
            <div class="if-row"><label>🔍 Search Bill :</label><input id="jw-bl-q" value="${IF.esc(s.billSearch)}" placeholder="Worker, Bill No..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Date / Bill #</th><th>Worker</th><th style="text-align:right;">Total</th><th style="text-align:right;">Baki</th></tr></thead><tbody id="jw-bl-tb"></tbody></table></div>
        `, '[↑ ↓] Bill Chunein · [Enter] Pay / Print · [Esc] Bills Menu');
        drawRows();

        const qEl = document.getElementById('jw-bl-q');
        if (qEl) { qEl.addEventListener('input', () => { s.billSearch = qEl.value; s.billNav = 0; drawRows(); }); qEl.focus(); }
        IF.bindFormControls({
            listNav: {
                selector: '#jw-bl-tb .if-nav-row',
                searchId: 'jw-bl-q',
                getIdx: () => s.billNav,
                setIdx: (i) => { s.billNav = i; },
                onHighlight: (i) => showSide(getFiltered()[i]),
                onEnter: (i) => { const b = getFiltered()[i]; if (b) IF.jwOpenBill(b.id); }
            }
        });
    }

    function openBillDetail() {
        const b = E().safeArr(E().getStoreSync(E().KEYS.BILLS_KEY)).find((x) => String(x.id) === String(s.activeBillId));
        if (!b) return openBillsList();
        const baki = Math.max(0, E().safeNum(b.billAmt) - E().safeNum(b.paidAmt));
        const pays = E().safeArr(E().getStoreSync(E().KEYS.PAYS_KEY)).filter((p) => String(p.billId) === String(b.id));

        IF.screen = 'jw-bill-detail';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openBillsList();

        IF.jwPrintBill = () => {
            const firm = E().getFirmProfile();
            const workerObj = getSnap().workers.find((w) => String(w.id) === String(b.workerId)) || {};
            const openWin = E().openA4Window || E().openA6Window;

            const payRows = pays.length
                ? pays.map((p, idx) => `
                    <tr>
                        <td style="width:42px;">${idx + 1}</td>
                        <td>${IF.esc(IF.fmtDate(p.date))}</td>
                        <td>${IF.esc(p.mode || 'Cash')}</td>
                        <td>${IF.esc(p.note || '-')}</td>
                        <td style="text-align:right; font-weight:700;">₹ ${E().safeNum(p.amount).toFixed(2)}</td>
                    </tr>`).join('')
                : `<tr><td colspan="5" style="text-align:center; color:#666;">Abhi koi payment entry nahi hai</td></tr>`;

            openWin(`Bill-${b.billNo || 'Receipt'}`, `
                <div class="hdr">
                    <div>
                        <h3>${IF.esc(firm.name || 'INDIAN FABRICS')}</h3>
                        <div style="font-size:11.5px; margin-top:2px;">${IF.esc(firm.address || '')}${firm.mobile ? ` · Mob: ${IF.esc(firm.mobile)}` : ''}${firm.gst ? ` · GSTIN: ${IF.esc(firm.gst)}` : ''}</div>
                    </div>
                    <div style="text-align:right;">
                        <strong style="font-size:15px; color:#5A2E3C;">JOB WORK BILL RECEIPT</strong>
                        <div style="font-size:12px; margin-top:2px;">Bill No: <b>#${IF.esc(b.billNo || '-')}</b><br>Date: <b>${IF.esc(IF.fmtDate(b.date))}</b></div>
                    </div>
                </div>
                <div class="meta">
                    <div><strong>Job Worker:</strong> ${IF.esc(b.workerName)} (${IF.esc(E().grpLabel(b.workType || 'cutting'))})${workerObj.mobile ? ` &nbsp;|&nbsp; <strong>Mob:</strong> ${IF.esc(workerObj.mobile)}` : ''}</div>
                    <div><strong>Work Detail / Note:</strong> ${IF.esc(b.note || '-')} &nbsp;|&nbsp; <strong>Total Pcs:</strong> ${E().safeInt(b.pcs)} Pcs</div>
                </div>
                <table>
                    <thead><tr><th>Particulars</th><th style="text-align:right; width:160px;">Amount / Qty</th></tr></thead>
                    <tbody>
                        <tr><td>Saree Quantity</td><td style="text-align:right;">${E().safeInt(b.pcs)} Pcs</td></tr>
                        <tr><td><strong>Total Bill Amount</strong></td><td style="text-align:right;"><strong>₹ ${E().safeNum(b.billAmt).toFixed(2)}</strong></td></tr>
                        <tr><td>Total Paid Amount</td><td style="text-align:right; color:#15803d;"><strong>₹ ${E().safeNum(b.paidAmt).toFixed(2)}</strong></td></tr>
                        <tr><td><strong>Balance / Dena Baki</strong></td><td style="text-align:right; color:${baki > 0 ? '#b91c1c' : '#15803d'};"><strong>₹ ${baki.toFixed(2)}</strong></td></tr>
                    </tbody>
                </table>
                <div style="font-weight:800; color:#5A2E3C; margin-top:14px; font-size:12.5px;">PAYMENT PASSBOOK HISTORY</div>
                <table>
                    <thead><tr><th style="width:42px;">#</th><th>Tarikh</th><th>Mode</th><th>Note</th><th style="text-align:right;">Paid (₹)</th></tr></thead>
                    <tbody>${payRows}</tbody>
                </table>
                <div class="tot">${baki > 0 ? `BAKI HAI: ₹ ${baki.toFixed(2)}` : 'STATUS: FULL PAID'}</div>
                <div class="sign">
                    <div>Worker Signature<br><br>________________</div>
                    <div style="text-align:right;">For ${IF.esc(firm.name || 'INDIAN FABRICS')}<br><br>________________</div>
                </div>
            `);
        };

        IF.jwAskPayBill = () => {
            if (s.isBusy) return IF.toast('⏳ Save chal raha hai...');
            const amt = E().safeNum(document.getElementById('jw-bp-amt')?.value);
            if (amt <= 0) { IF.toast('⚠️ Sahi Payment Amount (> 0) daalein!'); return IF.focusField('jw-bp-amt'); }
            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    await E().saveBillPayment({
                        billId: b.id,
                        date: document.getElementById('jw-bp-date')?.value,
                        amt,
                        mode: document.getElementById('jw-bp-mode')?.value,
                        note: document.getElementById('jw-bp-note')?.value
                    });
                    IF.toast('✅ Payment Save Ho Gaya!');
                    openBillDetail();
                } catch (err) {
                    console.error('[jw-acc:payBill]', err);
                    IF.toast(`❌ ${err?.message || 'Payment fail'}`);
                } finally {
                    s.isBusy = false;
                }
            }, () => IF.focusField('jw-bp-amt'), `Save Payment ₹ ${amt.toFixed(2)}?`);
        };

        IF.jwDelPay = (payId) => {
            if (s.isBusy) return;
            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    await E().deleteBillPay(payId, b.id);
                    IF.toast('🗑️ Payment Delete Ho Gaya!');
                    openBillDetail();
                } catch (err) {
                    console.error('[jw-acc:delPay]', err);
                    IF.toast(`❌ ${err?.message || 'Delete fail'}`);
                } finally {
                    s.isBusy = false;
                }
            }, null, '🗑️ Is payment ko delete karein?');
        };

        IF.jwDelBill = () => {
            if (s.isBusy) return;
            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    await E().deleteBill(b.id);
                    IF.toast('🗑️ Bill Delete Ho Gaya!');
                    openBillsList();
                } catch (err) {
                    console.error('[jw-acc:delBill]', err);
                    IF.toast(`❌ ${err?.message || 'Delete fail'}`);
                } finally {
                    s.isBusy = false;
                }
            }, null, `🗑️ Bill #${b.billNo || '-'} delete karein?`);
        };

        const headL = `
            <h2>Bill #${IF.esc(b.billNo || '-')} — ${IF.esc(b.workerName)}</h2>
            <button type="button" class="if-tab" onclick="IF.jwPrintBill()">🖨️ Print A4 Bill</button>
            <button type="button" class="if-btn-del" onclick="IF.jwDelBill()">🗑️ Delete Bill</button>
        `;

        const left = `
            ${baki > 0 ? `
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                    <strong style="color:var(--if-primary);">Payment Entry (Baki: ₹ ${baki.toFixed(2)})</strong>
                    <div class="if-row" style="margin-top:8px;"><label>Tarikh :</label><input id="jw-bp-date" type="date" value="${IF.today()}"></div>
                    <div class="if-row"><label>Amount (₹) :</label><input id="jw-bp-amt" type="number" step="0.01" value="${baki}"></div>
                    <div class="if-row"><label>Mode :</label><select id="jw-bp-mode"><option>Cash</option><option>UPI / Online</option><option>Bank Transfer</option></select></div>
                    <div class="if-row"><label>Note :</label><input id="jw-bp-note" value="Payment for Bill ${IF.esc(b.billNo || '')}"></div>
                    <div style="text-align:right;"><button type="button" class="if-btn-gold" onclick="IF.jwAskPayBill()">💾 Save Payment [Ctrl+Enter]</button></div>
                </div>
            ` : ''}

            <div class="if-sec">Payment Passbook</div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>Tarikh</th><th>Mode &amp; Note</th><th style="text-align:right;">Paid</th><th style="text-align:right;">Action</th></tr></thead>
                    <tbody>
                        ${pays.length ? pays.map((p) => `
                            <tr>
                                <td>${IF.fmtDate(p.date)}</td>
                                <td>${IF.esc(p.mode || 'Cash')} · ${IF.esc(p.note || '')}</td>
                                <td style="text-align:right;"><strong>₹ ${E().safeNum(p.amount).toFixed(2)}</strong></td>
                                <td style="text-align:right;"><button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.jwDelPay('${IF.esc(p.id)}')">Del</button></td>
                            </tr>
                        `).join('') : `<tr><td colspan="4" style="text-align:center; padding:14px; color:var(--if-muted);">Koi payment nahi hai</td></tr>`}
                    </tbody>
                </table>
            </div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Confirm?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [Ctrl+Enter] Save Payment · [Esc] Bills List');
        IF.renderSide(`Bill #${b.billNo || '-'}`, b.workerName, [
            { label: 'Total Bill', meta: `₹ ${E().safeNum(b.billAmt).toFixed(2)}` },
            { label: 'Paid', meta: `₹ ${E().safeNum(b.paidAmt).toFixed(2)}` },
            { label: 'Baki', meta: `₹ ${baki.toFixed(2)}`, active: true }
        ], false);

        if (baki > 0) {
            IF.bindFormControls({
                focusOrder: ['jw-bp-date', 'jw-bp-amt', 'jw-bp-mode', 'jw-bp-note'],
                onFinishForm: () => IF.jwAskPayBill()
            });
            IF.focusField('jw-bp-amt');
        } else {
            IF.bindFormControls({ focusOrder: [] });
        }
    }

    JW.openFinalOutMenu = openFinalOutMenu;
    JW.openBillsMenu = openBillsMenu;

    if (!window._ifJwAccKeyBound) {
        window._ifJwAccKeyBound = true;
        document.addEventListener('keydown', (e) => {
            if (!e || !e.key || IF.screen !== 'jw-final-out') return;
            const acc = document.getElementById('if-accept-box');
            if (acc && acc.style.display === 'flex' && e.key.toLowerCase() === 'p') {
                e.preventDefault(); e.stopImmediatePropagation();
                IF.jwCommitFo(true);
            }
        }, true);
    }
})();