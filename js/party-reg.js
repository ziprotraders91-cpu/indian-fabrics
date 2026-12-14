(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const s = {
        step: 'parties', // 'parties' | 'choice' | 'orders'
        selPartyId: '',
        selPartyName: '',
        orderStatusView: 'Pending',
        searchQ: '',
        ordSearchQ: '',
        page: 1,
        navIdx: 0
    };

    IF.openPartyRegister = async () => {
        await DK().preloadDukan();
        IF.screen = 'dk-party-reg';
        IF.onCustomFieldEnter = null;
        s.step = 'parties';
        s.page = 1;
        s.searchQ = '';
        s.ordSearchQ = '';
        s.navIdx = 0;
        bindEsc();
        render();
    };

    function bindEsc() {
        IF.onEsc = () => {
            if (s.step === 'orders') { s.step = 'choice'; s.navIdx = 0; render(); }
            else if (s.step === 'choice') { s.step = 'parties'; s.navIdx = 0; render(); }
            else IF.openGateway();
        };
    }

    window.dkPrPage = (p) => { s.page = p; s.navIdx = 0; render(); };

    const matchPartyOrder = (o, partyObj) => {
        if (!o || !partyObj) return false;
        return o.partyId === partyObj.id || DK().norm(o.partyName) === DK().norm(partyObj.name);
    };

    function render() {
        bindEsc();
        const parties = DK().getSync(DK().KEYS.PARTIES);
        const orders = DK().getSync(DK().KEYS.ORDERS);

        /* ====================================================================
           STEP 1: ALL PARTIES LIST
        ==================================================================== */
        if (s.step === 'parties') {
            const getFiltered = () => {
                const q = s.searchQ.trim().toLowerCase();
                if (!q) return parties;
                return parties.filter((p) =>
                    `${p.name || ''} ${p.city || ''} ${p.agent || ''} ${p.mob || ''} ${p.marka || ''}`.toLowerCase().includes(q)
                );
            };

            const showPartySide = (p) => {
                if (!p) return IF.renderSide('Party Info', '0', [], false);
                const pOrders = orders.filter((o) => matchPartyOrder(o, p));
                IF.renderSide(p.name, p.city || 'Party', [
                    { label: 'Pending Orders', meta: String(pOrders.filter((o) => o.status !== 'Complete').length), active: true },
                    { label: 'Completed Orders', meta: String(pOrders.filter((o) => o.status === 'Complete').length) },
                    { label: `Agent: ${p.agent || '-'}`, meta: p.marka || '' },
                    { label: `Mobile: ${p.mob || '-'}`, meta: '' }
                ], false);
            };

            const drawPartyRows = () => {
                const flt = getFiltered();
                let pg = IF.paginate(flt, s.page, 25);
                if (pg.pages && s.page > pg.pages) { s.page = pg.pages; pg = IF.paginate(flt, s.page, 25); }
                if (s.navIdx >= pg.rows.length) s.navIdx = Math.max(0, pg.rows.length - 1);

                const tb = document.getElementById('pr-tbody');
                if (tb) {
                    tb.innerHTML = pg.rows.length ? pg.rows.map((p, i) => {
                        const pOrd = orders.filter((o) => matchPartyOrder(o, p));
                        const pendCnt = pOrd.filter((o) => o.status !== 'Complete').length;
                        return `
                            <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.prOpenParty('${IF.esc(p.id)}')">
                                <td><strong>${IF.esc(p.name)}</strong>${pendCnt ? ` <small style="color:#b91c1c;">(${pendCnt} Pend)</small>` : ''}</td>
                                <td>${IF.esc(p.city || '-')}</td>
                                <td>${IF.esc(p.agent || '-')}</td>
                                <td><small>${IF.esc(p.mob || '-')}</small></td>
                            </tr>
                        `;
                    }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi party nahi mili (Masters me add karein)</td></tr>`;
                }
                const pgBox = document.getElementById('pr-pager-box');
                if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkPrPage');
                showPartySide(pg.rows[s.navIdx]);
            };

            IF.prOpenParty = (pid) => {
                const pObj = parties.find((x) => x.id === pid) || {};
                s.selPartyId = pid;
                s.selPartyName = pObj.name || pid;
                s.step = 'choice';
                s.navIdx = 0;
                render();
            };

            IF.renderShell(`<h2>👥 Party Register (${parties.length})</h2>`, `
                <div class="if-row"><label>🔍 Search Party :</label><input id="pr-q" value="${IF.esc(s.searchQ)}" placeholder="Party ka naam, City, Agent, Marka likhein..." autocomplete="off"></div>
                <div class="table-responsive">
                    <table class="if-tbl">
                        <thead><tr><th>Party Name</th><th>City</th><th>Agent</th><th>Mobile</th></tr></thead>
                        <tbody id="pr-tbody"></tbody>
                    </table>
                </div>
                <div id="pr-pager-box"></div>
            `, '[↑ ↓] Party Chunein · [Enter] Kholein · [/] Search · [Esc] Gateway');

            drawPartyRows();

            const qInp = document.getElementById('pr-q');
            if (qInp) {
                qInp.addEventListener('input', () => { s.searchQ = qInp.value; s.page = 1; s.navIdx = 0; drawPartyRows(); });
                qInp.focus();
            }

            IF.bindFormControls({
                listNav: {
                    selector: '#pr-tbody .if-nav-row',
                    searchId: 'pr-q',
                    getIdx: () => s.navIdx,
                    setIdx: (i) => { s.navIdx = i; },
                    onHighlight: (i) => showPartySide(IF.paginate(getFiltered(), s.page, 25).rows[i]),
                    onEnter: (i) => {
                        const row = IF.paginate(getFiltered(), s.page, 25).rows[i];
                        if (row) IF.prOpenParty(row.id);
                    }
                }
            });
            return;
        }

        const p = parties.find((x) => x.id === s.selPartyId) || { id: s.selPartyId, name: s.selPartyName };
        const pOrders = orders.filter((o) => matchPartyOrder(o, p));
        const pendList = pOrders.filter((o) => o.status !== 'Complete');
        const compList = pOrders.filter((o) => o.status === 'Complete');

        /* ====================================================================
           STEP 2: PENDING / COMPLETED CHOICE
        ==================================================================== */
        if (s.step === 'choice') {
            IF.prOpenStatus = (st) => { s.orderStatusView = st; s.step = 'orders'; s.page = 1; s.ordSearchQ = ''; s.navIdx = 0; render(); };

            const left = `
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                    <strong style="font-size:15px; color:var(--if-primary);">M/s. ${IF.esc(p.name)}</strong>
                    <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">${IF.esc(p.city || '')} · Agent: <strong>${IF.esc(p.agent || '-')}</strong> · Mob: ${IF.esc(p.mob || '-')}</div>
                </div>
                <button type="button" class="if-choice-btn ${s.navIdx === 0 ? 'active' : ''}" onclick="IF.prOpenStatus('Pending')">
                    <span>⏳ <span class="if-gw-key">P</span>ending Orders</span>
                    <span class="if-cnt-pill">${pendList.length}</span>
                </button>
                <button type="button" class="if-choice-btn ${s.navIdx === 1 ? 'active' : ''}" onclick="IF.prOpenStatus('Complete')">
                    <span>✅ <span class="if-gw-key">C</span>ompleted Orders</span>
                    <span class="if-cnt-pill">${compList.length}</span>
                </button>
            `;

            IF.renderShell(`<h2>${IF.esc(p.name)}</h2><button type="button" class="if-btn" onclick="IF.openPartyRegister()">← Party List</button>`, left, '[↑ ↓] Option · [Enter] Kholein · [P / C] Shortcut · [Esc] Back');
            IF.renderSide(p.name, 'Orders Count', [
                { label: 'Pending Orders', meta: String(pendList.length), active: s.navIdx === 0 },
                { label: 'Completed Orders', meta: String(compList.length), active: s.navIdx === 1 }
            ], false);

            IF.bindFormControls({
                listNav: {
                    selector: '#if-left .if-choice-btn',
                    getIdx: () => s.navIdx,
                    setIdx: (i) => { s.navIdx = i; },
                    onEnter: (i) => IF.prOpenStatus(i === 0 ? 'Pending' : 'Complete'),
                    onKey: (k) => {
                        if (k === 'p') { IF.prOpenStatus('Pending'); return true; }
                        if (k === 'c') { IF.prOpenStatus('Complete'); return true; }
                        return false;
                    }
                }
            });
            setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.navIdx]?.focus(), 20);
            return;
        }

        /* ====================================================================
           STEP 3: ORDER LIST + UNIVERSAL SEARCH
        ==================================================================== */
        const baseList = s.orderStatusView === 'Pending' ? pendList : compList;
        const getFilteredOrders = () => {
            const q = s.ordSearchQ.trim().toLowerCase();
            return baseList.filter((o) => !q || DK().getOrderProgress(o).searchText.includes(q));
        };

        const showOrdSide = (ord) => {
            if (!ord) return IF.renderSide('Order & Marka Dispatch', '-', [], false);
            const prog = DK().getOrderProgress(ord);
            IF.renderSide(`Order #${ord.no}`, `Marka: ${ord.marka || '-'}`, [
                ...prog.items.map((x) => ({ label: x.name, meta: `Gaya ${x.sent}/${x.ordered} · Baki ${x.baki}` })),
                ...prog.challans.map((c) => ({
                    label: `🚚 Ch #${c.no} (${IF.fmtDate(c.date)})`,
                    meta: `Marka: ${c.marka || '-'} → ${(c.items || []).map((ci) => `${ci.name}:${ci.qty}`).join(', ')}`
                }))
            ], false);
        };

        const drawOrderRows = () => {
            const flt = getFilteredOrders();
            const pg = IF.paginate(flt, s.page, 25);
            if (s.navIdx >= pg.rows.length) s.navIdx = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('pr-ord-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((o, i) => {
                    const prog = DK().getOrderProgress(o);
                    const detailHTML = prog.items.map((x) =>
                        `<div><strong>${IF.esc(x.name)}</strong>: Ord <b>${x.ordered}</b> | <span style="color:#15803d;">Gaya ${x.sent}</span> | <span style="color:#b91c1c;">Baki ${x.baki}</span></div>`
                    ).join('');
                    const chHTML = prog.challans.map((c) =>
                        `<div style="font-size:11px;color:var(--if-muted);margin-top:2px;">🚚 <b>Ch #${IF.esc(c.no)}</b> (${IF.fmtDate(c.date)}) · Marka: <b>${IF.esc(c.marka || '-')}</b> → ${(c.items || []).map((ci) => `${IF.esc(ci.name)}:${ci.qty}`).join(', ')}</div>`
                    ).join('');
                    const canCh = s.orderStatusView === 'Pending' && typeof IF.loadOrderInChallan === 'function';
                    const canEdit = typeof IF.openOrderEdit === 'function';
                    const canPr = typeof IF.ofPrintSaved === 'function';

                    return `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.prSelectOrder(${i})">
                            <td><strong>#${IF.esc(o.no)}</strong><br><small>${IF.fmtDate(o.date)}</small></td>
                            <td>${detailHTML}${chHTML}</td>
                            <td>${IF.esc(o.marka || '-')}</td>
                            <td style="white-space:nowrap; text-align:right;">
                                ${canEdit ? `<button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.openOrderEdit('${o.id}', () => IF.prResumeList())">✏️ Edit</button>` : ''}
                                ${canPr ? `<button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${o.id}')">🖨️</button>` : ''}
                                ${canCh ? `<button type="button" class="if-btn-gold" style="padding:4px 8px;font-size:11px;" onclick="event.stopPropagation(); IF.loadOrderInChallan('${IF.esc(String(p.id || ''))}','${o.id}')">Challan →</button>` : (s.orderStatusView === 'Complete' ? '✅ Complete' : '')}
                            </td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi order nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('pr-ord-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkPrPage');
            showOrdSide(pg.rows[s.navIdx]);
        };

        IF.prBackChoice = () => { s.step = 'choice'; s.navIdx = 0; render(); };
        IF.prResumeList = () => { IF.screen = 'dk-party-reg'; bindEsc(); render(); };
        IF.prSelectOrder = (i) => {
            s.navIdx = i;
            document.querySelectorAll('#pr-ord-tb .if-nav-row').forEach((r, idx) => r.classList.toggle('active', idx === i));
            showOrdSide(IF.paginate(getFilteredOrders(), s.page, 25).rows[i]);
        };

        IF.renderShell(`<h2>${IF.esc(p.name)} → ${s.orderStatusView} Orders</h2><button type="button" class="if-btn" onclick="IF.prBackChoice()">← Back</button>`, `
            <div class="if-row"><label>🔍 Universal Search :</label><input id="pr-ord-q" value="${IF.esc(s.ordSearchQ)}" placeholder="Marka, Design, Date, Order # ya Challan #..." autocomplete="off"></div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>Order # / Date</th><th>Item Hisab &amp; Dispatch</th><th>Order Marka</th><th style="text-align:right;">Action</th></tr></thead>
                    <tbody id="pr-ord-tb"></tbody>
                </table>
            </div>
            <div id="pr-ord-pg"></div>
        `, '[↑ ↓] Row · [Enter] Challan me Load / Edit · [/] Search · [Esc] Back');

        drawOrderRows();

        const oqEl = document.getElementById('pr-ord-q');
        if (oqEl) {
            oqEl.addEventListener('input', () => { s.ordSearchQ = oqEl.value; s.page = 1; s.navIdx = 0; drawOrderRows(); });
            oqEl.focus();
        }

        IF.bindFormControls({
            listNav: {
                selector: '#pr-ord-tb .if-nav-row',
                searchId: 'pr-ord-q',
                getIdx: () => s.navIdx,
                setIdx: (i) => { s.navIdx = i; },
                onHighlight: (i) => showOrdSide(IF.paginate(getFilteredOrders(), s.page, 25).rows[i]),
                onEnter: (i) => {
                    const o = IF.paginate(getFilteredOrders(), s.page, 25).rows[i];
                    if (!o) return;
                    if (s.orderStatusView === 'Pending' && typeof IF.loadOrderInChallan === 'function') {
                        IF.loadOrderInChallan(p.id, o.id);
                    } else if (typeof IF.openOrderEdit === 'function') {
                        IF.openOrderEdit(o.id, () => IF.prResumeList());
                    }
                }
            }
        });
    }
})();