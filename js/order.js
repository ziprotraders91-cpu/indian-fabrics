(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;
    const O = () => IF._ORD;

    function bindEsc() {
        const { s, setWideMode } = O();
        IF.onEsc = () => {
            const pm = document.getElementById('of-photo-modal');
            if (pm && pm.style.display === 'flex') { IF.ofClosePhotoChoice(); return; }
            if (s.view === 'form') {
                if (s.editItemIdx >= 0) { IF.ofCancelItemEdit(); return; }
                setWideMode(false);
                if (typeof s.externalBack === 'function') {
                    const cb = s.externalBack; s.externalBack = null; s.editOrderId = ''; cb(); return;
                }
                s.view = s.fromRegister ? 'register' : 'choice';
                s.editOrderId = ''; s.fromRegister = false; render();
            } else if (s.view === 'register') {
                if (s.regDetailOrderId) { s.regDetailOrderId = ''; render(); return; }
                setWideMode(false); s.view = 'choice'; render();
            } else {
                setWideMode(false); IF.openGateway();
            }
        };
    }

    IF.openOrderForm = async (ordId = '', opts = {}) => {
        const { s, ensureOrderStyles, ensurePhotoModalAndPickers, loadDesignImages } = O();
        ensureOrderStyles();
        ensurePhotoModalAndPickers();
        try { await Promise.all([DK().preloadDukan(), loadDesignImages()]); }
        catch (err) { console.error('[order:openOrderForm]', err); IF.toast(`⚠️ Data load error: ${err?.message || 'Error'}`); }
        IF.screen = 'dk-order';
        IF.onCustomFieldEnter = null;
        s.externalBack = typeof opts.onBack === 'function' ? opts.onBack : null;
        s.editItemIdx = -1;
        s.pendingEntryPhoto = '';
        bindEsc();

        if (ordId) {
            const ord = DK().getSync(DK().KEYS.ORDERS).find((o) => o.id === ordId);
            if (ord) {
                s.view = 'form'; s.fromRegister = Boolean(opts.fromReg);
                s.editOrderId = ord.id; s.selFirmId = ord.firmId || ''; s.selPartyId = ord.partyId || '';
                s.batch = (ord.items || []).map((x) => ({ unit: 'Pcs', pcsPerUnit: '', disc: '', ...x }));
                render('of-cur-name', ord);
                return;
            }
        }

        s.view = 'choice'; s.choiceIdx = 0; s.fromRegister = false; s.editOrderId = '';
        s.regDetailOrderId = ''; s.selFirmId = ''; s.selPartyId = ''; s.batch = [];
        s.regSearch = ''; s.regPage = 1; s.regNav = 0;
        render();
    };

    IF.openOrderEdit = (ordId, onBack = null) => IF.openOrderForm(ordId, { onBack });
    IF.ofEditFromReg = (ordId) => IF.openOrderForm(ordId, { fromReg: true });

    IF.ofOpenChoice = (idx) => {
        const s = O().s;
        s.choiceIdx = idx; s.fromRegister = false; s.externalBack = null;
        s.editOrderId = ''; s.editItemIdx = -1; s.pendingEntryPhoto = ''; s.regDetailOrderId = '';
        if (idx === 0) {
            s.view = 'form'; s.selFirmId = ''; s.selPartyId = ''; s.batch = [];
            render('of-firm', null);
        } else {
            s.view = 'register'; s.regPage = 1; s.regNav = 0; render();
        }
    };

    IF.ofBackToChoice = () => {
        const s = O().s;
        s.view = 'choice'; s.editOrderId = ''; s.editItemIdx = -1;
        s.pendingEntryPhoto = ''; s.regDetailOrderId = ''; s.fromRegister = false; s.externalBack = null;
        render();
    };

    window.dkOfRegPage = (p) => { const s = O().s; s.regPage = p; s.regNav = 0; render(); };

    /* ========================================================================
       1. CHOICE MENU
    ======================================================================== */
    function renderChoiceScreen() {
        const { s, setWideMode } = O();
        setWideMode(false);
        const orders = DK().getSync(DK().KEYS.ORDERS);
        const pendCnt = orders.filter((o) => o.status !== 'Complete').length;
        const compCnt = orders.filter((o) => o.status === 'Complete').length;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">📝 Order Form Menu</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">Fast Order lein (Sticky Unit + Saree Photos + Normal/Photo Print) ya Order Register dekhein</div>
            </div>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 0 ? 'active' : ''}" onclick="IF.ofOpenChoice(0)">
                <span>📝 <span class="if-gw-key">O</span>rder Form (New Batch Entry)</span><span class="if-cnt-pill">${pendCnt} Pend</span>
            </button>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 1 ? 'active' : ''}" onclick="IF.ofOpenChoice(1)">
                <span>📋 Order <span class="if-gw-key">R</span>egister (All Saved Orders)</span><span class="if-cnt-pill">${orders.length}</span>
            </button>
        `;

        IF.renderShell('<h2>Order Form</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [O / R] Shortcut · [Esc] Gateway');
        IF.renderSide('Orders Summary', `${orders.length} Saved`, [
            { label: 'Order Form', meta: 'Normal + Photo A4 Print', active: s.choiceIdx === 0 },
            { label: 'Order Register', meta: `${orders.length} Saved`, active: s.choiceIdx === 1 },
            { label: 'Pending Orders', meta: `${pendCnt} Baki` },
            { label: 'Complete Orders', meta: `${compCnt} Done` }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.choiceIdx, setIdx: (i) => { s.choiceIdx = i; },
                onEnter: (i) => IF.ofOpenChoice(i),
                onKey: (k) => { if (k === 'o') { IF.ofOpenChoice(0); return true; } if (k === 'r') { IF.ofOpenChoice(1); return true; } return false; }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.choiceIdx]?.focus(), 20);
    }

    /* ========================================================================
       2. COMPACT ORDER REGISTER + CLICK-TO-OPEN DETAIL VIEW
    ======================================================================== */
    function renderOrderDetailView(ord) {
        const { s, setWideMode, getItemPhoto, formatItemQtyHTML, calcOrderTotals } = O();
        setWideMode(false);
        const prog = DK().getOrderProgress(ord);
        const tot = calcOrderTotals(ord.items, ord.billDisc, ord.totalRate);
        const isDone = ord.status === 'Complete';
        const escId = IF.esc(ord.id);
        const canChallan = !isDone && typeof IF.loadOrderInChallan === 'function';
        const statusPill = isDone
            ? `<span style="background:#dcfce7;color:#15803d;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:800;">Complete</span>`
            : `<span style="background:#fef2f2;color:#b91c1c;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:800;">Pending</span>`;

        IF.ofCloseRegDetail = () => { s.regDetailOrderId = ''; render(); };

        const headL = `
            <h2>Order #${IF.esc(ord.no)} — ${IF.esc(ord.partyName)}</h2>
            ${statusPill}
            <button type="button" class="if-tab" onclick="IF.ofEditFromReg('${escId}')">✏️ Edit Order</button>
            <button type="button" class="if-tab" onclick="IF.ofPrintSaved('${escId}','normal')">🖨️ Print A4</button>
            <button type="button" class="if-tab" onclick="IF.ofPrintSaved('${escId}','photo')">🖼️ Photo Print</button>
            ${canChallan ? `<button type="button" class="if-btn-gold" style="padding:5px 10px;font-size:11.5px;" onclick="IF.loadOrderInChallan('${IF.esc(ord.partyId)}','${escId}')">Challan →</button>` : ''}
            <button type="button" class="if-btn" onclick="IF.ofCloseRegDetail()">← List [Esc]</button>
        `;

        const left = `
            <div style="background:var(--if-cream); border:1.5px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:12px; display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:8px; font-size:12px;">
                <div><strong>Firm:</strong> ${IF.esc(ord.firmName || '-')}<br><small>${IF.esc(ord.firmEmail || '')}</small></div>
                <div><strong>Party:</strong> ${IF.esc(ord.partyName)}<br><small>${IF.esc(ord.partyAddress || '-')} · Mob: ${IF.esc(ord.partyMob || '-')}</small></div>
                <div><strong>Date:</strong> ${IF.fmtDate(ord.date)}<br><strong>Marka:</strong> ${IF.esc(ord.marka || '-')} · <strong>GST:</strong> ${IF.esc(ord.gst || '-')}</div>
                <div><strong>Transport:</strong> ${IF.esc(ord.transport || '-')}<br><strong>Agent:</strong> ${IF.esc(ord.agent || '-')} · <strong>Pack:</strong> ${IF.esc(ord.pack || '-')}</div>
            </div>

            <div class="table-responsive"><table class="if-tbl">
                <thead><tr><th style="width:32px;">#</th><th style="width:44px;">Pic</th><th>Design</th><th>Ordered</th><th>Rate / Disc</th><th>Fold / Cancel</th><th style="text-align:right;">Gaya</th><th style="text-align:right;">Baki</th></tr></thead>
                <tbody>${(ord.items || []).map((it, idx) => {
                    const pr = prog.items[idx] || { ordered: it.qty, sent: 0, baki: it.qty };
                    const pic = getItemPhoto(it), rt = IF.num(it.rate);
                    return `<tr>
                        <td>${idx + 1}</td>
                        <td>${pic ? `<img class="if-ord-thumb" src="${pic}" alt="">` : '<span style="color:var(--if-muted);">-</span>'}</td>
                        <td><strong>${IF.esc(it.name)}</strong></td>
                        <td>${formatItemQtyHTML(it)}</td>
                        <td>${rt > 0 ? `₹${rt}` : '-'}${it.disc ? `<br><small>Disc: ${IF.esc(it.disc)}</small>` : ''}</td>
                        <td><small>${IF.esc(it.fold || '-')}</small><br><b>${IF.esc(it.cancel || '-')}</b></td>
                        <td style="text-align:right; color:#15803d;"><strong>${pr.sent}</strong></td>
                        <td style="text-align:right; color:#b91c1c;"><strong>${pr.baki}</strong></td>
                    </tr>`;
                }).join('')}</tbody>
            </table></div>

            ${prog.challans.length ? `<div class="if-sec">Dispatched Challans (${prog.challans.length})</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">${prog.challans.map((c) => `<div style="background:var(--if-cream);border:1px solid var(--if-gold);border-radius:8px;padding:6px 10px;font-size:11.5px;"><strong>🚚 Ch #${IF.esc(c.no)}</strong> (${IF.fmtDate(c.date)}) — ${(c.items || []).map((ci) => `${IF.esc(ci.name)}: ${ci.qty}`).join(', ')}</div>`).join('')}</div>` : ''}

            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:12px; padding-top:10px; border-top:1px solid var(--if-border);">
                <div style="font-size:12.5px; color:var(--if-primary);">
                    <strong>${(ord.items || []).length} Items · ${IF.esc(tot.unitSummary)}</strong>
                    ${ord.billDisc ? ` · Bill Disc: <b>${IF.esc(ord.billDisc)}</b>` : ''}${tot.netTotal > 0 ? ` · Net: <b>₹${tot.netTotal.toFixed(0)}</b>` : ''}
                    ${ord.remarks ? `<br><small>Remarks: ${IF.esc(ord.remarks)}</small>` : ''}
                </div>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-del" onclick="IF.ofDeleteOrder('${escId}')">🗑️ Delete Order</button>
                    <button type="button" class="if-btn-gold" onclick="IF.ofEditFromReg('${escId}')">✏️ Edit / Add Photo</button>
                </div>
            </div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete Order?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell(headL, left, '[E] Edit Order · [P] Print A4 · [Esc] Order Register List');
        IF.renderSide(`Order #${ord.no}`, IF.fmtDate(ord.date), [
            { label: 'Total Items', meta: `${(ord.items || []).length} Designs`, active: true },
            { label: 'Summary', meta: tot.unitSummary },
            { label: 'Dispatched Challans', meta: `${prog.challans.length} Challan` },
            ...(tot.netTotal > 0 ? [{ label: 'Order Value', meta: `₹ ${tot.netTotal.toFixed(0)}` }] : [])
        ], false);

        IF.bindFormControls({
            listNav: { selector: '#if-left tr', getIdx: () => 0, setIdx: () => {}, onKey: (k) => { if (k === 'e') { IF.ofEditFromReg(ord.id); return true; } if (k === 'p') { IF.ofPrintSaved(ord.id, 'normal'); return true; } return false; } }
        });
    }

    function renderRegisterScreen() {
        const { s, setWideMode, getItemPhoto, calcOrderTotals } = O();
        setWideMode(false);
        const orders = DK().getSync(DK().KEYS.ORDERS).slice().reverse();

        if (s.regDetailOrderId) {
            const target = orders.find((o) => o.id === s.regDetailOrderId);
            if (target) return renderOrderDetailView(target);
            s.regDetailOrderId = '';
        }

        const getFiltered = () => {
            const q = s.regSearch.trim().toLowerCase();
            return !q ? orders : orders.filter((o) => `${DK().getOrderProgress(o).searchText} ${o.status || ''} ${o.firmName || ''} ${o.firmEmail || ''}`.toLowerCase().includes(q));
        };

        const showRegSide = (ord) => {
            if (!ord) return IF.renderSide('Order Register', '0', [], false);
            const prog = DK().getOrderProgress(ord);
            const tot = calcOrderTotals(ord.items, ord.billDisc, ord.totalRate);
            IF.renderSide(`Order #${ord.no}`, `${IF.fmtDate(ord.date)} · ${ord.status || 'Pending'}`, [
                { label: `Party: ${ord.partyName}`, meta: `Marka: ${ord.marka || '-'}`, active: true },
                ...(ord.showTotalInPrint && tot.netTotal > 0 ? [{ label: `Total Rate${ord.billDisc ? ` (Disc ${ord.billDisc})` : ''}`, meta: `₹${tot.netTotal.toFixed(0)}` }] : []),
                ...prog.items.map((x, idx) => {
                    const it = ord.items?.[idx] || {}, u = it.unit || 'Pcs', ppu = Math.round(IF.num(it.pcsPerUnit));
                    return { label: `${getItemPhoto(it) ? '📷 ' : ''}${x.name}`, meta: `Gaya ${x.sent}/${x.ordered} ${u}${(u === 'Set' || u === 'Bale') && ppu > 0 ? ` (1×${ppu})` : ''} · Baki ${x.baki}` };
                }),
                ...prog.challans.map((c) => ({ label: `🚚 Ch #${c.no} (${IF.fmtDate(c.date)})`, meta: (c.items || []).map((ci) => `${ci.name}:${ci.qty}`).join(', ') }))
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, s.regPage, 25);
            if (pg.pages && s.regPage > pg.pages) { s.regPage = pg.pages; pg = IF.paginate(flt, s.regPage, 25); }
            if (s.regNav >= pg.rows.length) s.regNav = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('of-reg-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((o, i) => {
                    const prog = DK().getOrderProgress(o), tot = calcOrderTotals(o.items, o.billDisc, o.totalRate), isDone = o.status === 'Complete';
                    const badge = isDone ? `<span style="background:#dcfce7;color:#15803d;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:800;">Complete</span>` : `<span style="background:#fef2f2;color:#b91c1c;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:800;">Pending</span>`;
                    const totSent = prog.items.reduce((a, x) => a + IF.num(x.sent), 0), totBaki = prog.items.reduce((a, x) => a + IF.num(x.baki), 0);
                    const escId = IF.esc(o.id), canCh = !isDone && typeof IF.loadOrderInChallan === 'function';
                    return `<tr class="if-nav-row ${i === s.regNav ? 'active' : ''}" onclick="IF.ofOpenRegDetail('${escId}')">
                        <td style="white-space:nowrap;"><strong>#${IF.esc(o.no)}</strong><br><small>${IF.fmtDate(o.date)}</small> ${badge}</td>
                        <td><strong>${IF.esc(o.partyName)}</strong><br><small>Marka: ${IF.esc(o.marka || '-')}${o.agent ? ` · ${IF.esc(o.agent)}` : ''}</small></td>
                        <td><strong>${(o.items || []).length} Items</strong> · <small>${IF.esc(tot.unitSummary)}</small><br><small><span style="color:#15803d;font-weight:700;">Gaya ${totSent}</span> | <span style="color:#b91c1c;font-weight:700;">Baki ${totBaki}</span>${prog.challans.length ? ` · 🚚 ${prog.challans.length} Ch` : ''}${o.showTotalInPrint && tot.netTotal > 0 ? ` · ₹${tot.netTotal.toFixed(0)}` : ''}</small></td>
                        <td style="white-space:nowrap; text-align:right;">
                            <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofOpenRegDetail('${escId}')">Open</button>
                            <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofEditFromReg('${escId}')">✏️</button>
                            <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${escId}','normal')">🖨️</button>
                            <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${escId}','photo')">🖼️</button>
                            <button type="button" class="if-btn-del" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofDeleteOrder('${escId}')">🗑️</button>
                            ${canCh ? `<button type="button" class="if-btn-gold" style="padding:3px 8px;font-size:11px;" onclick="event.stopPropagation(); IF.loadOrderInChallan('${IF.esc(o.partyId)}','${escId}')">Challan →</button>` : ''}
                        </td>
                    </tr>`;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi saved order nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('of-reg-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkOfRegPage');
            showRegSide(pg.rows[s.regNav]);
        };

        IF.ofOpenRegDetail = (ordId) => { s.regDetailOrderId = ordId; render(); };

        IF.renderShell(`<h2>Order Register (${orders.length})</h2><button type="button" class="if-tab" onclick="IF.ofOpenChoice(0)">+ New Order Form</button><button type="button" class="if-btn" onclick="IF.ofBackToChoice()">← Menu</button>`, `
            <div class="if-row"><label>🔍 Universal Search :</label><input id="of-reg-q" value="${IF.esc(s.regSearch)}" placeholder="Order #, Party, Marka, Design, Agent, Date, Challan #..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Order # / Status</th><th>Party / Marka</th><th>Items Summary</th><th style="text-align:right;">Action</th></tr></thead><tbody id="of-reg-tb"></tbody></table></div>
            <div id="of-reg-pg"></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete Order?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `, '[↑ ↓] Row Chunein · [Enter] Detail Kholein · [/] Search · [Esc] Menu');
        drawRows();

        const qEl = document.getElementById('of-reg-q');
        if (qEl) { qEl.addEventListener('input', () => { s.regSearch = qEl.value; s.regPage = 1; s.regNav = 0; drawRows(); }); qEl.focus(); }

        IF.bindFormControls({
            listNav: {
                selector: '#of-reg-tb .if-nav-row', searchId: 'of-reg-q',
                getIdx: () => s.regNav, setIdx: (i) => { s.regNav = i; },
                onHighlight: (i) => showRegSide(IF.paginate(getFiltered(), s.regPage, 25).rows[i]),
                onEnter: (i) => { const row = IF.paginate(getFiltered(), s.regPage, 25).rows[i]; if (row) IF.ofOpenRegDetail(row.id); }
            }
        });
    }

    /* ========================================================================
       3. WIDE ORDER FORM (STICKY UNIT + CAMERA/GALLERY + PHOTO PRINT)
    ======================================================================== */
    function applyFirmToHeader(f) {
        const { getFirmEmail } = O();
        const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setV('of-firm', f?.name || '');
        setT('of-firm-info', f ? `GSTIN: ${f.gst || '-'} · ${[f.address, f.city].filter(Boolean).join(', ')}` : 'Side List se Apni Firm chunein');
        setT('of-firm-ph', f?.mob ? `Mob: ${f.mob}` : '');
        setV('of-firm-email', getFirmEmail(f));
        setT('of-firm-for', `For: ${f?.name || '-'}`);
    }

    function syncUnitPcsBox(clearPcsIfNormal = false) {
        const entryBar = document.getElementById('of-entry-bar');
        const unEl = document.getElementById('of-cur-unit');
        const pcsWrap = document.getElementById('of-cur-pcs-wrap');
        const pcsEl = document.getElementById('of-cur-pcs');
        const pcsLbl = document.getElementById('of-cur-pcs-lbl');
        if (!unEl || !pcsWrap || !pcsEl) return;

        const u = unEl.value, isSetOrBale = (u === 'Set' || u === 'Bale');
        pcsWrap.style.display = isSetOrBale ? '' : 'none';
        if (entryBar) entryBar.classList.toggle('has-pcs', isSetOrBale);
        if (isSetOrBale) {
            pcsEl.placeholder = u === 'Set' ? '10 / 12' : 'Pcs/Bale';
            if (pcsLbl) pcsLbl.textContent = `1 ${u} = Pcs (Opt)`;
        } else if (clearPcsIfNormal) {
            pcsEl.value = '';
        }
    }

    function syncEntryPhotoBtn() {
        const { s, normImgKey } = O();
        const btn = document.getElementById('of-cur-photo-btn');
        if (!btn) return;
        const nm = normImgKey(document.getElementById('of-cur-name')?.value || '');
        const has = Boolean(s.pendingEntryPhoto || (nm && s.designImages[nm]));
        btn.classList.toggle('has-img', has);
        btn.textContent = has ? '📷 ✓' : '📷';
    }

    function syncItemEditBtn() {
        const s = O().s;
        const btn = document.getElementById('of-add-btn'), cBtn = document.getElementById('of-cancel-item-btn');
        if (btn) btn.textContent = s.editItemIdx >= 0 ? '✓ Update' : '+ Add';
        if (cBtn) cBtn.style.display = s.editItemIdx >= 0 ? '' : 'none';
    }

    function clearItemInputs(keepStickyUnit = true) {
        const s = O().s;
        ['of-cur-name', 'of-cur-qty', 'of-cur-rate', 'of-cur-disc', 'of-cur-fold', 'of-cur-cancel'].forEach((id) => {
            const el = document.getElementById(id); if (el) el.value = '';
        });
        if (!keepStickyUnit) {
            const u = document.getElementById('of-cur-unit'); if (u) u.value = 'Pcs';
            const p = document.getElementById('of-cur-pcs'); if (p) p.value = '';
        }
        s.pendingEntryPhoto = '';
        syncUnitPcsBox(!keepStickyUnit);
        syncItemEditBtn();
        syncEntryPhotoBtn();
    }

    function renderBatchTable() {
        const { s, getItemPhoto, getEffectiveBillingQty, parseDiscAmt, formatItemQtyHTML, calcOrderTotals } = O();
        const tb = document.getElementById('of-items-tb'), totEl = document.getElementById('of-batch-tot');
        if (!tb) return;

        const billDiscRaw = document.getElementById('of-disc')?.value || '';
        const manualTotRate = document.getElementById('of-tot-rate')?.value || '';
        const showTot = Boolean(document.getElementById('of-show-total')?.checked);
        const tot = calcOrderTotals(s.batch, billDiscRaw, manualTotRate);
        const amtTxt = (showTot && tot.netTotal > 0)
            ? ` · Total Rate ₹${tot.netTotal.toFixed(0)}${(tot.itemDiscTotal + tot.billDiscAmt) > 0 && tot.manualNum <= 0 ? ` (Disc ₹${(tot.itemDiscTotal + tot.billDiscAmt).toFixed(0)})` : ''}`
            : (billDiscRaw ? ` · Bill Disc: ${billDiscRaw}` : '');
        if (totEl) totEl.textContent = `Total: ${s.batch.length} Designs · ${tot.unitSummary}${amtTxt}`;

        tb.innerHTML = s.batch.length ? s.batch.map((r, i) => {
            const rateNum = IF.num(r.rate), effQ = getEffectiveBillingQty(r), lineGross = effQ * rateNum;
            const lineNet = Math.max(0, lineGross - parseDiscAmt(r.disc, lineGross, effQ, true));
            const pic = getItemPhoto(r);
            const photoCell = pic
                ? `<img class="if-ord-thumb" src="${pic}" alt="" onclick="event.stopPropagation(); IF.ofOpenPhotoChoice(${i})" title="Camera/Gallery se photo badlein">`
                : `<button type="button" class="if-btn" style="padding:2px 7px;" onclick="event.stopPropagation(); IF.ofOpenPhotoChoice(${i})" title="Camera ya Gallery se photo lagayein">📷</button>`;
            return `<tr class="${i === s.editItemIdx ? 'editing' : ''}" onclick="IF.ofEditRow(${i})" style="cursor:pointer;" title="Click to Edit Item">
                <td style="text-align:center;">${i + 1}</td>
                <td>${photoCell}</td>
                <td><strong>${IF.esc(r.name)}</strong></td>
                <td>${formatItemQtyHTML(r)}</td>
                <td>${rateNum > 0 ? `${rateNum}${(showTot && lineNet > 0) ? `<br><small style="color:var(--if-muted);">₹${lineNet.toFixed(0)}</small>` : ''}` : '-'}</td>
                <td>${IF.esc(r.disc || '-')}</td>
                <td>${IF.esc(r.fold || '-')}</td>
                <td><strong>${IF.esc(r.cancel)}</strong></td>
                <td style="text-align:center; white-space:nowrap;">
                    <button type="button" class="if-btn" style="padding:2px 6px;" onclick="event.stopPropagation(); IF.ofEditRow(${i})">✏️</button>
                    <button type="button" class="if-btn-del" style="padding:2px 6px;" onclick="event.stopPropagation(); IF.ofDelRow(${i})">✕</button>
                </td>
            </tr>`;
        }).join('') : `<tr><td colspan="9" style="text-align:center; padding:12px; color:var(--if-muted);">Item → Unit (Sticky) → Qnty → Rate (Opt) → Disc → Fold → Cancel Colors</td></tr>`;
    }

    O().refreshEntryPhoto = syncEntryPhotoBtn;
    O().refreshBatchTable = renderBatchTable;

    IF.ofEditRow = (i) => {
        const { s, getItemPhoto } = O();
        const r = s.batch[i];
        if (!r) return;
        s.editItemIdx = i;
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal('of-cur-name', r.name || ''); setVal('of-cur-unit', r.unit || 'Pcs');
        setVal('of-cur-qty', r.qty || ''); setVal('of-cur-pcs', r.pcsPerUnit || '');
        setVal('of-cur-rate', IF.num(r.rate) > 0 ? r.rate : ''); setVal('of-cur-disc', r.disc || '');
        setVal('of-cur-fold', (r.fold && r.fold !== '-') ? r.fold : '');
        setVal('of-cur-cancel', (r.cancel && r.cancel !== '-') ? r.cancel : '');
        s.pendingEntryPhoto = getItemPhoto(r);
        syncUnitPcsBox(false); syncItemEditBtn(); syncEntryPhotoBtn(); renderBatchTable();
        IF.focusField('of-cur-name');
    };

    IF.ofCancelItemEdit = () => { O().s.editItemIdx = -1; clearItemInputs(true); renderBatchTable(); IF.focusField('of-cur-name'); };

    IF.ofAddBatchItem = async () => {
        const { s, saveDesignImage, formatItemQtyText } = O();
        const name = DK().norm(document.getElementById('of-cur-name')?.value || '');
        const unit = String(document.getElementById('of-cur-unit')?.value || 'Pcs').trim() || 'Pcs';
        const qty = Math.round(IF.num(document.getElementById('of-cur-qty')?.value));
        const pcVal = Math.round(IF.num(document.getElementById('of-cur-pcs')?.value));
        const pcsPerUnit = (unit === 'Set' || unit === 'Bale') && pcVal > 0 ? pcVal : '';
        if (!name) { IF.toast('⚠️ Item / Design naam bharein!'); return IF.focusField('of-cur-name'); }
        if (qty <= 0) { IF.toast('⚠️ Qnty (> 0) bharein!'); return IF.focusField('of-cur-qty'); }

        if (s.pendingEntryPhoto) await saveDesignImage(name, s.pendingEntryPhoto);

        const rateVal = Math.max(0, IF.num(document.getElementById('of-cur-rate')?.value));
        const discVal = (document.getElementById('of-cur-disc')?.value || '').trim();
        const sideFold = (document.getElementById('of-fold')?.value || '').trim();
        const foldVal = (document.getElementById('of-cur-fold')?.value || sideFold || '-').trim() || '-';
        const cancelVal = (document.getElementById('of-cur-cancel')?.value || '-').trim() || '-';
        const itemObj = { name, qty, unit, pcsPerUnit, rate: rateVal, disc: discVal, fold: foldVal, cancel: cancelVal };

        if (s.editItemIdx >= 0 && s.batch[s.editItemIdx]) {
            s.batch[s.editItemIdx] = itemObj; s.editItemIdx = -1;
            clearItemInputs(true); renderBatchTable();
            IF.toast(`✅ Updated: ${name} (${formatItemQtyText(itemObj)})`);
            return IF.focusField('of-cur-name');
        }

        const existing = s.batch.findIndex((b) => b.name === name && (b.unit || 'Pcs') === unit && String(b.pcsPerUnit || '') === String(pcsPerUnit) && b.fold === foldVal && b.cancel === cancelVal && (b.disc || '') === discVal);
        if (existing >= 0) { s.batch[existing].qty = IF.num(s.batch[existing].qty) + qty; if (rateVal > 0) s.batch[existing].rate = rateVal; }
        else s.batch.push(itemObj);

        clearItemInputs(true); renderBatchTable();
        IF.toast(`✅ Added: ${name} (${formatItemQtyText(itemObj)})`);
        IF.focusField('of-cur-name');
    };

    IF.ofDelRow = (i) => {
        const s = O().s;
        if (s.editItemIdx === i) { s.editItemIdx = -1; clearItemInputs(true); }
        else if (s.editItemIdx > i) s.editItemIdx -= 1;
        s.batch.splice(i, 1); renderBatchTable(); IF.focusField('of-cur-name');
    };

    function renderForm(focusId = 'of-firm', ord = null) {
        const { s, getFirmEmail, normImgKey, getItemPhoto, formatItemQtyText, setWideMode, getNextOrderNo } = O();
        const firms = DK().getSync(DK().KEYS.FIRMS), parties = DK().getSync(DK().KEYS.PARTIES);
        const orders = DK().getSync(DK().KEYS.ORDERS), designOpts = DK().getSellableDesignOptions();
        const fObj = s.selFirmId ? (firms.find((x) => x.id === s.selFirmId) || {}) : {};
        const firmEmailVal = ord ? (ord.firmEmail ?? getFirmEmail(fObj)) : getFirmEmail(fObj);
        const nextNo = ord ? ord.no : getNextOrderNo(), showTotChecked = Boolean(ord?.showTotalInPrint);
        const firstUnit = ord?.items?.[0]?.unit || 'Pcs', firstPcs = ord?.items?.[0]?.pcsPerUnit || '';

        const headL = `<h2>Order Form (${ord ? `Edit #${IF.esc(ord.no)}` : 'Wide Batch Mode'})</h2>
            <button type="button" class="if-tab" onclick="IF.ofOpenChoice(1)">📋 Order Register (${orders.length})</button>
            <button type="button" class="if-btn" onclick="IF.ofBackToChoice()">← Menu</button>`;

        const left = `
            <div class="if-ord-book">
                <div class="if-ord-hdr">
                    <div>
                        <input id="of-firm" value="${IF.esc(ord ? (ord.firmName || fObj.name || '') : '')}" placeholder="Apni Firm chunein (Side List)..." style="border:none;border-bottom:1.5px dashed var(--if-primary);border-radius:0;font-size:16px;font-weight:800;color:var(--if-primary);background:transparent;width:270px;" autocomplete="off">
                        <div id="of-firm-info" style="font-size:10.5px;color:var(--if-muted);font-weight:700;margin-top:2px;">${ord && fObj.name ? IF.esc(`GSTIN: ${fObj.gst || '-'} · ${[fObj.address, fObj.city].filter(Boolean).join(', ')}`) : 'Side List se Apni Firm chunein'}</div>
                    </div>
                    <div style="text-align:right;">
                        <strong style="font-size:14.5px;color:var(--if-primary);letter-spacing:0.6px;">ORDER FORM ${ord ? '(EDIT)' : ''}</strong>
                        <div id="of-firm-ph" style="font-size:10.5px;color:var(--if-muted);font-weight:700;">${ord && fObj.mob ? 'Mob: ' + IF.esc(fObj.mob) : ''}</div>
                        <div style="display:flex;align-items:center;justify-content:flex-end;gap:4px;margin-top:2px;">
                            <small style="font-size:10.5px;color:var(--if-primary);font-weight:700;">Email:</small>
                            <input id="of-firm-email" type="email" value="${IF.esc(firmEmailVal)}" placeholder="firm@email.com" style="border:none;border-bottom:1px dashed var(--if-gold);border-radius:0;font-size:11px;font-weight:600;color:var(--if-text);background:transparent;padding:1px 3px;width:190px;text-align:right;">
                        </div>
                    </div>
                </div>

                <div class="if-ord-grid">
                    <div class="if-ord-main">
                        <div class="if-ord-ms"><strong style="color:var(--if-primary);font-size:13px;">M/s.</strong><input id="of-party" value="${IF.esc(ord?.partyName || '')}" placeholder="Party naam likhein ya Side List se chunein..." autocomplete="off"></div>
                        <div style="padding:5px 10px;border-bottom:1.5px solid var(--if-primary);display:grid;grid-template-columns:1.5fr 0.8fr;gap:8px;background:#fffdfb;">
                            <div style="display:flex;align-items:center;gap:5px;font-size:11.5px;"><strong style="color:var(--if-primary);">Add:</strong><input id="of-party-addr" value="${IF.esc(ord?.partyAddress || '')}" placeholder="Party Address &amp; City" style="flex:1;border:none;border-bottom:1px dashed var(--if-gold);border-radius:0;font-size:11.5px;background:transparent;padding:3px;"></div>
                            <div style="display:flex;align-items:center;gap:5px;font-size:11.5px;"><strong style="color:var(--if-primary);">Mob:</strong><input id="of-party-mob" value="${IF.esc(ord?.partyMob || '')}" placeholder="Mobile No." style="flex:1;border:none;border-bottom:1px dashed var(--if-gold);border-radius:0;font-size:11.5px;background:transparent;padding:3px;"></div>
                        </div>

                        <div id="of-entry-bar" class="if-ord-entry">
                            <div><label>Item / Design</label><input id="of-cur-name" placeholder="Design..." autocomplete="off"></div>
                            <div><label>Unit</label><select id="of-cur-unit"><option value="Pcs" ${firstUnit === 'Pcs' ? 'selected' : ''}>Pcs</option><option value="Set" ${firstUnit === 'Set' ? 'selected' : ''}>Set</option><option value="Bale" ${firstUnit === 'Bale' ? 'selected' : ''}>Bale</option></select></div>
                            <div><label>Qnty</label><input id="of-cur-qty" type="number" min="1" placeholder="0"></div>
                            <div id="of-cur-pcs-wrap" style="display:none;"><label id="of-cur-pcs-lbl">1 Set = Pcs</label><input id="of-cur-pcs" type="number" min="1" value="${IF.esc(firstPcs)}" placeholder="10 / 12"></div>
                            <div><label>Rate (Opt)</label><input id="of-cur-rate" type="number" min="0" placeholder="Opt"></div>
                            <div><label>Disc (% / ₹)</label><input id="of-cur-disc" placeholder="5% / 20" autocomplete="off"></div>
                            <div><label>Fold</label><input id="of-cur-fold" value="" placeholder="Fold..." autocomplete="off"></div>
                            <div><label>Cancel Colors</label><input id="of-cur-cancel" placeholder="Red, Green, Blue..." autocomplete="off"></div>
                            <div style="display:flex;gap:4px;">
                                <button type="button" id="of-cur-photo-btn" class="if-ord-pbtn" onclick="IF.ofOpenPhotoChoice('entry')" title="Camera ya Gallery se Photo lagayein">📷</button>
                                <button type="button" id="of-add-btn" class="if-btn-gold" style="padding:7px 10px;font-size:11.5px;white-space:nowrap;" onclick="IF.ofAddBatchItem()">+ Add</button>
                                <button type="button" id="of-cancel-item-btn" class="if-btn" style="display:none;padding:7px 8px;font-size:11.5px;" onclick="IF.ofCancelItemEdit()" title="Cancel Item Edit">✕</button>
                            </div>
                        </div>

                        <div style="max-height:240px;overflow-y:auto;"><table class="if-ord-tbl">
                            <thead><tr><th style="width:32px;">S.No</th><th style="width:46px;">Photo</th><th>Particulars</th><th style="width:115px;">Qnty / Pcs</th><th style="width:64px;">Rate</th><th style="width:54px;">Disc</th><th style="width:88px;">Fold</th><th style="width:130px;">Cancel</th><th style="width:64px;">Edit/Del</th></tr></thead>
                            <tbody id="of-items-tb"></tbody>
                        </table></div>

                        <div style="margin-top:auto;padding:7px 10px;border-top:1.5px solid var(--if-primary);background:var(--if-cream);display:flex;justify-content:space-between;font-size:11.5px;color:var(--if-primary);flex-wrap:wrap;gap:6px;">
                            <strong id="of-batch-tot">Total: 0 Designs · 0 Pcs</strong>
                            <strong id="of-firm-for">For: ${IF.esc(ord?.firmName || fObj.name || '-')}</strong>
                        </div>
                    </div>

                    <div class="if-ord-side">
                        <div class="if-ord-2"><div><label>No.</label><input id="of-no" value="${IF.esc(nextNo)}" placeholder="Order No."></div><div><label>Date</label><input id="of-date" type="date" value="${ord?.date || IF.today()}"></div></div>
                        <div class="if-ord-box"><label>Tin No. / GSTIN</label><input id="of-tin" value="${IF.esc(ord?.gst || '')}" placeholder="TIN / GST"></div>
                        <div class="if-ord-box"><label>Marka / Through</label><input id="of-marka" value="${IF.esc(ord?.marka || '')}" placeholder="Marka"></div>
                        <div class="if-ord-box"><label>Transport</label><input id="of-tr" value="${IF.esc(ord?.transport || '')}" placeholder="Transport"></div>
                        <div class="if-ord-box"><label>Agent Name</label><input id="of-agent" value="${IF.esc(ord?.agent || '')}" placeholder="Agent Name"></div>
                        <div class="if-ord-box"><label>Box / Paper / No Box</label><input id="of-pack" value="${IF.esc(ord?.pack || 'Box')}" autocomplete="off"></div>
                        <div class="if-ord-box"><label>Fold (Optional)</label><input id="of-fold" value="${IF.esc(ord?.fold && ord.fold !== '-' ? ord.fold : '')}" placeholder="Fold..." autocomplete="off"></div>
                        <div class="if-ord-box"><label>Bill Disc (% / ₹)</label><input id="of-disc" value="${IF.esc(ord?.billDisc || '')}" placeholder="e.g. 5% or 500" oninput="IF.ofRefreshTotals()"></div>
                        <div class="if-ord-box">
                            <label>Total Rate (Optional)</label>
                            <input id="of-tot-rate" type="number" min="0" value="${IF.esc(ord?.totalRate || '')}" placeholder="Optional" oninput="IF.ofOnTotRateInput()">
                            <label style="display:flex;align-items:center;gap:6px;margin-top:5px;font-size:10.5px;font-weight:700;cursor:pointer;color:var(--if-text);">
                                <input id="of-show-total" type="checkbox" ${showTotChecked ? 'checked' : ''} style="width:14px;height:14px;accent-color:var(--if-primary);" onchange="IF.ofRefreshTotals()">
                                <span>Print mein Total Amt dikhayein</span>
                            </label>
                        </div>
                        <div class="if-ord-box" style="border-bottom:none;"><label>Remarks</label><input id="of-rem" value="${IF.esc(ord?.remarks || '')}" placeholder="Enter = Save"></div>
                    </div>
                </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap;">
                <div style="display:flex;gap:8px;align-items:center;">
                    ${ord ? `<button type="button" class="if-btn-del" onclick="IF.ofDeleteOrder('${IF.esc(ord.id)}')">🗑️ Delete Order</button>` : ''}
                    <small style="color:var(--if-muted);font-weight:700;">Tip: Pehle jaldi items add karein, baad me kisi bhi row par 📷 se Camera/Gallery photo lagayein</small>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="if-btn" onclick="IF.ofPrintBook('normal')">🖨️ Print Normal</button>
                    <button type="button" class="if-btn" onclick="IF.ofPrintBook('photo')">🖼️ Print Photo (3/Row)</button>
                    <button type="button" class="if-btn-gold" onclick="IF.ofAskSave()">💾 ${ord ? 'Update' : 'Save'} Order [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">${ord ? 'Update Order Form?' : 'Save Order Form?'}</strong>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" onclick="IF.ofPrintBook('normal')">🖨️ Normal A4</button>
                    <button type="button" class="if-btn" onclick="IF.ofPrintBook('photo')">🖼️ Photo A4</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.ofRefreshTotals = () => renderBatchTable();
        IF.ofOnTotRateInput = () => {
            const val = IF.num(document.getElementById('of-tot-rate')?.value), chk = document.getElementById('of-show-total');
            if (chk && val > 0) chk.checked = true;
            renderBatchTable();
        };

        IF.renderShell(headL, left, '[Enter] Agla Box · [Shift+Enter] Pichhla · [Ctrl+Enter] Save · [Esc] Back');
        setWideMode(true);
        syncUnitPcsBox(false);
        syncItemEditBtn();
        syncEntryPhotoBtn();
        renderBatchTable();

        document.getElementById('of-cur-unit')?.addEventListener('change', () => syncUnitPcsBox(true));
        document.getElementById('of-cur-name')?.addEventListener('input', syncEntryPhotoBtn);

        const batchIds = ['of-cur-name', 'of-cur-unit', 'of-cur-qty', 'of-cur-pcs', 'of-cur-rate', 'of-cur-disc', 'of-cur-fold', 'of-cur-cancel'];
        const focusOrder = ['of-firm', 'of-firm-email', 'of-party', 'of-party-addr', 'of-party-mob', ...batchIds, 'of-no', 'of-date', 'of-tin', 'of-marka', 'of-tr', 'of-agent', 'of-pack', 'of-fold', 'of-disc', 'of-tot-rate', 'of-rem'];

        IF.onCustomFieldEnter = (id) => {
            if (id === 'of-cur-qty') { const u = document.getElementById('of-cur-unit')?.value || 'Pcs'; IF.focusField((u === 'Set' || u === 'Bale') ? 'of-cur-pcs' : 'of-cur-rate'); return true; }
            if (id === 'of-cur-cancel') { IF.ofAddBatchItem(); return true; }
            return false;
        };

        IF.bindFormControls({
            focusOrder,
            sideBindings: {
                'of-firm': {
                    title: `List of Firms (${firms.length})`, noAutoHighlight: firms.length === 0,
                    getItems: (q) => firms.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase())).map((f) => ({ id: f.id, label: f.name, meta: f.city || f.gst || getFirmEmail(f) || 'Firm', f })),
                    onPick: (it) => { s.selFirmId = it.id; applyFirmToHeader(it.f); IF.focusField('of-party'); }
                },
                'of-party': {
                    title: `List of Parties (${parties.length})`, noAutoHighlight: true,
                    getItems: (q) => parties.filter((x) => !q || `${x.name} ${x.city} ${x.marka} ${x.mob}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60).map((x) => ({ id: x.id, label: x.name, meta: `${x.city || ''} · ${x.marka || ''}` })),
                    onPick: (it) => {
                        s.selPartyId = it.id; const pr = parties.find((x) => x.id === it.id) || {};
                        document.getElementById('of-party').value = pr.name || '';
                        document.getElementById('of-party-addr').value = [pr.address, pr.city].filter(Boolean).join(', ');
                        document.getElementById('of-party-mob').value = pr.mob || ''; document.getElementById('of-tin').value = pr.gst || '';
                        document.getElementById('of-marka').value = pr.marka || ''; document.getElementById('of-tr').value = pr.transport || '';
                        document.getElementById('of-agent').value = pr.agent || ''; IF.focusField('of-cur-name');
                    }
                },
                'of-cur-name': {
                    title: `Designs List (${designOpts.length})`, noAutoHighlight: true,
                    getItems: (q) => designOpts.filter((d) => !q || `${d.design} ${d.kariger}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60).map((d) => ({
                        label: d.design, meta: `${s.designImages[normImgKey(d.design)] ? '📷 · ' : ''}${d.finishedQty} Pc Fin${d.kariger ? ` · ${d.kariger}` : ''}`
                    })),
                    onPick: (it) => { document.getElementById('of-cur-name').value = it.label; syncEntryPhotoBtn(); IF.focusField('of-cur-unit'); },
                    onEmptyEnter: () => { if (s.batch.length) IF.focusField('of-no'); }
                },
                'of-pack': {
                    title: 'Packing Type',
                    getItems: (q) => ['Box', 'Paper', 'No Box'].filter((x) => !q || x.toLowerCase().includes(q.toLowerCase())).map((x) => ({ label: x, meta: 'Pack' })),
                    onPick: (it) => { document.getElementById('of-pack').value = it.label; IF.focusField('of-fold'); }
                },
                'of-fold': {
                    title: 'Fold Type', noAutoHighlight: true,
                    getItems: (q) => ['Box Fold', 'Book Fold', 'Patti Fold', 'Roll Fold'].filter((x) => !q || x.toLowerCase().includes(q.toLowerCase())).map((x) => ({ label: x, meta: 'Fold' })),
                    onPick: (it) => { document.getElementById('of-fold').value = it.label; IF.focusField('of-disc'); }
                }
            },
            defaultSide: () => IF.renderSide('Batch Summary', `${s.batch.length} Items`, s.batch.map((r) => ({
                label: `${getItemPhoto(r) ? '📷 ' : ''}${r.name}`, meta: `${formatItemQtyText(r)}${IF.num(r.rate) > 0 ? ` · ₹${r.rate}` : ''}${r.disc ? ` (-${r.disc})` : ''}`
            })), false),
            onFinishForm: () => {
                const curId = document.activeElement?.id || '';
                if (batchIds.includes(curId)) {
                    if (!s.batch.length) { IF.toast('⚠️ Kam se kam 1 item +Add karein!'); return IF.focusField('of-cur-name'); }
                    const noEl = document.getElementById('of-no');
                    if (noEl && !noEl.value.trim()) { IF.toast('➡️ Order No. bharein'); return IF.focusField('of-no'); }
                    IF.focusField('of-tin'); IF.toast('➡️ GST / Marka / Disc check karke [Ctrl+Enter] se Save karein');
                } else IF.ofAskSave();
            }
        });
        IF.focusField(focusId);
    }

    function render(focusId = 'of-firm', ord = null) {
        const s = O().s;
        if (s.view === 'choice') return renderChoiceScreen();
        if (s.view === 'register') return renderRegisterScreen();
        return renderForm(focusId, ord);
    }

    /* ========================================================================
       4. SAVE & DELETE
    ======================================================================== */
    IF.ofAskSave = () => {
        const s = O().s;
        const partyTxt = (document.getElementById('of-party')?.value || '').trim();
        const ordNo = (document.getElementById('of-no')?.value || '').trim();
        if (!partyTxt) { IF.toast('⚠️ Party Name bharein!'); return IF.focusField('of-party'); }
        if (!ordNo) { IF.toast('⚠️ Order No. bharein!'); return IF.focusField('of-no'); }
        if (!s.batch.length) { IF.toast('⚠️ Kam se kam 1 item add karein!'); return IF.focusField('of-cur-name'); }
        if (s.isSaving) return IF.toast('⏳ Save chal raha hai...');
        IF.askAccept(() => IF.ofSaveOrder(), () => IF.focusField('of-rem'), s.editOrderId ? `Update Order #${ordNo}?` : `Save Order #${ordNo}?`);
    };

    IF.ofSaveOrder = async () => {
        const { s, setWideMode } = O();
        if (s.isSaving) return;
        const now = Date.now();
        if (now - s.lastSaveTime < 1000) return IF.toast('⏳ 1 second baad try karein');

        const partyTxt = DK().norm(document.getElementById('of-party')?.value || '');
        const ordNo = (document.getElementById('of-no')?.value || '').trim();
        const ordDate = document.getElementById('of-date')?.value || IF.today();
        if (!partyTxt) { IF.toast('⚠️ Party Name bharein!'); return IF.focusField('of-party'); }
        if (!ordNo) { IF.toast('⚠️ Order No. bharein!'); return IF.focusField('of-no'); }
        if (!s.batch.length) { IF.toast('⚠️ 1 item add karein!'); return IF.focusField('of-cur-name'); }

        s.isSaving = true; s.lastSaveTime = now;
        try {
            const orders = DK().getSync(DK().KEYS.ORDERS).slice(), parties = DK().getSync(DK().KEYS.PARTIES);
            const matchedParty = parties.find((p) => (s.selPartyId && p.id === s.selPartyId) || DK().norm(p.name) === partyTxt);
            const finalPartyId = matchedParty ? matchedParty.id : partyTxt;

            const prevOrd = s.editOrderId ? orders.find((o) => o.id === s.editOrderId) : null;
            const isActualEdit = Boolean(prevOrd), ordId = isActualEdit ? s.editOrderId : IF.genId('ord');
            if (!isActualEdit && orders.find((o) => o.no === ordNo && o.partyId === finalPartyId && o.date === ordDate)) {
                return IF.toast(`⚠️ Order #${ordNo} (${IF.fmtDate(ordDate)}) pehle se saved hai!`);
            }

            let finalStatus = 'Pending';
            if (isActualEdit && prevOrd) {
                const hasCh = DK().getSync(DK().KEYS.CHALLANS).some((c) => c.orderId === s.editOrderId);
                if (prevOrd.status === 'Complete' && !hasCh) finalStatus = 'Complete';
            }

            const rec = {
                id: ordId, no: ordNo, date: ordDate, firmId: s.selFirmId,
                firmName: DK().norm(document.getElementById('of-firm')?.value || ''),
                firmEmail: (document.getElementById('of-firm-email')?.value || '').trim(),
                partyId: finalPartyId, partyName: partyTxt,
                partyAddress: document.getElementById('of-party-addr')?.value || '',
                partyMob: document.getElementById('of-party-mob')?.value || '',
                gst: document.getElementById('of-tin')?.value || '',
                marka: document.getElementById('of-marka')?.value || '',
                transport: document.getElementById('of-tr')?.value || '',
                agent: document.getElementById('of-agent')?.value || '',
                pack: document.getElementById('of-pack')?.value || 'Box',
                fold: (document.getElementById('of-fold')?.value || '').trim(),
                billDisc: (document.getElementById('of-disc')?.value || '').trim(),
                totalRate: (document.getElementById('of-tot-rate')?.value || '').trim(),
                showTotalInPrint: Boolean(document.getElementById('of-show-total')?.checked),
                remarks: document.getElementById('of-rem')?.value || '',
                status: finalStatus,
                items: s.batch.map(({ photo, ...rest }) => ({ ...rest }))
            };

            if (isActualEdit) {
                orders[orders.findIndex((o) => o.id === s.editOrderId)] = rec;
                await DK().setAsync(DK().KEYS.ORDERS, orders);
                if (DK().getSync(DK().KEYS.CHALLANS).some((c) => c.orderId === ordId)) await DK().syncOrderStatus(rec.id);
                IF.toast(`✅ Order #${ordNo} Update Ho Gaya!`);
            } else {
                orders.push(rec);
                await DK().setAsync(DK().KEYS.ORDERS, orders);
                IF.toast(`✅ Order #${ordNo} (${s.batch.length} items) Save Ho Gaya!`);
            }

            s.editOrderId = ''; s.editItemIdx = -1; s.pendingEntryPhoto = ''; s.selFirmId = ''; s.selPartyId = ''; s.batch = [];
            if (typeof s.externalBack === 'function') { setWideMode(false); const cb = s.externalBack; s.externalBack = null; cb(); }
            else if (s.fromRegister) { s.fromRegister = false; s.view = 'register'; render(); }
            else { s.view = 'form'; render('of-firm', null); }
        } catch (err) {
            console.error('[order:save]', err);
            IF.toast(`❌ Save fail: ${err?.message || 'Error'}`);
        } finally { s.isSaving = false; }
    };

    IF.ofDeleteOrder = (ordId) => {
        const { s, setWideMode } = O();
        if (!ordId || s.isDeleting) return;
        const target = DK().getSync(DK().KEYS.ORDERS).find((o) => o.id === ordId);
        if (!target) return IF.toast('⚠️ Order nahi mila!');
        const linkedCh = DK().getSync(DK().KEYS.CHALLANS).filter((c) => c.orderId === ordId).length;
        const msg = linkedCh ? `⚠️ Order #${target.no} par ${linkedCh} Challan linked hain! Phir bhi Order delete karein?` : `🗑️ Order #${target.no} delete karein?`;

        IF.askAccept(async () => {
            if (s.isDeleting) return; s.isDeleting = true;
            try {
                await DK().setAsync(DK().KEYS.ORDERS, DK().getSync(DK().KEYS.ORDERS).filter((o) => o.id !== ordId));
                if (s.editOrderId === ordId) s.editOrderId = '';
                if (s.regDetailOrderId === ordId) s.regDetailOrderId = '';
                s.editItemIdx = -1; s.pendingEntryPhoto = ''; s.batch = [];
                IF.toast(`🗑️ Order #${target.no} Delete Ho Gaya!`);
                if (typeof s.externalBack === 'function') { setWideMode(false); const cb = s.externalBack; s.externalBack = null; cb(); }
                else { s.view = 'register'; s.fromRegister = false; render(); }
            } catch (err) { IF.toast(`❌ Delete fail: ${err?.message || 'Error'}`); }
            finally { s.isDeleting = false; }
        }, null, msg);
    };
})();
