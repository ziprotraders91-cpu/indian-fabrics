(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    let state = {
        mode: 'menu',          // 'menu' | 'entry' | 'register'
        menuIdx: 0,
        editId: null,
        fromRegister: false,
        date: '',
        sourceType: 'kariger', // 'kariger' | 'supplier'
        sourceName: '',
        designName: '',
        pcs: '',
        remarks: '',
        rows: [],
        karigers: [],
        suppliers: [],
        search: '',
        page: 1,
        navIdx: 0,
        currentStockFilter: 'all', // 'all' | 'loom' | 'supplier'
        isSaving: false,
        isDeleting: false,
        lastSaveTime: 0
    };

    const norm = (s) => String(s || '').trim().toUpperCase();

    async function loadStockInData() {
        try {
            const [stockInList, karigers, suppliers] = await Promise.all([
                IFDB.get('if_stock_in'),
                IFDB.get('if_karigers'),
                IFDB.get('if_suppliers')
            ]);
            state.rows = Array.isArray(stockInList) ? stockInList.filter(Boolean) : [];
            state.karigers = Array.isArray(karigers) ? karigers.filter((k) => k && k.name) : [];
            state.suppliers = Array.isArray(suppliers) ? suppliers.filter((s) => s && s.name) : [];
        } catch (err) {
            console.error('[stockin:load]', err);
            IF.toast(`⚠️ Stock In data load fail: ${err?.message || 'Error'}`);
            state.rows = state.rows || [];
            state.karigers = state.karigers || [];
            state.suppliers = state.suppliers || [];
        }
    }

    /* ========================================================================
       1. STOCK INWARD MENU (CHOICE SCREEN)
    ======================================================================== */
    IF.openStockIn = async () => {
        await loadStockInData();
        IF.screen = 'stockin-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openGateway();
        state.mode = 'menu';

        const loomPcs = state.rows.filter((x) => x.sourceType === 'kariger').reduce((s, x) => s + IF.num(x.pcs), 0);
        const supPcs = state.rows.filter((x) => x.sourceType === 'supplier').reduce((s, x) => s + IF.num(x.pcs), 0);
        const totPcs = loomPcs + supPcs;

        const opts = [
            { k: 'n', label: '<span class="if-gw-key">N</span>ew Stock Inward', meta: 'Kariger / Supplier Entry', fn: () => IF.openStockInEntry(null, false) },
            { k: 'r', label: 'Stock Inward <span class="if-gw-key">R</span>egister', meta: `${state.rows.length} Vouchers · ${totPcs} Pc`, fn: () => IF.openStockInRegister(1) }
        ];
        if (state.menuIdx < 0 || state.menuIdx >= opts.length) state.menuIdx = 0;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">📦 Stock Inward Menu</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    Fresh saree inward entry ya purana register dekhne ke liye option chunein
                </div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === state.menuIdx ? 'active' : ''}" onclick="IF.stkRunChoice(${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.stkRunChoice = (i) => {
            state.menuIdx = i;
            if (opts[i]) opts[i].fn();
        };

        IF.renderShell(`<h2>Stock Inward</h2>`, left, '[↑ ↓] Option Chunein · [Enter] Kholein · [N / R] Shortcut · [Esc] Gateway');
        IF.renderSide('Stock In Summary', `${state.rows.length} Vouchers`, [
            { label: 'Loom (Kariger) Inward', meta: `${loomPcs} Pcs`, active: state.menuIdx === 0 },
            { label: 'Supplier Inward', meta: `${supPcs} Pcs` },
            { label: 'Total Stock Inward', meta: `${totPcs} Pcs`, active: state.menuIdx === 1 }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => state.menuIdx,
                setIdx: (i) => { state.menuIdx = i; },
                onEnter: (i) => IF.stkRunChoice(i),
                onKey: (k) => {
                    const idx = opts.findIndex((x) => x.k === k);
                    if (idx >= 0) { IF.stkRunChoice(idx); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[state.menuIdx]?.focus(), 20);
    };

    /* ========================================================================
       2. NEW / EDIT STOCK INWARD ENTRY (100% TALLY KEYBOARD)
    ======================================================================== */
    IF.openStockInEntry = async (editId = null, fromReg = false) => {
        await loadStockInData();
        state.mode = 'entry';
        state.fromRegister = Boolean(fromReg);

        if (editId) {
            const rec = state.rows.find((x) => x.id === editId);
            if (rec) {
                state.editId = editId;
                state.date = rec.date || IF.today();
                state.sourceType = rec.sourceType || 'kariger';
                state.sourceName = rec.sourceName || '';
                state.designName = rec.designName || '';
                state.pcs = rec.pcs ?? '';
                state.remarks = rec.remarks || '';
            } else {
                state.editId = null;
                IF.toast('⚠️ Voucher nahi mila, naya entry mode khola gaya');
                state.date = state.date || IF.today();
                state.sourceType = state.sourceType || 'kariger';
                state.sourceName = '';
                state.designName = '';
                state.pcs = '';
                state.remarks = '';
            }
        } else {
            state.editId = null;
            state.date = state.date || IF.today();
            state.sourceType = state.sourceType || 'kariger';
            state.sourceName = '';
            state.designName = '';
            state.pcs = '';
            state.remarks = '';
        }

        IF.screen = 'stockin-entry';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => {
            if (state.fromRegister) IF.openStockInRegister(state.page);
            else IF.openStockIn();
        };
        renderEntryWorkspace('stk-source-name');
    };

    function readDraftFromDom() {
        const dEl = document.getElementById('stk-date');
        const snEl = document.getElementById('stk-source-name');
        const dnEl = document.getElementById('stk-design-name');
        const pEl = document.getElementById('stk-pcs');
        const rEl = document.getElementById('stk-remarks');
        if (dEl) state.date = dEl.value || state.date;
        if (snEl) state.sourceName = snEl.value;
        if (dnEl) state.designName = dnEl.value;
        if (pEl) state.pcs = pEl.value;
        if (rEl) state.remarks = rEl.value;
    }

    function renderEntryWorkspace(focusId = 'stk-source-name') {
        const isEdit = Boolean(state.editId);
        const editRec = isEdit ? state.rows.find((x) => x.id === state.editId) : null;
        const srcLabel = state.sourceType === 'kariger' ? 'Kariger / Loom' : 'Supplier';

        const headL = `
            <h2>📦 Stock Inward (${isEdit ? `Edit ${IF.esc(editRec?.vNo || '')}` : 'New Voucher'})</h2>
            <button type="button" class="if-tab" onclick="IF.openStockInRegister(1)">📋 Register (${state.rows.length})</button>
        `;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;">
                <strong style="color:var(--if-primary);">${isEdit ? `Editing Voucher ${IF.esc(editRec?.vNo || '')}` : 'Fresh Saree Stock Inward'}</strong>
                <small style="color:var(--if-muted);">Side List se ↑↓ + Enter chunein</small>
            </div>

            <div class="if-row">
                <label>Inward Date :</label>
                <input id="stk-date" type="date" value="${IF.esc(state.date || IF.today())}">
            </div>

            <div class="if-row">
                <label>Source Type :</label>
                <input id="stk-source-type" type="text" value="${IF.esc(srcLabel)}" readonly style="cursor:pointer;" placeholder="Side List se chunein...">
            </div>

            <div class="if-row">
                <label id="stk-source-label">${IF.esc(srcLabel)} * :</label>
                <input id="stk-source-name" type="text" value="${IF.esc(state.sourceName)}" placeholder="${IF.esc(srcLabel)} ka naam likhein ya ↑↓ chunein..." autocomplete="off">
            </div>

            <div class="if-row">
                <label>Design / Saree * :</label>
                <input id="stk-design-name" type="text" value="${IF.esc(state.designName)}" placeholder="Design / Saree naam likhein..." autocomplete="off">
            </div>

            <div class="if-row">
                <label>Quantity (Pcs) * :</label>
                <input id="stk-pcs" type="number" step="1" min="1" value="${IF.esc(state.pcs)}" placeholder="0" autocomplete="off">
            </div>

            <div class="if-row">
                <label>Remarks / Challan :</label>
                <input id="stk-remarks" type="text" value="${IF.esc(state.remarks)}" placeholder="Optional note / bill no." autocomplete="off">
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:16px; flex-wrap:wrap;">
                <div>
                    ${isEdit ? `<button type="button" class="if-btn-del" onclick="IF.deleteStockIn('${IF.esc(state.editId)}')">🗑️ Delete Voucher</button>` : ''}
                </div>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn" onclick="IF.handleEsc()">Cancel [Esc]</button>
                    <button type="button" class="if-btn-gold" onclick="IF.askStockInSave()">💾 ${isEdit ? 'Update' : 'Save'} [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">${isEdit ? 'Update Stock Inward Voucher?' : 'Save Stock Inward Voucher?'}</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [Shift+Enter] Pichhla · [↑↓] Side List · [Ctrl+Enter] Save · [Esc] Back');

        const recentVouchersSide = () => {
            const recent = state.rows.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 25);
            IF.renderSide('Recent Stock Inward', `${state.rows.length} Total`, recent.map((r) => ({
                label: `${r.designName || '-'} (${IF.num(r.pcs)} Pc)`,
                meta: `${r.sourceName || '-'} · ${IF.fmtDate(r.date)}`
            })), false);
        };

        IF.bindFormControls({
            focusOrder: ['stk-date', 'stk-source-type', 'stk-source-name', 'stk-design-name', 'stk-pcs', 'stk-remarks'],
            sideBindings: {
                'stk-source-type': {
                    title: 'Select Source Type',
                    getItems: () => [
                        { type: 'kariger', label: 'Kariger / Loom', meta: `${state.karigers.length} Saved`, active: state.sourceType === 'kariger' },
                        { type: 'supplier', label: 'Supplier', meta: `${state.suppliers.length} Saved`, active: state.sourceType === 'supplier' }
                    ],
                    onPick: (it) => {
                        readDraftFromDom();
                        if (state.sourceType !== it.type) {
                            state.sourceType = it.type;
                            state.sourceName = '';
                        }
                        renderEntryWorkspace('stk-source-name');
                    }
                },
                'stk-source-name': {
                    title: state.sourceType === 'kariger' ? `List of Karigers (${state.karigers.length})` : `List of Suppliers (${state.suppliers.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const list = state.sourceType === 'kariger' ? state.karigers : state.suppliers;
                        const ql = (q || '').trim().toLowerCase();
                        return list
                            .filter((x) => !ql || `${x.name || ''} ${x.mob || x.mobile || ''} ${x.city || ''}`.toLowerCase().includes(ql))
                            .slice(0, 60)
                            .map((x) => ({
                                label: norm(x.name),
                                meta: x.mob || x.mobile || x.city || (state.sourceType === 'kariger' ? 'Loom' : 'Supplier')
                            }));
                    },
                    onPick: (it) => {
                        const el = document.getElementById('stk-source-name');
                        if (el) el.value = it.label;
                        state.sourceName = it.label;
                        IF.focusField('stk-design-name');
                    }
                },
                'stk-design-name': {
                    title: 'Previous Designs',
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const unique = Array.from(new Set(state.rows.map((r) => norm(r.designName)).filter(Boolean)));
                        const ql = (q || '').trim().toLowerCase();
                        return unique
                            .filter((d) => !ql || d.toLowerCase().includes(ql))
                            .slice(0, 60)
                            .map((d) => {
                                const tot = state.rows.filter((r) => norm(r.designName) === d).reduce((s, r) => s + IF.num(r.pcs), 0);
                                return { label: d, meta: `${tot} Pc Inward` };
                            });
                    },
                    onPick: (it) => {
                        const el = document.getElementById('stk-design-name');
                        if (el) el.value = it.label;
                        state.designName = it.label;
                        IF.focusField('stk-pcs');
                    }
                }
            },
            defaultSide: recentVouchersSide,
            onFinishForm: () => IF.askStockInSave()
        });

        recentVouchersSide();
        IF.focusField(focusId);
    }

    IF.askStockInSave = () => {
        if (state.isSaving) return IF.toast('⏳ Save chal raha hai...');
        const sourceName = norm(document.getElementById('stk-source-name')?.value);
        const designName = norm(document.getElementById('stk-design-name')?.value);
        const pcs = Math.round(IF.num(document.getElementById('stk-pcs')?.value));

        if (!sourceName) {
            IF.toast(`⚠️ ${state.sourceType === 'kariger' ? 'Kariger' : 'Supplier'} chunein!`);
            return IF.focusField('stk-source-name');
        }
        if (!designName) {
            IF.toast('⚠️ Design / Saree Name bharein!');
            return IF.focusField('stk-design-name');
        }
        if (pcs <= 0) {
            IF.toast('⚠️ Sahi Quantity (Pcs > 0) bharein!');
            return IF.focusField('stk-pcs');
        }

        const isEdit = Boolean(state.editId);
        IF.askAccept(
            () => IF.saveStockIn(),
            () => IF.focusField('stk-source-name'),
            isEdit ? `Update ${designName} (${pcs} Pc)?` : `Save ${designName} (${pcs} Pc)?`
        );
    };

    IF.saveStockIn = async () => {
        if (state.isSaving) return;
        const now = Date.now();
        if (now - state.lastSaveTime < 800) return IF.toast('⏳ 1 second baad try karein');

        const date = document.getElementById('stk-date')?.value || state.date || IF.today();
        const sourceType = state.sourceType || 'kariger';
        const sourceName = norm(document.getElementById('stk-source-name')?.value);
        const designName = norm(document.getElementById('stk-design-name')?.value);
        const pcs = Math.round(IF.num(document.getElementById('stk-pcs')?.value));
        const remarks = (document.getElementById('stk-remarks')?.value || '').trim();

        if (!sourceName) { IF.toast('⚠️ Source Name zaroori hai!'); return IF.focusField('stk-source-name'); }
        if (!designName) { IF.toast('⚠️ Design Name zaroori hai!'); return IF.focusField('stk-design-name'); }
        if (pcs <= 0) { IF.toast('⚠️ Quantity > 0 rakhein!'); return IF.focusField('stk-pcs'); }

        state.isSaving = true;
        state.lastSaveTime = now;

        let prevStockIn = [];
        let prevHist = [];
        let mutated = false;

        try {
            const rawStock = await IFDB.get('if_stock_in');
            const rawHist = await IFDB.get('if_saree_history');
            prevStockIn = JSON.parse(JSON.stringify(Array.isArray(rawStock) ? rawStock.filter(Boolean) : []));
            prevHist = JSON.parse(JSON.stringify(Array.isArray(rawHist) ? rawHist.filter(Boolean) : []));

            const stockInList = prevStockIn.slice();
            const sareeHistory = prevHist.slice();

            const isEdit = Boolean(state.editId);
            const vId = isEdit ? state.editId : IF.genId('stkin');

            const histRow = {
                id: vId,
                refId: vId,
                date,
                type: 'fresh',
                typeLabel: `📦 Stock In (${sourceType === 'kariger' ? 'Loom' : 'Supplier'}: ${sourceName})`,
                aai: pcs,
                gai: 0,
                isOut: false,
                sareeName: designName,
                karigerName: sourceName,
                kariger: sourceName,
                partyName: sourceName,
                karkhanaId: 'k_main',
                stockSource: sourceType === 'kariger' ? 'loom' : 'supplier',
                doneStages: [],
                stageBucket: 'unfinished',
                note: remarks || 'Stock Inward',
                timestamp: Date.now()
            };

            if (isEdit) {
                const idx = stockInList.findIndex((x) => x && x.id === vId);
                const prev = idx >= 0 ? stockInList[idx] : {};
                const updated = {
                    ...prev,
                    id: vId,
                    date,
                    sourceType,
                    sourceName,
                    designName,
                    pcs,
                    remarks,
                    updatedAt: Date.now()
                };
                if (idx >= 0) stockInList[idx] = updated;
                else stockInList.push(updated);

                const hIdx = sareeHistory.findIndex((h) => h && (h.id === vId || h.refId === vId));
                if (hIdx >= 0) {
                    histRow.timestamp = sareeHistory[hIdx].timestamp || histRow.timestamp;
                    sareeHistory[hIdx] = histRow;
                } else {
                    sareeHistory.push(histRow);
                }
            } else {
                const maxSeq = stockInList.reduce((mx, x) => {
                    const m = String(x?.vNo || '').match(/(\d+)$/);
                    return m ? Math.max(mx, parseInt(m[1], 10)) : mx;
                }, 0);
                const voucher = {
                    id: vId,
                    vNo: 'INW-' + String(maxSeq + 1).padStart(4, '0'),
                    date,
                    sourceType,
                    sourceName,
                    designName,
                    pcs,
                    rate: 0,
                    amount: 0,
                    remarks,
                    status: 'fresh',
                    createdAt: Date.now()
                };
                stockInList.push(voucher);
                sareeHistory.push(histRow);
            }

            mutated = true;
            await IFDB.set('if_stock_in', stockInList);
            await IFDB.set('if_saree_history', sareeHistory);
            state.rows = stockInList;
            if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();

            IF.toast(isEdit
                ? `✅ Updated: ${designName} (${pcs} Pcs)`
                : `✅ Saved: ${designName} (${pcs} Pcs)`);

            if (isEdit && state.fromRegister) {
                state.editId = null;
                state.fromRegister = false;
                IF.openStockInRegister(state.page);
            } else {
                state.editId = null;
                state.sourceName = '';
                state.designName = '';
                state.pcs = '';
                state.remarks = '';
                renderEntryWorkspace('stk-source-name');
            }
        } catch (err) {
            console.error('[stockin:save]', err);
            if (mutated) {
                try {
                    await IFDB.set('if_stock_in', prevStockIn);
                    await IFDB.set('if_saree_history', prevHist);
                    state.rows = prevStockIn;
                    if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[stockin:rollback]', rbErr);
                }
            }
            IF.toast(`❌ Save fail: ${err?.message || 'Error'}`);
        } finally {
            state.isSaving = false;
        }
    };

    IF.deleteStockIn = (id) => {
        if (!id || state.isDeleting) return;
        const target = state.rows.find((x) => x.id === id);
        if (!target) return IF.toast('⚠️ Voucher nahi mila!');

        IF.askAccept(
            async () => {
                if (state.isDeleting) return;
                state.isDeleting = true;

                let prevStockIn = [];
                let prevHist = [];
                let mutated = false;

                try {
                    const rawStock = await IFDB.get('if_stock_in');
                    const rawHist = await IFDB.get('if_saree_history');
                    prevStockIn = JSON.parse(JSON.stringify(Array.isArray(rawStock) ? rawStock.filter(Boolean) : []));
                    prevHist = JSON.parse(JSON.stringify(Array.isArray(rawHist) ? rawHist.filter(Boolean) : []));

                    const nextStockIn = prevStockIn.filter((x) => x && x.id !== id);
                    const nextHist = prevHist.filter((h) => h && h.id !== id && h.refId !== id);

                    mutated = true;
                    await IFDB.set('if_stock_in', nextStockIn);
                    await IFDB.set('if_saree_history', nextHist);
                    state.rows = nextStockIn;
                    state.editId = null;
                    if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();

                    IF.toast(`🗑️ Deleted: ${target.designName} (${target.pcs} Pc)`);
                    IF.openStockInRegister(state.page);
                } catch (err) {
                    console.error('[stockin:delete]', err);
                    if (mutated) {
                        try {
                            await IFDB.set('if_stock_in', prevStockIn);
                            await IFDB.set('if_saree_history', prevHist);
                            state.rows = prevStockIn;
                            if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
                        } catch (rbErr) {
                            console.error('[stockin:delete:rollback]', rbErr);
                        }
                    }
                    IF.toast(`❌ Delete fail: ${err?.message || 'Error'}`);
                } finally {
                    state.isDeleting = false;
                }
            },
            () => {
                if (state.mode === 'register') IF.focusField('stk-reg-search');
                else if (state.mode === 'entry') IF.focusField('stk-source-name');
            },
            `🗑️ Voucher ${target.vNo || ''} (${target.designName} · ${target.pcs} Pc) delete karein?`
        );
    };

    /* ========================================================================
       3. STOCK INWARD REGISTER (NO FOCUS LOSS + ↑↓ + ENTER TO EDIT)
    ======================================================================== */
    IF.setStockFilter = (filter) => {
        state.currentStockFilter = filter;
        state.page = 1;
        state.navIdx = 0;
        IF.openStockInRegister(1);
    };

    IF.changeStockInRegPage = (p) => {
        state.page = p;
        state.navIdx = 0;
        IF.openStockInRegister(p);
    };

    IF.openStockInRegister = async (page = 1) => {
        await loadStockInData();
        state.mode = 'register';
        state.page = page;
        IF.screen = 'stockin-register';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openStockIn();

        const sorted = state.rows.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        const getFiltered = () => {
            const q = (state.search || '').toLowerCase().trim();
            return sorted.filter((r) => {
                if (state.currentStockFilter === 'loom' && r.sourceType !== 'kariger') return false;
                if (state.currentStockFilter === 'supplier' && r.sourceType !== 'supplier') return false;
                if (!q) return true;
                const blob = `${r.vNo || ''} ${r.date || ''} ${IF.fmtDate(r.date)} ${r.sourceName || ''} ${r.designName || ''} ${r.remarks || ''}`.toLowerCase();
                return blob.includes(q);
            });
        };

        const showRegSide = (r) => {
            if (!r) return IF.renderSide('Stock Inward Register', '0', [], false);
            IF.renderSide(r.vNo || 'Voucher', `${IF.fmtDate(r.date)} · ${r.pcs} Pc`, [
                { label: r.designName || '-', meta: `${r.pcs} Pcs`, active: true },
                { label: r.sourceType === 'kariger' ? 'Kariger / Loom' : 'Supplier', meta: r.sourceName || '-' },
                { label: 'Remarks', meta: r.remarks || '-' }
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, state.page, 25);
            if (pg.pages && state.page > pg.pages) {
                state.page = pg.pages;
                pg = IF.paginate(flt, state.page, 25);
            }
            if (state.navIdx >= pg.rows.length) state.navIdx = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('stk-reg-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((r, i) => {
                    const id = IF.esc(r.id);
                    const badge = r.sourceType === 'kariger'
                        ? `<span style="background:#dbeafe; color:#1e40af; padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:700;">Loom</span>`
                        : `<span style="background:#fef3c7; color:#92400e; padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:700;">Supplier</span>`;
                    return `
                        <tr class="if-nav-row ${i === state.navIdx ? 'active' : ''}" onclick="IF.openStockInEntry('${id}', true)">
                            <td><strong>${IF.esc(r.vNo || '-')}</strong><br><small>${IF.fmtDate(r.date)}</small></td>
                            <td>${badge}<br><strong>${IF.esc(r.sourceName)}</strong></td>
                            <td><strong>${IF.esc(r.designName)}</strong>${r.remarks ? `<br><small>${IF.esc(r.remarks)}</small>` : ''}</td>
                            <td style="text-align:right;"><strong>${r.pcs} Pc</strong></td>
                            <td style="white-space:nowrap; text-align:right;">
                                <button type="button" class="if-btn" style="padding:3px 8px; font-size:11px;" onclick="event.stopPropagation(); IF.openStockInEntry('${id}', true)">✏️ Edit</button>
                                <button type="button" class="if-btn-del" style="padding:3px 8px; font-size:11px;" onclick="event.stopPropagation(); IF.deleteStockIn('${id}')">🗑️ Del</button>
                            </td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="5" style="text-align:center; padding:20px; color:var(--if-muted);">Koi stock inward voucher nahi mila</td></tr>`;
            }

            const pgBox = document.getElementById('stk-reg-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'IF.changeStockInRegPage');
            showRegSide(pg.rows[state.navIdx]);
        };

        const allLoomPcs = sorted.filter((x) => x.sourceType === 'kariger').reduce((s, x) => s + IF.num(x.pcs), 0);
        const allSupPcs = sorted.filter((x) => x.sourceType === 'supplier').reduce((s, x) => s + IF.num(x.pcs), 0);
        const allTotPcs = allLoomPcs + allSupPcs;

        const headL = `
            <h2>📦 Stock Inward Register (${sorted.length})</h2>
            <button type="button" class="if-tab" onclick="IF.openStockInEntry(null, true)">+ New Stock In</button>
        `;

        const left = `
            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; margin-bottom:14px;">
                <button type="button" class="if-stock-card ${state.currentStockFilter === 'loom' ? 'active' : ''}" onclick="IF.setStockFilter('loom')" style="padding:10px; border-radius:8px; text-align:center;">
                    <div style="font-size:10.5px; font-weight:700; text-transform:uppercase;">Loom Stock</div>
                    <div style="font-size:19px; font-weight:800; font-family:'Playfair Display',serif; margin-top:2px;">${allLoomPcs} Pcs</div>
                </button>
                <button type="button" class="if-stock-card ${state.currentStockFilter === 'supplier' ? 'active' : ''}" onclick="IF.setStockFilter('supplier')" style="padding:10px; border-radius:8px; text-align:center;">
                    <div style="font-size:10.5px; font-weight:700; text-transform:uppercase;">Supplier Stock</div>
                    <div style="font-size:19px; font-weight:800; font-family:'Playfair Display',serif; margin-top:2px;">${allSupPcs} Pcs</div>
                </button>
                <button type="button" class="if-stock-card ${state.currentStockFilter === 'all' ? 'active' : ''}" onclick="IF.setStockFilter('all')" style="padding:10px; border-radius:8px; text-align:center;">
                    <div style="font-size:10.5px; font-weight:700; text-transform:uppercase;">Total Stock</div>
                    <div style="font-size:19px; font-weight:800; font-family:'Playfair Display',serif; margin-top:2px;">${allTotPcs} Pcs</div>
                </button>
            </div>

            <div class="if-row">
                <label>🔍 Universal Search :</label>
                <input id="stk-reg-search" value="${IF.esc(state.search)}" placeholder="Voucher #, Kariger, Supplier, Design ya Date..." autocomplete="off">
            </div>

            <div class="table-responsive">
                <table class="if-tbl">
                    <thead>
                        <tr>
                            <th>Voucher / Date</th>
                            <th>Source</th>
                            <th>Design / Remarks</th>
                            <th style="text-align:right;">Pcs</th>
                            <th style="text-align:right;">Action</th>
                        </tr>
                    </thead>
                    <tbody id="stk-reg-tb"></tbody>
                </table>
            </div>
            <div id="stk-reg-pg"></div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Delete Voucher?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Enter] Edit Kholein · [Esc] Back');
        drawRows();

        const qEl = document.getElementById('stk-reg-search');
        if (qEl) {
            qEl.addEventListener('input', () => {
                state.search = qEl.value;
                state.page = 1;
                state.navIdx = 0;
                drawRows();
            });
            qEl.focus();
        }

        IF.bindFormControls({
            listNav: {
                selector: '#stk-reg-tb .if-nav-row',
                searchId: 'stk-reg-search',
                getIdx: () => state.navIdx,
                setIdx: (i) => { state.navIdx = i; },
                onHighlight: (i) => showRegSide(IF.paginate(getFiltered(), state.page, 25).rows[i]),
                onEnter: (i) => {
                    const row = IF.paginate(getFiltered(), state.page, 25).rows[i];
                    if (row) IF.openStockInEntry(row.id, true);
                }
            }
        });
    };
})();