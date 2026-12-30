(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const s = {
        view: 'choice', // 'choice' | 'form' | 'register'
        choiceIdx: 0,
        editChallanId: '',
        fromRegister: false,
        externalBack: null,
        selFirmId: '',
        selPartyId: '',
        linkedOrderId: '',
        oldOrderId: '',
        chBatch: [],
        regSearch: '',
        regPage: 1,
        regNav: 0,
        isSaving: false,
        isDeleting: false,
        lastSaveTime: 0
    };

    function getShortFirmName(name) {
        const words = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!words.length) return 'I.F.';
        if (words.length === 1) return words[0].length <= 6 ? words[0].toUpperCase() : `${words[0].slice(0, 2).toUpperCase()}.`;
        return words.map((w) => `${w[0].toUpperCase()}.`).join('');
    }

    function getShortCity(city, address = '') {
        const rawCity = String(city || '').trim();
        const combined = `${rawCity} ${address || ''}`.toLowerCase();
        if (/\bmau\b/.test(combined)) return 'MAU';
        const firstWord = (rawCity || '').split(/[,\s]+/).filter(Boolean)[0] || '';
        return firstWord ? firstWord.toUpperCase() : '';
    }

    function buildDefaultSlipFrom(firmName, fObj = {}) {
        const sf = getShortFirmName(firmName || fObj.name || 'INDIAN FABRICS');
        const sc = getShortCity(fObj.city || '', fObj.address || '');
        return sc ? `${sf} ${sc}` : sf;
    }

    function bindEsc() {
        IF.onEsc = () => {
            if (s.view === 'form') {
                if (typeof s.externalBack === 'function') {
                    const cb = s.externalBack;
                    s.externalBack = null;
                    s.editChallanId = '';
                    cb();
                    return;
                }
                s.view = s.fromRegister ? 'register' : 'choice';
                s.editChallanId = '';
                s.fromRegister = false;
                render();
            } else if (s.view === 'register') {
                s.view = 'choice';
                render();
            } else {
                IF.openGateway();
            }
        };
    }

    function getNextChallanNo() {
        const challans = DK().getSync(DK().KEYS.CHALLANS);
        if (!challans.length) return '1';
        const last = challans[challans.length - 1];
        const m = String(last?.no || '').match(/^(.*?)(\d+)$/);
        return m ? `${m[1]}${parseInt(m[2], 10) + 1}` : '';
    }

    IF.openChallan = async (chId = '', opts = {}) => {
        try {
            await DK().preloadDukan();
        } catch (err) {
            console.error('[challan:openChallan]', err);
            IF.toast(`⚠️ Data load error: ${err?.message || 'Error'}`);
        }
        IF.screen = 'dk-challan';
        IF.onCustomFieldEnter = null;
        s.externalBack = typeof opts.onBack === 'function' ? opts.onBack : null;
        bindEsc();

        if (chId) {
            const rec = DK().getSync(DK().KEYS.CHALLANS).find((c) => c.id === chId);
            if (rec) {
                s.view = 'form';
                s.fromRegister = Boolean(opts.fromReg);
                s.editChallanId = rec.id;
                s.selFirmId = rec.firmId || '';
                s.selPartyId = rec.partyId || '';
                s.linkedOrderId = rec.orderId || '';
                s.oldOrderId = rec.orderId || '';
                s.chBatch = (rec.items || []).map((x) => ({ ...x }));
                render('ch-cur-name', rec);
                return;
            }
        }

        s.view = 'choice';
        s.choiceIdx = 0;
        s.editChallanId = '';
        s.fromRegister = false;
        s.selFirmId = '';
        s.selPartyId = '';
        s.linkedOrderId = '';
        s.oldOrderId = '';
        s.chBatch = [];
        s.regSearch = '';
        s.regPage = 1;
        s.regNav = 0;
        render();
    };

    IF.chEditFromReg = (chId) => IF.openChallan(chId, { fromReg: true });

    IF.loadOrderInChallan = async (partyId, orderId) => {
        try {
            await DK().preloadDukan();
        } catch (err) {
            console.error('[challan:loadOrder]', err);
            IF.toast(`⚠️ Data load error: ${err?.message || 'Error'}`);
        }
        IF.screen = 'dk-challan';
        IF.onCustomFieldEnter = null;
        s.externalBack = null;
        bindEsc();
        s.view = 'form';
        s.fromRegister = false;
        s.editChallanId = '';
        s.oldOrderId = '';
        const ord = DK().getSync(DK().KEYS.ORDERS).find((o) => o.id === orderId);
        s.selPartyId = partyId || ord?.partyId || '';
        s.linkedOrderId = orderId || '';
        s.selFirmId = ord?.firmId || '';
        s.chBatch = [];
        render(s.selFirmId ? 'ch-no' : 'ch-firm', null);
        if (ord) IF.toast(`📋 Order #${ord.no} link hua — Bagal ki list se Baki items add karein`);
    };

    IF.chOpenChoice = (idx) => {
        s.choiceIdx = idx;
        s.editChallanId = '';
        s.fromRegister = false;
        s.externalBack = null;
        if (idx === 0) {
            s.view = 'form';
            s.selFirmId = '';
            s.selPartyId = '';
            s.linkedOrderId = '';
            s.oldOrderId = '';
            s.chBatch = [];
            render('ch-firm', null);
        } else {
            s.view = 'register';
            s.regPage = 1;
            s.regNav = 0;
            render();
        }
    };

    IF.chBackToChoice = () => {
        s.view = 'choice';
        s.editChallanId = '';
        s.fromRegister = false;
        s.externalBack = null;
        render();
    };

    window.dkChRegPage = (p) => { s.regPage = p; s.regNav = 0; render(); };

    /* ========================================================================
       1. STOCK & ORDER HELPERS (TALLY NEGATIVE STOCK FRIENDLY)
    ======================================================================== */
    function getEffectiveFinishedStock(designName) {
        const norm = DK().norm(designName);
        const currentAvail = DK().getDesignFinishedStock(norm);
        if (!s.editChallanId) return currentAvail;
        const prevRec = DK().getSync(DK().KEYS.CHALLANS).find((c) => c.id === s.editChallanId);
        if (!prevRec) return currentAvail;
        const prevQty = (prevRec.items || [])
            .filter((it) => DK().norm(it.name) === norm)
            .reduce((sum, it) => sum + IF.num(it.qty), 0);
        return currentAvail + prevQty;
    }

    function getOrderPendingItems(ord) {
        if (!ord) return [];
        const prog = DK().getOrderProgress(ord);
        return prog.items
            .filter((x) => x.baki > 0)
            .map((x) => ({
                name: DK().norm(x.name),
                ordered: x.ordered,
                sent: x.sent,
                baki: x.baki,
                rate: IF.num(x.rate),
                finishedQty: DK().getDesignFinishedStock(x.name)
            }));
    }

    function getOrderItemBaki(ord, itemName) {
        if (!ord) return Infinity;
        const target = DK().norm(itemName);
        const ordered = (ord.items || [])
            .filter((it) => DK().norm(it.name) === target)
            .reduce((sum, it) => sum + IF.num(it.qty), 0);
        if (ordered <= 0) return 0;
        let sent = 0;
        DK().getSync(DK().KEYS.CHALLANS)
            .filter((c) => c.orderId === ord.id && c.id !== s.editChallanId)
            .forEach((c) => {
                (c.items || []).forEach((it) => {
                    if (DK().norm(it.name) === target) sent += IF.num(it.qty);
                });
            });
        return Math.max(0, ordered - sent);
    }

    function showOrderPendingSide(ord) {
        if (!ord) {
            IF.renderSide('Challan Batch', `${s.chBatch.length} Items`, s.chBatch.map((x) => ({
                label: x.name, meta: `${x.qty} Pc${IF.num(x.rate) > 0 ? ` · ₹${IF.num(x.rate)}` : ''}`
            })), false);
            return;
        }
        const bakiItems = getOrderPendingItems(ord);
        const list = bakiItems.length
            ? bakiItems.map((x) => ({
                label: `${x.name} (Baki: ${x.baki} Pc)`,
                meta: `Ord ${x.ordered} · Fin ${x.finishedQty} Pc`
            }))
            : [{ label: `Order #${ord.no} ke sab items complete hain`, meta: '0 Baki' }];
        IF.renderSide(`Order #${ord.no} — Baki Items`, `Marka: ${ord.marka || '-'}`, list, false);
    }

    function updateBatchTotals() {
        const totEl = document.getElementById('ch-batch-tot');
        const totPcs = s.chBatch.reduce((a, b) => a + IF.num(b.qty), 0);
        const totAmt = s.chBatch.reduce((a, b) => a + IF.num(b.qty) * IF.num(b.rate), 0);
        if (totEl) {
            totEl.textContent = totAmt > 0
                ? `Total: ${s.chBatch.length} Designs · ${totPcs} Pcs · ₹ ${totAmt.toLocaleString('en-IN')}`
                : `Total: ${s.chBatch.length} Designs · ${totPcs} Pcs`;
        }
    }

    function renderChBatchTable() {
        const tb = document.getElementById('ch-items-tb');
        if (!tb) return;
        updateBatchTotals();

        tb.innerHTML = s.chBatch.length ? s.chBatch.map((it, i) => {
            const effAvail = getEffectiveFinishedStock(it.name);
            const afterBal = effAvail - s.chBatch
                .filter((b) => DK().norm(b.name) === DK().norm(it.name))
                .reduce((a, b) => a + IF.num(b.qty), 0);
            const stColor = afterBal < 0 ? '#b91c1c' : '#15803d';
            const rateNum = IF.num(it.rate);
            const lineAmt = IF.num(it.qty) * rateNum;
            return `
                <tr>
                    <td>${i + 1}</td>
                    <td><strong>${IF.esc(it.name)}</strong></td>
                    <td style="color:${stColor}; font-weight:700;">${effAvail} Pc${afterBal < 0 ? ` <small>(${afterBal})</small>` : ''}</td>
                    <td style="width:78px;"><input type="number" value="${IF.num(it.qty)}" min="1" oninput="IF.chLiveRow(${i},'qty',this.value)" onchange="IF.chUpdRow(${i},'qty',this.value)" style="width:100%; padding:4px 6px;"></td>
                    <td style="width:82px;"><input type="number" value="${rateNum > 0 ? rateNum : ''}" min="0" placeholder="Opt" oninput="IF.chLiveRow(${i},'rate',this.value)" onchange="IF.chUpdRow(${i},'rate',this.value)" style="width:100%; padding:4px 6px;"></td>
                    <td id="ch-row-amt-${i}">${lineAmt > 0 ? `₹ ${lineAmt.toLocaleString('en-IN')}` : '-'}</td>
                    <td style="text-align:center;"><button type="button" class="if-btn-del" style="padding:2px 7px;" onclick="IF.chDelRow(${i})">✕</button></td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="7" style="text-align:center; padding:12px; color:var(--if-muted);">Manual Mode: Item chunein → Qty → Rate (Optional) (Enter se batch me judega)</td></tr>`;
    }

    IF.chLiveRow = (i, field, val) => {
        if (!s.chBatch[i]) return;
        const n = IF.num(val);
        if (field === 'qty') {
            if (n <= 0) return;
            s.chBatch[i].qty = Math.round(n);
        } else {
            s.chBatch[i][field] = Math.max(0, n);
        }
        const amtEl = document.getElementById(`ch-row-amt-${i}`);
        const lineAmt = IF.num(s.chBatch[i].qty) * IF.num(s.chBatch[i].rate);
        if (amtEl) amtEl.textContent = lineAmt > 0 ? `₹ ${lineAmt.toLocaleString('en-IN')}` : '-';
        updateBatchTotals();
    };

    IF.chUpdRow = (i, field, val) => {
        if (!s.chBatch[i]) return;
        const n = IF.num(val);
        if (field === 'qty') {
            if (n <= 0) {
                IF.toast('⚠️ Qty 0 se zyada rakhein');
                renderChBatchTable();
                return;
            }
            const itemName = DK().norm(s.chBatch[i].name);
            const totalInBatch = s.chBatch
                .filter((b, idx) => idx !== i && DK().norm(b.name) === itemName)
                .reduce((a, b) => a + IF.num(b.qty), 0) + Math.round(n);
            const effAvail = getEffectiveFinishedStock(itemName);
            if (totalInBatch > effAvail) {
                IF.toast(`⚠️ Negative Stock Warning: ${itemName} (${effAvail - totalInBatch} Pc hoga)`);
            }
        }
        s.chBatch[i][field] = field === 'rate' ? Math.max(0, n) : Math.round(n);
        renderChBatchTable();
    };

    IF.chAddBatchItem = () => {
        const nmEl = document.getElementById('ch-cur-name');
        const qtEl = document.getElementById('ch-cur-qty');
        const rtEl = document.getElementById('ch-cur-rate');
        const name = DK().norm(nmEl?.value || '');
        const qty = Math.round(IF.num(qtEl?.value));
        const rate = Math.max(0, IF.num(rtEl?.value));

        if (!name) { IF.toast('⚠️ Item / Design naam bharein!'); return IF.focusField('ch-cur-name'); }
        if (qty <= 0) { IF.toast('⚠️ Challan Qty (Pcs > 0) bharein!'); return IF.focusField('ch-cur-qty'); }

        const currentBatchQty = s.chBatch
            .filter((b) => DK().norm(b.name) === name)
            .reduce((a, b) => a + IF.num(b.qty), 0);

        const newTotal = currentBatchQty + qty;
        const effAvail = getEffectiveFinishedStock(name);
        const ord = s.linkedOrderId ? DK().getSync(DK().KEYS.ORDERS).find((o) => o.id === s.linkedOrderId) : null;
        const bakiQty = ord ? getOrderItemBaki(ord, name) : Infinity;

        const existing = s.chBatch.findIndex((b) => DK().norm(b.name) === name);
        if (existing >= 0) {
            s.chBatch[existing].qty = IF.num(s.chBatch[existing].qty) + qty;
            if (rate > 0) s.chBatch[existing].rate = rate;
        } else {
            s.chBatch.push({ name, qty, rate });
        }

        nmEl.value = '';
        qtEl.value = '';
        rtEl.value = '';
        const avEl = document.getElementById('ch-cur-av');
        if (avEl) avEl.textContent = '(Stock: -)';

        renderChBatchTable();

        if (newTotal > effAvail) {
            IF.toast(`⚠️ Added (Negative Stock: ${name} ${effAvail - newTotal} Pc hoga)`);
        } else if (ord && newTotal > bakiQty) {
            IF.toast(`ℹ️ Added (Order Baki ${bakiQty} Pc se zyada ${newTotal} Pc)`);
        } else {
            IF.toast(`✅ Added: ${name} (${qty} Pc) — Agla item chunein ya [Ctrl+Enter]`);
        }
        IF.focusField('ch-cur-name');
    };

    IF.chDelRow = (i) => {
        s.chBatch.splice(i, 1);
        renderChBatchTable();
        IF.focusField('ch-cur-name');
    };

    /* ========================================================================
       2. CHOICE MENU
    ======================================================================== */
    function renderChoiceScreen() {
        const challans = DK().getSync(DK().KEYS.CHALLANS);
        const pendOrders = DK().getSync(DK().KEYS.ORDERS).filter((o) => o.status !== 'Complete').length;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">🚚 Challan &amp; Packing Slip Menu</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    Naya Challan banane (stock minus hoga, 0 stock par bhi nahi rukega) ya Register dekhein
                </div>
            </div>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 0 ? 'active' : ''}" onclick="IF.chOpenChoice(0)">
                <span>📦 <span class="if-gw-key">C</span>hallan &amp; Packing Slip (Manual Mode)</span>
                <span class="if-cnt-pill">${pendOrders} Pend Ord</span>
            </button>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 1 ? 'active' : ''}" onclick="IF.chOpenChoice(1)">
                <span>📋 Challan <span class="if-gw-key">R</span>egister (All Saved List)</span>
                <span class="if-cnt-pill">${challans.length}</span>
            </button>
        `;

        IF.renderShell('<h2>Challan &amp; Packing Slip</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [C / R] Shortcut · [Esc] Gateway');
        IF.renderSide('Challan Summary', `${challans.length} Saved`, [
            { label: 'Challan & Packing Slip', meta: 'Manual + A4 Print', active: s.choiceIdx === 0 },
            { label: 'Challan Register', meta: `${challans.length} Saved`, active: s.choiceIdx === 1 },
            { label: 'Pending Orders', meta: `${pendOrders} Baki` }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.choiceIdx,
                setIdx: (i) => { s.choiceIdx = i; },
                onEnter: (i) => IF.chOpenChoice(i),
                onKey: (k) => {
                    if (k === 'c') { IF.chOpenChoice(0); return true; }
                    if (k === 'r') { IF.chOpenChoice(1); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.choiceIdx]?.focus(), 20);
    }

    /* ========================================================================
       3. CHALLAN REGISTER
    ======================================================================== */
    function renderRegisterScreen() {
        const challans = DK().getSync(DK().KEYS.CHALLANS).slice().reverse();
        const orders = DK().getSync(DK().KEYS.ORDERS);

        const getFiltered = () => {
            const q = s.regSearch.trim().toLowerCase();
            if (!q) return challans;
            return challans.filter((c) => {
                const ord = c.orderId ? orders.find((o) => o.id === c.orderId) : null;
                const itemTxt = (c.items || []).map((i) => `${i.name} ${i.qty}`).join(' ');
                const blob = `${c.no} ${c.date} ${IF.fmtDate(c.date)} ${c.partyName} ${c.city} ${c.marka} ${c.transport || ''} ${c.remarks || ''} ${c.firmName} ${ord ? ord.no : ''} ${itemTxt}`.toLowerCase();
                return blob.includes(q);
            });
        };

        const showRegSide = (c) => {
            if (!c) return IF.renderSide('Challan Register', '0', [], false);
            const ord = c.orderId ? orders.find((o) => o.id === c.orderId) : null;
            const totPcs = (c.items || []).reduce((a, b) => a + IF.num(b.qty), 0);
            IF.renderSide(`Challan #${c.no}`, `${IF.fmtDate(c.date)} · ${totPcs} Pc`, [
                { label: `Party: ${c.partyName}`, meta: c.city || '', active: true },
                { label: `Marka: ${c.marka || '-'}`, meta: ord ? `Order #${ord.no}` : 'Manual' },
                ...(c.transport ? [{ label: `Transport: ${c.transport}`, meta: 'LR/Transport' }] : []),
                ...(c.items || []).map((it) => ({ label: it.name, meta: `${it.qty} Pc${IF.num(it.rate) > 0 ? ` · ₹${IF.num(it.rate)}` : ''}` }))
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, s.regPage, 25);
            if (pg.pages && s.regPage > pg.pages) { s.regPage = pg.pages; pg = IF.paginate(flt, s.regPage, 25); }
            if (s.regNav >= pg.rows.length) s.regNav = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('ch-reg-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((c, i) => {
                    const ord = c.orderId ? orders.find((o) => o.id === c.orderId) : null;
                    const totPcs = (c.items || []).reduce((a, b) => a + IF.num(b.qty), 0);
                    const itemsSummary = (c.items || []).map((it) => `${IF.esc(it.name)}:${it.qty}`).join(', ');
                    const escId = IF.esc(c.id);
                    return `
                        <tr class="if-nav-row ${i === s.regNav ? 'active' : ''}" onclick="IF.chEditFromReg('${escId}')">
                            <td><strong>#${IF.esc(c.no)}</strong><br><small>${IF.fmtDate(c.date)}</small></td>
                            <td><strong>${IF.esc(c.partyName)}</strong><br><small>Marka: ${IF.esc(c.marka || '-')}${c.transport ? ` · ${IF.esc(c.transport)}` : ''}</small></td>
                            <td><strong>${totPcs} Pc</strong><br><small>${itemsSummary}</small></td>
                            <td>${ord ? `#${IF.esc(ord.no)}` : '-'}</td>
                            <td style="white-space:nowrap; text-align:right;">
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.chEditFromReg('${escId}')">✏️ Edit</button>
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.chPrintSaved('${escId}')">🖨️ A4</button>
                                <button type="button" class="if-btn-del" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.chDeleteChallan('${escId}')">🗑️ Del</button>
                            </td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--if-muted);">Koi saved challan nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('ch-reg-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkChRegPage');
            showRegSide(pg.rows[s.regNav]);
        };

        const headL = `
            <h2>Challan Register (${challans.length})</h2>
            <button type="button" class="if-tab" onclick="IF.chOpenChoice(0)">+ New Challan</button>
            <button type="button" class="if-btn" onclick="IF.chBackToChoice()">← Menu</button>
        `;

        const left = `
            <div class="if-row">
                <label>🔍 Universal Search :</label>
                <input id="ch-reg-q" value="${IF.esc(s.regSearch)}" placeholder="Challan #, Party, Marka, Transport, Design, Order # ya Date..." autocomplete="off">
            </div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead>
                        <tr><th>Challan # / Date</th><th>Party / Marka</th><th>Items &amp; Total</th><th>Order #</th><th style="text-align:right;">Action</th></tr>
                    </thead>
                    <tbody id="ch-reg-tb"></tbody>
                </table>
            </div>
            <div id="ch-reg-pg"></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete Challan?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Enter] Edit Kholein · [/] Search · [Esc] Menu');
        drawRows();

        const qEl = document.getElementById('ch-reg-q');
        if (qEl) {
            qEl.addEventListener('input', () => { s.regSearch = qEl.value; s.regPage = 1; s.regNav = 0; drawRows(); });
            qEl.focus();
        }

        IF.bindFormControls({
            listNav: {
                selector: '#ch-reg-tb .if-nav-row',
                searchId: 'ch-reg-q',
                getIdx: () => s.regNav,
                setIdx: (i) => { s.regNav = i; },
                onHighlight: (i) => showRegSide(IF.paginate(getFiltered(), s.regPage, 25).rows[i]),
                onEnter: (i) => { const row = IF.paginate(getFiltered(), s.regPage, 25).rows[i]; if (row) IF.chEditFromReg(row.id); }
            }
        });
    }

    /* ========================================================================
       4. CHALLAN FORM
    ======================================================================== */
    function readDraft() {
        return {
            firmName: document.getElementById('ch-firm')?.value || '',
            firmMeta: document.getElementById('ch-firm-meta')?.value || '',
            slipFrom: document.getElementById('ch-slip-from')?.value || '',
            partyName: document.getElementById('ch-party')?.value || '',
            ordText: document.getElementById('ch-ord')?.value || '',
            address: document.getElementById('ch-addr')?.value || '',
            mob: document.getElementById('ch-mob')?.value || '',
            gst: document.getElementById('ch-gst')?.value || '',
            no: document.getElementById('ch-no')?.value || '',
            date: document.getElementById('ch-date')?.value || IF.today(),
            marka: document.getElementById('ch-marka')?.value || '',
            transport: document.getElementById('ch-tr')?.value || '',
            remarks: document.getElementById('ch-rem')?.value || ''
        };
    }

    function renderFormScreen(focusId = 'ch-firm', rec = null, draft = null) {
        const firms = DK().getSync(DK().KEYS.FIRMS);
        const parties = DK().getSync(DK().KEYS.PARTIES);
        const orders = DK().getSync(DK().KEYS.ORDERS);
        const challans = DK().getSync(DK().KEYS.CHALLANS);
        const designOpts = DK().getSellableDesignOptions();

        const isEdit = Boolean(s.editChallanId);
        const editRec = isEdit ? (rec || challans.find((c) => c.id === s.editChallanId) || null) : null;
        const getActiveOrd = () => (s.linkedOrderId ? orders.find((o) => o.id === s.linkedOrderId) : null);

        const fObj = s.selFirmId ? (firms.find((x) => x.id === s.selFirmId) || {}) : {};
        const p = s.selPartyId ? (parties.find((x) => x.id === s.selPartyId) || {}) : {};
        const ordObj = getActiveOrd();

        const firmVal = draft ? draft.firmName : (rec ? (rec.firmName || fObj.name || '') : (fObj.name || ''));
        const firmMeta = draft
            ? (fObj.name ? `${[fObj.address, fObj.city].filter(Boolean).join(', ')} · Mob: ${fObj.mob || '-'} · GST: ${fObj.gst || '-'}` : draft.firmMeta)
            : (fObj.name ? `${[fObj.address, fObj.city].filter(Boolean).join(', ')} · Mob: ${fObj.mob || '-'} · GST: ${fObj.gst || '-'}` : '');

        const defaultSlipFrom = buildDefaultSlipFrom(firmVal || fObj.name, fObj);
        const slipFromVal = draft ? (draft.slipFrom || defaultSlipFrom) : (rec ? (rec.slipFrom || defaultSlipFrom) : (firmVal ? defaultSlipFrom : ''));

        const partyVal = draft ? draft.partyName : (rec ? (rec.partyName || p.name || '') : (p.name || ordObj?.partyName || ''));
        const addrVal = draft ? draft.address : (rec ? (rec.address || '') : [p.address, p.city].filter(Boolean).join(', '));
        const mobVal = draft ? draft.mob : (rec ? (rec.mob || '') : (p.mob || ''));
        const gstVal = draft ? draft.gst : (rec ? (rec.gst || '') : (p.gst || ''));
        const chNoVal = draft ? draft.no : (rec ? (rec.no || '') : getNextChallanNo());
        const chDateVal = draft ? draft.date : (rec ? (rec.date || IF.today()) : IF.today());
        const markaVal = draft ? draft.marka : (rec ? (rec.marka || '') : (ordObj ? (ordObj.marka || p.marka || '') : (p.marka || '')));
        const trVal = draft ? draft.transport : (rec ? (rec.transport || '') : (ordObj ? (ordObj.transport || p.transport || '') : (p.transport || '')));
        const remVal = draft ? draft.remarks : (rec ? (rec.remarks || '') : '');
        const ordTextVal = draft ? draft.ordText : (ordObj ? `#${ordObj.no}` : '');

        const headL = `
            <h2>Challan &amp; Packing Slip (${isEdit ? `Edit #${IF.esc(editRec?.no || chNoVal)}` : 'Manual Mode'})</h2>
            <button type="button" class="if-tab" onclick="IF.chOpenChoice(1)">📋 Challan Register (${challans.length})</button>
            <button type="button" class="if-btn" onclick="IF.chBackToChoice()">← Menu</button>
        `;

        const left = `
            <div class="if-row"><label>Firm (From) :</label><input id="ch-firm" value="${IF.esc(firmVal)}" placeholder="Side List se Apni Firm chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Firm Info :</label><input id="ch-firm-meta" value="${IF.esc(firmMeta)}" placeholder="Firm select karne par khud bharega" readonly style="background:var(--if-cream);"></div>
            <div class="if-row"><label>Slip From (Short) :</label><input id="ch-slip-from" value="${IF.esc(slipFromVal)}" placeholder="e.g. K.T. MAU / I.F. MAU" autocomplete="off"></div>

            <div class="if-sec">Party, Order &amp; Transport Details</div>
            <div class="if-row"><label>Party Name * :</label><input id="ch-party" value="${IF.esc(partyVal)}" placeholder="Party naam likhein ya Side List se chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Order # (Optional) :</label><input id="ch-ord" value="${IF.esc(ordTextVal)}" placeholder="Side List se Pending Order chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Address / City :</label><input id="ch-addr" value="${IF.esc(addrVal)}"></div>
            <div class="if-row"><label>Mobile / GST :</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><input id="ch-mob" value="${IF.esc(mobVal)}" placeholder="Mobile"><input id="ch-gst" value="${IF.esc(gstVal)}" placeholder="GSTIN"></div></div>
            <div class="if-row"><label>Challan # / Date / Marka :</label><div style="display:grid;grid-template-columns:0.8fr 1.1fr 0.9fr;gap:8px;"><input id="ch-no" value="${IF.esc(chNoVal)}" placeholder="No." autocomplete="off"><input id="ch-date" type="date" value="${IF.esc(chDateVal)}"><input id="ch-marka" value="${IF.esc(markaVal)}" placeholder="Marka"></div></div>
            <div class="if-row"><label>Transport / Remarks :</label><div style="display:grid;grid-template-columns:1fr 1.2fr;gap:8px;"><input id="ch-tr" value="${IF.esc(trVal)}" placeholder="Transport Name"><input id="ch-rem" value="${IF.esc(remVal)}" placeholder="Remarks (Optional)"></div></div>

            <div class="if-sec">Manual Batch Entry (Rate Optional hai · 0 stock par bhi allow)</div>
            <div style="padding:10px;background:var(--if-cream);border:1px solid var(--if-gold);border-radius:10px;display:grid;grid-template-columns:1.8fr 0.8fr 0.8fr auto;gap:8px;align-items:end;margin-bottom:8px;">
                <div>
                    <label style="font-size:10.5px;font-weight:800;color:var(--if-primary);display:block;margin-bottom:3px;">Item / Design <small id="ch-cur-av" style="color:#15803d;">(Stock: -)</small></label>
                    <input id="ch-cur-name" placeholder="Design likhein ya ↑↓ chunein..." style="width:100%;" autocomplete="off">
                </div>
                <div><label style="font-size:10.5px;font-weight:800;color:var(--if-primary);display:block;margin-bottom:3px;">Pcs</label><input id="ch-cur-qty" type="number" min="1" placeholder="0" style="width:100%;"></div>
                <div><label style="font-size:10.5px;font-weight:800;color:var(--if-primary);display:block;margin-bottom:3px;">Rate (Opt)</label><input id="ch-cur-rate" type="number" min="0" placeholder="Optional" style="width:100%;"></div>
                <button type="button" id="ch-add-btn" class="if-btn-gold" onclick="IF.chAddBatchItem()">+ Add</button>
            </div>

            <div class="table-responsive" style="max-height:220px;overflow-y:auto;">
                <table class="if-tbl">
                    <thead><tr><th>#</th><th>Design</th><th>Finished Stock</th><th>Qty</th><th>Rate (Opt)</th><th>Amount</th><th>Del</th></tr></thead>
                    <tbody id="ch-items-tb"></tbody>
                </table>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; flex-wrap:wrap; gap:8px;">
                <strong id="ch-batch-tot" style="color:var(--if-primary);font-size:12.5px;">Total: 0 Designs · 0 Pcs</strong>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${isEdit ? `<button type="button" class="if-btn-del" onclick="IF.chDeleteChallan('${IF.esc(s.editChallanId)}')">🗑️ Delete Challan</button>` : ''}
                    <button type="button" class="if-btn" onclick="IF.chPrintDraft()">🖨️ Print A4 Challan &amp; Slip</button>
                    <button type="button" class="if-btn-gold" onclick="IF.chAskSave()">💾 ${isEdit ? 'Update' : 'Save'} [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">${isEdit ? 'Update Challan?' : 'Save Challan & Minus Finished Stock?'}</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="ch-acc-print" onclick="IF.chPrintDraft()">🖨️ Print A4</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [Shift+Enter] Pichhla · [Ctrl+Enter] Save · [Esc] Back');
        renderChBatchTable();

        IF.onCustomFieldEnter = (id) => {
            if (id === 'ch-cur-rate') {
                IF.chAddBatchItem();
                return true;
            }
            return false;
        };

        IF.bindFormControls({
            focusOrder: ['ch-firm', 'ch-party', 'ch-ord', 'ch-addr', 'ch-mob', 'ch-gst', 'ch-no', 'ch-date', 'ch-marka', 'ch-tr', 'ch-rem', 'ch-cur-name', 'ch-cur-qty', 'ch-cur-rate'],
            sideBindings: {
                'ch-firm': {
                    title: `List of Firms (${firms.length})`,
                    noAutoHighlight: firms.length === 0,
                    getItems: (q) => firms.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase()))
                        .map((f) => ({ id: f.id, label: f.name, meta: f.city || f.gst || 'Firm', f })),
                    onPick: (it) => {
                        s.selFirmId = it.id;
                        document.getElementById('ch-firm').value = it.f?.name || '';
                        document.getElementById('ch-firm-meta').value = `${[it.f?.address, it.f?.city].filter(Boolean).join(', ')} · Mob: ${it.f?.mob || '-'} · GST: ${it.f?.gst || '-'}`;
                        const sfEl = document.getElementById('ch-slip-from');
                        if (sfEl) sfEl.value = buildDefaultSlipFrom(it.f?.name || '', it.f || {});
                        IF.focusField(s.selPartyId ? 'ch-no' : 'ch-party');
                    }
                },
                'ch-party': {
                    title: `List of Parties (${parties.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => parties.filter((x) => !q || `${x.name} ${x.city} ${x.marka}`.toLowerCase().includes(q.toLowerCase()))
                        .slice(0, 60).map((x) => ({ id: x.id, label: x.name, meta: `${x.city || ''} · ${x.marka || ''}`, party: x })),
                    onPick: (it) => {
                        const cur = readDraft();
                        const np = it.party || {};
                        s.selPartyId = it.id;
                        s.linkedOrderId = '';
                        if (!s.editChallanId) s.chBatch = [];
                        renderFormScreen('ch-ord', null, {
                            ...cur,
                            partyName: np.name || it.label || '',
                            ordText: '',
                            address: [np.address, np.city].filter(Boolean).join(', '),
                            mob: np.mob || '',
                            gst: np.gst || '',
                            marka: np.marka || cur.marka || '',
                            transport: np.transport || cur.transport || ''
                        });
                    }
                },
                'ch-ord': {
                    title: `${p.name || partyVal || 'Party'} — Pending Orders`,
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const pTxt = DK().norm(document.getElementById('ch-party')?.value || partyVal || '');
                        return orders
                            .filter((o) => {
                                const partyMatch = (!s.selPartyId && !pTxt)
                                    || (s.selPartyId && o.partyId === s.selPartyId)
                                    || (pTxt && DK().norm(o.partyName) === pTxt);
                                const statusMatch = o.status !== 'Complete' || o.id === s.linkedOrderId;
                                const qMatch = !q || `${o.no} ${o.marka}`.toLowerCase().includes(q.toLowerCase());
                                return partyMatch && statusMatch && qMatch;
                            })
                            .map((o) => {
                                const prog = DK().getOrderProgress(o);
                                const bakiTxt = prog.items.filter((x) => x.baki > 0).map((x) => `${x.name}:${x.baki}`).join(', ');
                                return { id: o.id, pid: o.partyId, label: `Order #${o.no}`, meta: `Baki: ${bakiTxt || '0'}`, ord: o };
                            });
                    },
                    onPick: (it) => {
                        const cur = readDraft();
                        s.linkedOrderId = it.id;
                        if (!s.selFirmId && it.ord?.firmId) {
                            s.selFirmId = it.ord.firmId;
                            const ordFirm = firms.find((f) => f.id === s.selFirmId);
                            if (ordFirm) {
                                cur.firmName = ordFirm.name || '';
                                cur.firmMeta = `${[ordFirm.address, ordFirm.city].filter(Boolean).join(', ')} · Mob: ${ordFirm.mob || '-'} · GST: ${ordFirm.gst || '-'}`;
                                cur.slipFrom = buildDefaultSlipFrom(ordFirm.name || '', ordFirm);
                            }
                        }
                        if (!s.selPartyId && (it.pid || it.ord?.partyName)) {
                            const ordParty = parties.find((x) => (it.pid && x.id === it.pid)
                                || (it.ord?.partyName && DK().norm(x.name) === DK().norm(it.ord.partyName)));
                            if (ordParty) {
                                s.selPartyId = ordParty.id;
                                cur.partyName = ordParty.name || '';
                                cur.address = [ordParty.address, ordParty.city].filter(Boolean).join(', ');
                                cur.mob = ordParty.mob || '';
                                cur.gst = ordParty.gst || '';
                                if (!cur.transport.trim()) cur.transport = ordParty.transport || '';
                            } else {
                                cur.partyName = it.ord?.partyName || cur.partyName;
                            }
                        }
                        cur.ordText = `#${it.ord.no}`;
                        if (!cur.marka.trim()) cur.marka = it.ord.marka || '';
                        if (!cur.transport.trim()) cur.transport = it.ord.transport || '';
                        if (!cur.remarks.trim()) cur.remarks = it.ord.remarks || '';
                        renderFormScreen(s.selFirmId ? 'ch-no' : 'ch-firm', null, cur);
                        IF.toast(`📋 Order #${it.ord.no} link hua — Bagal ki list se Baki items add karein`);
                    },
                    onEmptyEnter: () => IF.focusField('ch-no')
                },
                'ch-cur-name': {
                    title: ordObj ? `Order #${ordObj.no} Baki + Designs` : `Designs & Stock (${designOpts.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const ql = (q || '').toLowerCase();
                        const items = [];
                        const activeOrd = getActiveOrd();
                        if (activeOrd) {
                            getOrderPendingItems(activeOrd)
                                .filter((x) => !ql || x.name.toLowerCase().includes(ql))
                                .forEach((x) => {
                                    items.push({
                                        label: `${x.name} [Baki: ${x.baki}]`,
                                        meta: `Ord ${x.ordered} · Fin ${x.finishedQty} Pc`,
                                        design: x.name,
                                        qty: x.finishedQty,
                                        baki: x.baki,
                                        rate: x.rate
                                    });
                                });
                        }
                        const usedInOrd = new Set(items.map((x) => x.design));
                        designOpts
                            .filter((d) => !usedInOrd.has(d.design) && (!ql || `${d.design} ${d.kariger}`.toLowerCase().includes(ql)))
                            .slice(0, 60)
                            .forEach((d) => {
                                items.push({
                                    label: d.design,
                                    meta: `${d.finishedQty} Pc Fin${d.kariger ? ` · ${d.kariger}` : ''}`,
                                    design: d.design,
                                    qty: d.finishedQty,
                                    baki: 0,
                                    rate: 0
                                });
                            });
                        return items.slice(0, 70);
                    },
                    onPick: (it) => {
                        document.getElementById('ch-cur-name').value = it.design;
                        const rtEl = document.getElementById('ch-cur-rate');
                        if (rtEl && it.rate > 0) rtEl.value = it.rate;
                        const qtEl = document.getElementById('ch-cur-qty');
                        if (qtEl && it.baki > 0) qtEl.value = it.baki;
                        const av = document.getElementById('ch-cur-av');
                        if (av) {
                            av.style.color = it.qty < 0 ? '#b91c1c' : '#15803d';
                            av.textContent = `(Stock: ${it.qty} Pc${it.baki > 0 ? ` · Baki: ${it.baki}` : ''})`;
                        }
                        IF.focusField('ch-cur-qty');
                    },
                    onEmptyEnter: () => {
                        if (s.chBatch.length) IF.chAskSave();
                    }
                }
            },
            defaultSide: () => showOrderPendingSide(ordObj),
            onFinishForm: () => IF.chAskSave()
        });

        showOrderPendingSide(ordObj);
        IF.focusField(focusId);
    }

    function render(focusId = 'ch-firm', rec = null) {
        if (s.view === 'choice') return renderChoiceScreen();
        if (s.view === 'register') return renderRegisterScreen();
        return renderFormScreen(focusId, rec);
    }

    /* ========================================================================
       5. SAVE & DELETE (ATOMIC + TALLY NEGATIVE STOCK)
    ======================================================================== */
    IF.chAskSave = () => {
        const partyTxt = (document.getElementById('ch-party')?.value || '').trim();
        const chNo = (document.getElementById('ch-no')?.value || '').trim();
        if (!partyTxt) { IF.toast('⚠️ Party chunein!'); return IF.focusField('ch-party'); }
        if (!chNo) { IF.toast('⚠️ Challan No. bharein!'); return IF.focusField('ch-no'); }
        if (!s.chBatch.length) { IF.toast('⚠️ Kam se kam 1 item add karein!'); return IF.focusField('ch-cur-name'); }
        if (s.chBatch.some((r) => IF.num(r.qty) <= 0)) return IF.toast('⚠️ Har item ki Qty 0 se zyada rakhein!');
        if (s.isSaving) return IF.toast('⏳ Save chal raha hai...');

        const totalsByDes = {};
        s.chBatch.forEach((it) => { const k = DK().norm(it.name); totalsByDes[k] = (totalsByDes[k] || 0) + IF.num(it.qty); });
        const negList = Object.keys(totalsByDes).filter((k) => totalsByDes[k] > getEffectiveFinishedStock(k));
        const negHint = negList.length ? ` (⚠️ Negative Stock: ${negList.join(', ')})` : '';

        const prBtn = document.getElementById('ch-acc-print');
        if (prBtn) prBtn.style.display = '';

        IF.askAccept(
            () => IF.chSaveChallan(),
            () => IF.focusField('ch-cur-name'),
            (s.editChallanId ? `Update Challan #${chNo}?` : `Save Challan #${chNo}?`) + negHint
        );
    };

    IF.chSaveChallan = async () => {
        if (s.isSaving) return;
        const now = Date.now();
        if (now - s.lastSaveTime < 1000) return IF.toast('⏳ 1 second baad try karein');

        const partyTxt = DK().norm(document.getElementById('ch-party')?.value || '');
        const chNo = (document.getElementById('ch-no')?.value || '').trim();
        const chDate = document.getElementById('ch-date')?.value || IF.today();
        if (!partyTxt) { IF.toast('⚠️ Party chunein!'); return IF.focusField('ch-party'); }
        if (!chNo) { IF.toast('⚠️ Challan No. bharein!'); return IF.focusField('ch-no'); }
        if (!s.chBatch.length) { IF.toast('⚠️ 1 item add karein!'); return IF.focusField('ch-cur-name'); }

        s.isSaving = true;
        s.lastSaveTime = now;

        const prevChallans = JSON.parse(JSON.stringify(DK().getSync(DK().KEYS.CHALLANS)));
        const prevHist = JSON.parse(JSON.stringify(DK().getSync(DK().KEYS.HIST)));
        const prevOrders = JSON.parse(JSON.stringify(DK().getSync(DK().KEYS.ORDERS)));
        let mutated = false;

        try {
            const challans = prevChallans.slice();
            const parties = DK().getSync(DK().KEYS.PARTIES);
            const firms = DK().getSync(DK().KEYS.FIRMS);

            const prevRec = s.editChallanId ? challans.find((c) => c.id === s.editChallanId) : null;
            const isActualEdit = Boolean(prevRec);
            const chId = isActualEdit ? s.editChallanId : IF.genId('ch');

            const pById = s.selPartyId ? parties.find((x) => x.id === s.selPartyId) : null;
            const pValid = pById && DK().norm(pById.name) === partyTxt ? pById : null;
            const p = pValid || parties.find((x) => DK().norm(x.name) === partyTxt) || {};
            const finalPartyId = p.id || (pValid ? s.selPartyId : partyTxt);

            const firmTxt = DK().norm(document.getElementById('ch-firm')?.value || '');
            const fById = s.selFirmId ? firms.find((x) => x.id === s.selFirmId) : null;
            const finalFirmId = (fById && DK().norm(fById.name) === firmTxt)
                ? s.selFirmId
                : (firms.find((x) => DK().norm(x.name) === firmTxt)?.id || '');

            if (!isActualEdit) {
                const dup = challans.find((c) => c.no === chNo && c.partyId === finalPartyId && c.date === chDate);
                if (dup) throw new Error(`Challan #${chNo} pehle se saved hai!`);
            }

            const rec = {
                id: chId,
                no: chNo,
                date: chDate,
                firmId: finalFirmId,
                firmName: firmTxt,
                slipFrom: (document.getElementById('ch-slip-from')?.value || '').trim(),
                partyId: finalPartyId,
                partyName: partyTxt,
                city: p.city || prevRec?.city || '',
                address: document.getElementById('ch-addr')?.value || '',
                mob: document.getElementById('ch-mob')?.value || '',
                gst: document.getElementById('ch-gst')?.value || '',
                marka: document.getElementById('ch-marka')?.value || '',
                transport: (document.getElementById('ch-tr')?.value || '').trim(),
                remarks: (document.getElementById('ch-rem')?.value || '').trim(),
                orderId: s.linkedOrderId,
                items: s.chBatch.map((r) => ({ ...r }))
            };

            if (isActualEdit) {
                const idx = challans.findIndex((c) => c.id === s.editChallanId);
                challans[idx] = rec;
            } else {
                challans.push(rec);
            }

            let nextHist = isActualEdit ? DK().buildRestoreHistory(prevHist, s.editChallanId) : prevHist.slice();
            rec.items.forEach((it) => {
                nextHist = DK().applyFinishedDeductionToHistory(nextHist, it.name, IF.num(it.qty), {
                    date: rec.date,
                    partyName: rec.partyName,
                    chNo: rec.no,
                    marka: rec.marka,
                    refId: chId
                });
            });

            mutated = true;
            await DK().setAsync(DK().KEYS.CHALLANS, challans);
            await DK().setAsync(DK().KEYS.HIST, nextHist);

            if (s.oldOrderId && s.oldOrderId !== s.linkedOrderId) await DK().syncOrderStatus(s.oldOrderId);
            if (s.linkedOrderId) await DK().syncOrderStatus(s.linkedOrderId);
            if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();

            IF.toast(isActualEdit ? `✅ Challan #${chNo} Update Ho Gaya!` : `✅ Challan #${chNo} Save Ho Gaya!`);

            s.editChallanId = '';
            s.selFirmId = '';
            s.selPartyId = '';
            s.linkedOrderId = '';
            s.oldOrderId = '';
            s.chBatch = [];
            s.fromRegister = false;

            if (typeof s.externalBack === 'function') {
                const cb = s.externalBack;
                s.externalBack = null;
                cb();
            } else {
                s.view = 'register';
                render();
            }
        } catch (err) {
            console.error('[challan:save]', err);
            if (mutated) {
                try {
                    await DK().setAsync(DK().KEYS.CHALLANS, prevChallans);
                    await DK().setAsync(DK().KEYS.HIST, prevHist);
                    await DK().setAsync(DK().KEYS.ORDERS, prevOrders);
                    if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
                } catch (rbErr) {
                    console.error('[challan:save:rollback]', rbErr);
                }
            }
            IF.toast(`❌ Save Fail: ${err?.message || 'Error'}`);
        } finally {
            s.isSaving = false;
        }
    };

    IF.chDeleteChallan = (chId) => {
        if (!chId || s.isDeleting) return;
        const target = DK().getSync(DK().KEYS.CHALLANS).find((c) => c.id === chId);
        if (!target) return IF.toast('⚠️ Challan nahi mila!');

        const prBtn = document.getElementById('ch-acc-print');
        if (prBtn) prBtn.style.display = 'none';

        IF.askAccept(async () => {
            if (s.isDeleting) return;
            s.isDeleting = true;
            const prevChallans = JSON.parse(JSON.stringify(DK().getSync(DK().KEYS.CHALLANS)));
            const prevHist = JSON.parse(JSON.stringify(DK().getSync(DK().KEYS.HIST)));
            const prevOrders = JSON.parse(JSON.stringify(DK().getSync(DK().KEYS.ORDERS)));
            let mutated = false;

            try {
                const freshTarget = prevChallans.find((c) => c.id === chId);
                if (!freshTarget) throw new Error('Record nahi mila!');

                const nextHist = DK().buildRestoreHistory(prevHist, chId);
                const nextChallans = prevChallans.filter((c) => c.id !== chId);

                mutated = true;
                await DK().setAsync(DK().KEYS.HIST, nextHist);
                await DK().setAsync(DK().KEYS.CHALLANS, nextChallans);
                if (freshTarget.orderId) await DK().syncOrderStatus(freshTarget.orderId);
                if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();

                if (s.editChallanId === chId) s.editChallanId = '';
                s.chBatch = [];
                s.fromRegister = false;
                IF.toast(`🗑️ Challan #${freshTarget.no} Delete Ho Gaya!`);

                if (typeof s.externalBack === 'function') {
                    const cb = s.externalBack;
                    s.externalBack = null;
                    cb();
                } else {
                    s.view = 'register';
                    render();
                }
            } catch (err) {
                console.error('[challan:delete]', err);
                if (mutated) {
                    try {
                        await DK().setAsync(DK().KEYS.CHALLANS, prevChallans);
                        await DK().setAsync(DK().KEYS.HIST, prevHist);
                        await DK().setAsync(DK().KEYS.ORDERS, prevOrders);
                        if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
                    } catch (rbErr) {
                        console.error('[challan:delete:rollback]', rbErr);
                    }
                }
                IF.toast(`❌ Delete fail: ${err?.message || 'Error'}`);
            } finally {
                s.isDeleting = false;
            }
        }, null, `🗑️ Challan #${target.no} delete karein? (Finished Stock restore hoga)`);
    };

    /* ========================================================================
       6. A4 DELIVERY CHALLAN & BIG BOLD PACKING SLIP PRINT
    ======================================================================== */
    function buildChallanA4HTML(data) {
        const firms = DK().getSync(DK().KEYS.FIRMS);
        const fObj = firms.find((x) =>
            (data.firmId && x.id === data.firmId) ||
            (data.firmName && DK().norm(x.name) === DK().norm(data.firmName))
        ) || (!data.firmName ? firms[0] : null) || {};
        const parties = DK().getSync(DK().KEYS.PARTIES);
        const pObj = parties.find((x) =>
            (data.partyId && x.id === data.partyId) ||
            (data.partyName && DK().norm(x.name) === DK().norm(data.partyName))
        ) || {};

        const firmName = data.firmName || fObj.name || 'INDIAN FABRICS';
        const firmAddr = [fObj.address, fObj.city].filter(Boolean).join(', ');
        const slipFromText = ((data.slipFrom || '').trim() || buildDefaultSlipFrom(firmName, fObj)).toUpperCase();
        const toCity = String(data.city || pObj.city || 'DESTINATION').trim().toUpperCase();
        const items = data.items || [];
        const totPcs = items.reduce((a, b) => a + IF.num(b.qty), 0);
        const totAmt = items.reduce((a, b) => a + IF.num(b.qty) * IF.num(b.rate), 0);
        const hasAnyRate = items.some((i) => IF.num(i.rate) > 0);

        return `<html><head><title>Delivery Challan #${IF.esc(data.no || '-')}</title><style>
            @page { size: A4 portrait; margin: 0; }
            * { box-sizing: border-box; }
            body { font-family: Inter, 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0; color: #111; }

            /* Page 1: Delivery Challan */
            .dc-page { padding: 10mm; }
            .box { border: 2px solid #5A2E3C; padding: 16px; }
            .hd { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; gap: 12px; }
            .meta { margin: 10px 0; font-size: 12.5px; line-height: 1.55; border: 1px solid #d1c7bd; background: #FAF6F0; padding: 8px 12px; }
            .dc-tbl { width: 100%; border-collapse: collapse; margin-top: 12px; }
            .dc-tbl th, .dc-tbl td { border: 1px solid #333; padding: 7px 8px; font-size: 12px; text-align: left; }
            .dc-tbl th { background: #FAF6F0; color: #5A2E3C; font-weight: 800; }
            .dc-tbl tfoot th { background: #F2ECE4; font-size: 12.5px; }
            .sign { display: flex; justify-content: space-between; margin-top: 40px; font-size: 12px; }

            /* Page 2: Big Bold A4 Packing Slip (No Party Name, No Date) */
            .ps-page { page-break-before: always; padding: 10mm; height: 296mm; display: flex; flex-direction: column; }
            .ps-box { border: 3px solid #5A2E3C; padding: 14px; flex: 1; display: flex; flex-direction: column; }
            .ps-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 14px; }
            .ps-tag { background: #5A2E3C; color: #fff; font-size: 20px; font-weight: 900; letter-spacing: 2px; padding: 7px 18px; border-radius: 4px; }
            .ps-hero { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 12px; margin-bottom: 12px; }
            .ps-hcard { border: 2.5px solid #222; padding: 12px 16px; background: #FAF6F0; }
            .ps-lbl { font-size: 12px; font-weight: 800; color: #5A2E3C; letter-spacing: 1.2px; text-transform: uppercase; margin-bottom: 4px; }
            .ps-city { font-size: 38px; font-weight: 900; line-height: 1.1; word-break: break-word; }
            .ps-from { font-size: 30px; font-weight: 900; line-height: 1.15; word-break: break-word; }
            .ps-sub { display: grid; grid-template-columns: 1fr 1fr 1.2fr; gap: 12px; margin-bottom: 14px; }
            .ps-icard { border: 2px solid #333; padding: 10px 14px; background: #fff; }
            .ps-big { font-size: 24px; font-weight: 900; line-height: 1.2; word-break: break-word; }
            .ps-med { font-size: 20px; font-weight: 800; line-height: 1.25; word-break: break-word; }
            .ps-tbl { width: 100%; border-collapse: collapse; margin-top: 4px; }
            .ps-tbl th, .ps-tbl td { border: 1.5px solid #333; padding: 10px 12px; font-size: 16px; text-align: left; }
            .ps-tbl th { background: #FAF6F0; color: #5A2E3C; font-size: 14px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; }
            .ps-tbl td.pcs, .ps-tbl th.pcs { text-align: right; width: 130px; font-weight: 900; font-size: 18px; }
            .ps-spacer { flex: 1; min-height: 16px; }
            .ps-tot { border: 3px solid #5A2E3C; background: #FAF6F0; color: #5A2E3C; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; font-size: 28px; font-weight: 900; margin-top: 14px; }
            .ps-rem { border: 2px dashed #444; padding: 10px 14px; margin-top: 12px; font-size: 15px; font-weight: 700; }
        </style></head><body>
            <div class="dc-page">
                <div class="box">
                    <div class="hd">
                        <div>
                            <strong style="font-size:21px; color:#5A2E3C;">${IF.esc(firmName)}</strong>
                            <div style="font-size:11.5px; margin-top:3px;">${IF.esc(firmAddr)}${fObj.mob ? ` · Mob: ${IF.esc(fObj.mob)}` : ''}${fObj.gst ? ` · GSTIN: ${IF.esc(fObj.gst)}` : ''}</div>
                        </div>
                        <div style="text-align:right; white-space:nowrap;">
                            <strong style="font-size:15px; color:#5A2E3C; letter-spacing:0.5px;">DELIVERY CHALLAN</strong>
                            <div style="font-size:12px; margin-top:3px;">Challan No: <b>${IF.esc(data.no || '-')}</b><br>Date: <b>${IF.esc(IF.fmtDate(data.date || IF.today()))}</b></div>
                        </div>
                    </div>
                    <div class="meta">
                        <div><b>Party:</b> ${IF.esc(data.partyName || '-')} &nbsp;|&nbsp; <b>Mob:</b> ${IF.esc(data.mob || '-')} &nbsp;|&nbsp; <b>GSTIN:</b> ${IF.esc(data.gst || '-')}</div>
                        <div><b>Address:</b> ${IF.esc(data.address || '-')} &nbsp;|&nbsp; <b>Marka:</b> ${IF.esc(data.marka || '-')} &nbsp;|&nbsp; <b>Transport:</b> ${IF.esc(data.transport || '-')}</div>
                        ${data.remarks ? `<div><b>Remarks:</b> ${IF.esc(data.remarks)}</div>` : ''}
                    </div>
                    <table class="dc-tbl">
                        <thead>
                            <tr>
                                <th style="width:42px;">#</th>
                                <th>Design / Particulars</th>
                                <th style="width:95px; text-align:right;">Qty (Pcs)</th>
                                ${hasAnyRate ? '<th style="width:85px; text-align:right;">Rate (₹)</th><th style="width:110px; text-align:right;">Amount (₹)</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${items.map((i, idx) => `<tr>
                                <td>${idx + 1}</td>
                                <td><b>${IF.esc(i.name)}</b></td>
                                <td style="text-align:right;"><b>${i.qty}</b></td>
                                ${hasAnyRate ? `<td style="text-align:right;">${IF.num(i.rate) || '-'}</td><td style="text-align:right;">${IF.num(i.rate) ? (IF.num(i.qty) * IF.num(i.rate)).toLocaleString('en-IN') : '-'}</td>` : ''}
                            </tr>`).join('')}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th colspan="2">TOTAL (${items.length} Items)</th>
                                <th style="text-align:right;">${totPcs} Pcs</th>
                                ${hasAnyRate ? `<th></th><th style="text-align:right;">${totAmt ? '₹ ' + totAmt.toLocaleString('en-IN') : ''}</th>` : ''}
                            </tr>
                        </tfoot>
                    </table>
                    <div class="sign">
                        <span>Receiver's Signature</span>
                        <span><b>For ${IF.esc(firmName)}</b></span>
                    </div>
                </div>
            </div>

            <div class="ps-page">
                <div class="ps-box">
                    <div class="ps-top">
                        <div class="ps-tag">PACKING SLIP</div>
                    </div>

                    <div class="ps-hero">
                        <div class="ps-hcard">
                            <div class="ps-lbl">TO (STATION / CITY)</div>
                            <div class="ps-city">${IF.esc(toCity)}</div>
                        </div>
                        <div class="ps-hcard">
                            <div class="ps-lbl">FROM</div>
                            <div class="ps-from">${IF.esc(slipFromText)}</div>
                        </div>
                    </div>

                    <div class="ps-sub">
                        <div class="ps-icard">
                            <div class="ps-lbl">CHALLAN NO.</div>
                            <div class="ps-big">${IF.esc(data.no || '-')}</div>
                        </div>
                        <div class="ps-icard">
                            <div class="ps-lbl">MARKA</div>
                            <div class="ps-big">${IF.esc(data.marka || '-')}</div>
                        </div>
                        <div class="ps-icard">
                            <div class="ps-lbl">TRANSPORT</div>
                            <div class="ps-med">${IF.esc(data.transport || '-')}</div>
                        </div>
                    </div>

                    <table class="ps-tbl">
                        <thead>
                            <tr>
                                <th style="width:65px;">#</th>
                                <th>ITEM / DESIGN</th>
                                <th class="pcs">PCS</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${items.map((i, idx) => `<tr><td>${idx + 1}</td><td><b>${IF.esc(i.name)}</b></td><td class="pcs">${i.qty}</td></tr>`).join('')}
                        </tbody>
                    </table>

                    <div class="ps-spacer"></div>

                    <div class="ps-tot">
                        <span>TOTAL PCS</span>
                        <span>${totPcs} PCS</span>
                    </div>

                    ${data.remarks ? `<div class="ps-rem">REMARKS: ${IF.esc(data.remarks)}</div>` : ''}
                </div>
            </div>
            <script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script>
        </body></html>`;
    }

    function openChallanPrintWin(html) {
        try {
            const w = window.open('', '_blank', 'width=850,height=780');
            if (!w) return IF.toast('⚠️ Popup block hai! Popups allow karein.');
            w.document.open();
            w.document.write(html);
            w.document.close();
        } catch (err) {
            console.error('[challan:print]', err);
            IF.toast(`⚠️ Print error: ${err?.message || 'Blocked'}`);
        }
    }

    IF.chPrintDraft = () => {
        if (!s.chBatch.length) return IF.toast('⚠️ Print karne ke liye kam se kam 1 item add karein!');
        const p = DK().getSync(DK().KEYS.PARTIES).find((x) => x.id === s.selPartyId) || {};
        const prevRec = s.editChallanId ? DK().getSync(DK().KEYS.CHALLANS).find((c) => c.id === s.editChallanId) : null;
        const html = buildChallanA4HTML({
            firmId: s.selFirmId,
            firmName: document.getElementById('ch-firm')?.value || '',
            slipFrom: (document.getElementById('ch-slip-from')?.value || '').trim(),
            partyId: s.selPartyId,
            partyName: document.getElementById('ch-party')?.value || '',
            city: p.city || prevRec?.city || '',
            address: document.getElementById('ch-addr')?.value || '',
            mob: document.getElementById('ch-mob')?.value || '',
            gst: document.getElementById('ch-gst')?.value || '',
            no: document.getElementById('ch-no')?.value || '-',
            date: document.getElementById('ch-date')?.value || IF.today(),
            marka: document.getElementById('ch-marka')?.value || '-',
            transport: (document.getElementById('ch-tr')?.value || '').trim(),
            remarks: (document.getElementById('ch-rem')?.value || '').trim(),
            items: s.chBatch
        });
        openChallanPrintWin(html);
    };

    IF.chPrintSaved = (chId) => {
        const rec = DK().getSync(DK().KEYS.CHALLANS).find((c) => c.id === chId);
        if (!rec) return IF.toast('⚠️ Challan nahi mila!');
        openChallanPrintWin(buildChallanA4HTML(rec));
    };
})();
