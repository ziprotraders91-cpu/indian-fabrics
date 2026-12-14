(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const s = {
        mode: 'menu',       // 'menu' | 'report'
        tab: 'all',         // 'all' | 'orders' | 'challans' | 'parties'
        date: '',
        allDates: false,
        search: '',
        page: 1,
        menuIdx: 0,
        navIdx: 0
    };

    const matchDate = (itemDate) => {
        if (s.allDates) return true;
        return DK().toIso(itemDate) === DK().toIso(s.date);
    };

    const sumPcs = (items) => (items || []).reduce((sum, it) => sum + IF.num(it?.qty), 0);
    const sumAmt = (items) => (items || []).reduce((sum, it) => sum + (IF.num(it?.qty) * IF.num(it?.rate)), 0);

    function buildDataset() {
        const allOrders = DK().getSync(DK().KEYS.ORDERS);
        const allChallans = DK().getSync(DK().KEYS.CHALLANS);

        const orders = allOrders.filter((o) => matchDate(o.date));
        const challans = allChallans.filter((c) => matchDate(c.date));

        const unified = [];
        orders.forEach((o) => {
            const pcs = sumPcs(o.items);
            const amt = sumAmt(o.items);
            const itemsTxt = (o.items || []).map((x) => `${x.name}:${x.qty}`).join(', ');
            unified.push({
                kind: 'order',
                id: o.id,
                no: String(o.no || '-'),
                date: DK().toIso(o.date) || IF.today(),
                firmName: o.firmName || '-',
                partyId: o.partyId || o.partyName || '',
                partyName: o.partyName || 'PARTY',
                marka: o.marka || '-',
                status: o.status || 'Pending',
                pcs,
                amt,
                items: o.items || [],
                itemsTxt,
                blob: `order #${o.no} ${o.date} ${IF.fmtDate(o.date)} ${o.firmName} ${o.partyName} ${o.marka} ${o.agent} ${o.transport} ${o.status} ${itemsTxt}`.toLowerCase()
            });
        });

        challans.forEach((c) => {
            const pcs = sumPcs(c.items);
            const amt = sumAmt(c.items);
            const itemsTxt = (c.items || []).map((x) => `${x.name}:${x.qty}`).join(', ');
            const linkedOrd = c.orderId ? allOrders.find((o) => o.id === c.orderId) : null;
            unified.push({
                kind: 'challan',
                id: c.id,
                no: String(c.no || '-'),
                date: DK().toIso(c.date) || IF.today(),
                firmName: c.firmName || '-',
                partyId: c.partyId || c.partyName || '',
                partyName: c.partyName || 'PARTY',
                marka: c.marka || '-',
                status: linkedOrd ? `Ord #${linkedOrd.no}` : 'Dispatch',
                pcs,
                amt,
                items: c.items || [],
                itemsTxt,
                blob: `challan #${c.no} ${c.date} ${IF.fmtDate(c.date)} ${c.firmName} ${c.partyName} ${c.city || ''} ${c.marka} ${linkedOrd ? linkedOrd.no : ''} ${itemsTxt}`.toLowerCase()
            });
        });

        unified.sort((a, b) => {
            const cmp = String(b.date).localeCompare(String(a.date));
            return cmp !== 0 ? cmp : String(b.id).localeCompare(String(a.id));
        });

        const pMap = new Map();
        unified.forEach((u) => {
            const key = u.partyName || u.partyId || 'PARTY';
            if (!pMap.has(key)) {
                pMap.set(key, { kind: 'party', id: key, partyName: key, ordCount: 0, ordPcs: 0, chCount: 0, chPcs: 0, totAmt: 0, entries: [] });
            }
            const p = pMap.get(key);
            if (u.kind === 'order') { p.ordCount++; p.ordPcs += u.pcs; }
            else { p.chCount++; p.chPcs += u.pcs; }
            p.totAmt += u.amt;
            p.entries.push(u);
        });

        const partyRows = Array.from(pMap.values()).sort((a, b) => a.partyName.localeCompare(b.partyName));
        const ordPcs = orders.reduce((sum, o) => sum + sumPcs(o.items), 0);
        const chPcs = challans.reduce((sum, c) => sum + sumPcs(c.items), 0);

        return {
            orders,
            challans,
            unified,
            partyRows,
            totals: { ordCount: orders.length, ordPcs, chCount: challans.length, chPcs, partyCount: partyRows.length }
        };
    }

    function getFilteredRows(ds) {
        const q = s.search.trim().toLowerCase();
        if (s.tab === 'parties') {
            return ds.partyRows.filter((p) => !q || `${p.partyName} ${p.entries.map((e) => e.blob).join(' ')}`.toLowerCase().includes(q));
        }
        return ds.unified.filter((u) => {
            if (s.tab === 'orders' && u.kind !== 'order') return false;
            if (s.tab === 'challans' && u.kind !== 'challan') return false;
            return !q || u.blob.includes(q);
        });
    }

    function bindEsc() {
        IF.onEsc = () => {
            if (s.mode === 'report') { s.mode = 'menu'; render(); }
            else IF.openGateway();
        };
    }

    IF.openDayBook = async (resume = false) => {
        try {
            await DK().preloadDukan();
        } catch (err) {
            console.error('[daybook:open]', err);
            IF.toast(`⚠️ Data load error: ${err?.message || 'Error'}`);
        }
        IF.screen = 'dk-daybook';
        IF.onCustomFieldEnter = null;
        if (!resume) {
            s.mode = 'menu';
            s.tab = 'all';
            s.date = IF.today();
            s.allDates = false;
            s.search = '';
            s.page = 1;
            s.menuIdx = 0;
            s.navIdx = 0;
        }
        bindEsc();
        render();
    };

    IF.dbOpenTab = (tabKey, idx = 0) => {
        s.tab = tabKey;
        s.menuIdx = idx;
        s.mode = 'report';
        s.page = 1;
        s.navIdx = 0;
        bindEsc();
        render();
    };

    IF.dbSetDate = (iso) => { s.date = DK().toIso(iso) || IF.today(); s.allDates = false; s.page = 1; s.navIdx = 0; render(); };
    IF.dbToggleAllDates = () => { s.allDates = !s.allDates; s.page = 1; s.navIdx = 0; render(); };
    IF.dbSetToday = () => { s.date = IF.today(); s.allDates = false; s.page = 1; s.navIdx = 0; render(); };
    IF.dbCycleTab = () => {
        const order = ['all', 'orders', 'challans', 'parties'];
        const nxt = order[(order.indexOf(s.tab) + 1) % order.length];
        IF.dbOpenTab(nxt, order.indexOf(nxt));
    };

    IF.dbOpenRow = (row) => {
        if (!row) return;
        if (row.kind === 'party') {
            s.search = row.partyName;
            s.tab = 'all';
            s.page = 1;
            s.navIdx = 0;
            render();
            return;
        }
        if (row.kind === 'order' && typeof IF.openOrderEdit === 'function') {
            IF.openOrderEdit(row.id, () => IF.openDayBook(true));
            return;
        }
        if (row.kind === 'challan' && typeof IF.openChallan === 'function') {
            IF.openChallan(row.id, { onBack: () => IF.openDayBook(true) });
        }
    };

    window.dkDbPage = (p) => { s.page = p; s.navIdx = 0; render(); };

    function showSidePreview(row, ds) {
        if (!row) {
            return IF.renderSide('Dukan Day-Book', s.allDates ? 'All Dates' : IF.fmtDate(s.date), [
                { label: 'Total Orders', meta: `${ds.totals.ordCount} Ord · ${ds.totals.ordPcs} Pc` },
                { label: 'Total Challans', meta: `${ds.totals.chCount} Ch · ${ds.totals.chPcs} Pc` },
                { label: 'Active Parties', meta: `${ds.totals.partyCount} Parties` }
            ], false);
        }
        if (row.kind === 'party') {
            IF.renderSide(row.partyName, `Ord ${row.ordCount} · Ch ${row.chCount}`, row.entries.map((e) => ({
                label: `${e.kind === 'order' ? '📝 Ord' : '🚚 Ch'} #${e.no} (${IF.fmtDate(e.date)})`,
                meta: `${e.pcs} Pc · ${e.itemsTxt}`
            })), false);
            return;
        }
        const badge = row.kind === 'order' ? '📝 ORDER FORM' : '🚚 CHALLAN';
        IF.renderSide(`${badge} #${row.no}`, `${IF.fmtDate(row.date)} · ${row.pcs} Pc`, [
            { label: `Party: ${row.partyName}`, meta: row.status, active: true },
            { label: `Firm: ${row.firmName}`, meta: `Marka: ${row.marka}` },
            ...(row.items || []).map((it) => ({
                label: it.name,
                meta: `${IF.num(it.qty)} Pc${IF.num(it.rate) ? ` · ₹${IF.num(it.rate)}` : ''}`
            }))
        ], false);
    }

    /* ========================================================================
       1. MENU SCREEN
    ======================================================================== */
    function renderMenuScreen(ds) {
        const dateLabel = s.allDates ? 'Sabhi Dates (All)' : IF.fmtDate(s.date);
        const menuItems = [
            { k: 'a', tab: 'all', label: '<span class="if-gw-key">A</span>ll Vouchers (Orders + Challans)', meta: `${ds.totals.ordCount + ds.totals.chCount} Entries · ${ds.totals.ordPcs + ds.totals.chPcs} Pc` },
            { k: 'o', tab: 'orders', label: '<span class="if-gw-key">O</span>rder Form (Daily Orders)', meta: `${ds.totals.ordCount} Ord · ${ds.totals.ordPcs} Pc` },
            { k: 'h', tab: 'challans', label: 'C<span class="if-gw-key">h</span>allan &amp; Dispatch', meta: `${ds.totals.chCount} Ch · ${ds.totals.chPcs} Pc` },
            { k: 'p', tab: 'parties', label: '<span class="if-gw-key">P</span>arty-Wise Summary', meta: `${ds.totals.partyCount} Parties` }
        ];
        if (s.menuIdx < 0 || s.menuIdx >= menuItems.length) s.menuIdx = 0;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <div>
                    <strong style="font-size:15px; color:var(--if-primary);">📖 Dukan Day-Book (${IF.esc(dateLabel)})</strong>
                    <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">[A / O / H / P] ya [↑ ↓ + Enter] se kholein</div>
                </div>
                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                    <input type="date" id="dk-db-menu-date" value="${IF.esc(s.date)}" onchange="IF.dbSetDate(this.value)" style="padding:6px 9px; font-size:12px;">
                    <button type="button" tabindex="-1" class="if-btn" onclick="IF.dbSetToday()">Today [T]</button>
                    <button type="button" tabindex="-1" class="if-tab ${s.allDates ? 'active' : ''}" onclick="IF.dbToggleAllDates()">${s.allDates ? '✓ All Dates [F4]' : 'All Dates [F4]'}</button>
                </div>
            </div>
            ${menuItems.map((it, i) => `
                <button type="button" class="if-choice-btn ${i === s.menuIdx ? 'active' : ''}" onclick="IF.dbOpenTab('${it.tab}', ${i})">
                    <span>${it.label}</span>
                    <span class="if-cnt-pill">${IF.esc(it.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.renderShell('<h2>Dukan Day-Book</h2>', left, '[↑ ↓] Chunein · [Enter] Kholein · [F2] Date · [T] Today · [F4] All Dates · [Esc] Gateway');
        IF.renderSide('Day-Book Summary', dateLabel, [
            { label: 'Total Orders', meta: `${ds.totals.ordCount} Ord · ${ds.totals.ordPcs} Pc`, active: s.menuIdx === 1 },
            { label: 'Total Challans', meta: `${ds.totals.chCount} Ch · ${ds.totals.chPcs} Pc`, active: s.menuIdx === 2 },
            { label: 'Parties Active', meta: `${ds.totals.partyCount} Parties`, active: s.menuIdx === 3 }
        ], false);

        IF.onCustomFieldEnter = (id) => {
            if (id === 'dk-db-menu-date') { IF.dbSetDate(document.getElementById('dk-db-menu-date')?.value); return true; }
            return false;
        };

        IF.bindFormControls({
            focusOrder: ['dk-db-menu-date'],
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.menuIdx,
                setIdx: (i) => { s.menuIdx = i; },
                onEnter: (i) => { const it = menuItems[i]; if (it) IF.dbOpenTab(it.tab, i); },
                onKey: (k) => {
                    if (k === 't') { IF.dbSetToday(); return true; }
                    const map = { a: ['all', 0], o: ['orders', 1], h: ['challans', 2], p: ['parties', 3] };
                    if (map[k]) { IF.dbOpenTab(map[k][0], map[k][1]); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.menuIdx]?.focus(), 20);
    }

    /* ========================================================================
       2. REPORT SCREEN
    ======================================================================== */
    function renderReportScreen(ds) {
        const tabLabels = {
            all: 'Day-Book › All Vouchers',
            orders: 'Day-Book › Orders',
            challans: 'Day-Book › Challans',
            parties: 'Day-Book › Party Summary'
        };

        const headL = `
            <h2>${tabLabels[s.tab] || 'Dukan Day-Book'}</h2>
            <button type="button" tabindex="-1" class="if-tab ${s.tab === 'all' ? 'active' : ''}" onclick="IF.dbOpenTab('all', 0)">All (${ds.unified.length})</button>
            <button type="button" tabindex="-1" class="if-tab ${s.tab === 'orders' ? 'active' : ''}" onclick="IF.dbOpenTab('orders', 1)">Orders (${ds.totals.ordCount})</button>
            <button type="button" tabindex="-1" class="if-tab ${s.tab === 'challans' ? 'active' : ''}" onclick="IF.dbOpenTab('challans', 2)">Challans (${ds.totals.chCount})</button>
            <button type="button" tabindex="-1" class="if-tab ${s.tab === 'parties' ? 'active' : ''}" onclick="IF.dbOpenTab('parties', 3)">Party (${ds.totals.partyCount})</button>
            <button type="button" tabindex="-1" class="if-btn" onclick="IF.printDayBook()">🖨️ Print A4 [Alt+P]</button>
        `;

        const left = `
            <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; margin-bottom:10px;">
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px 10px;">
                    <small style="font-size:10.5px; color:var(--if-muted); font-weight:700; display:block;">Orders</small>
                    <strong style="font-size:14px; color:var(--if-primary);">${ds.totals.ordCount} Ord · ${ds.totals.ordPcs} Pc</strong>
                </div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px 10px;">
                    <small style="font-size:10.5px; color:var(--if-muted); font-weight:700; display:block;">Challans (Dispatch)</small>
                    <strong style="font-size:14px; color:#15803d;">${ds.totals.chCount} Ch · ${ds.totals.chPcs} Pc</strong>
                </div>
                <div style="background:var(--if-primary); color:#fff; border-radius:8px; padding:8px 10px;">
                    <small style="font-size:10.5px; opacity:0.85; font-weight:700; display:block;">Active Parties</small>
                    <strong style="font-size:14px;">${ds.totals.partyCount} Parties</strong>
                </div>
            </div>

            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                <input type="date" id="dk-db-date" value="${IF.esc(s.date)}" onchange="IF.dbSetDate(this.value)" style="width:145px;">
                <button type="button" tabindex="-1" class="if-btn" onclick="IF.dbSetToday()">Today [T]</button>
                <button type="button" tabindex="-1" class="if-tab ${s.allDates ? 'active' : ''}" onclick="IF.dbToggleAllDates()">${s.allDates ? '✓ All Dates [F3]' : 'All Dates [F3]'}</button>
                <input id="dk-db-q" value="${IF.esc(s.search)}" placeholder="🔍 Search Party, No., Marka, Design..." autocomplete="off" style="flex:1; min-width:200px;">
            </div>

            <div class="table-responsive">
                <table class="if-tbl">
                    <thead id="dk-db-th"></thead>
                    <tbody id="dk-db-tb"></tbody>
                </table>
            </div>
            <div id="dk-db-pg"></div>
        `;

        IF.renderShell(headL, left, '[↑↓] Row · [Enter] Edit · [Tab/F4] Tab · [F2] Date · [F3] All Dates · [Alt+P] Print A4 · [Alt+V] Voucher · [Esc] Menu');

        const drawRows = () => {
            const flt = getFilteredRows(ds);
            const pg = IF.paginate(flt, s.page, 25);
            if (s.navIdx >= pg.rows.length) s.navIdx = Math.max(0, pg.rows.length - 1);

            const th = document.getElementById('dk-db-th');
            const tb = document.getElementById('dk-db-tb');
            if (th) {
                th.innerHTML = s.tab === 'parties'
                    ? `<tr><th>Party Name</th><th>Orders</th><th>Challans</th><th style="text-align:right;">Total Amt</th></tr>`
                    : `<tr><th>Date / Type</th><th>No.</th><th>Party / Marka</th><th>Items Detail</th><th style="text-align:right;">Pcs</th></tr>`;
            }

            if (tb) {
                if (!pg.rows.length) {
                    tb.innerHTML = `<tr><td colspan="${s.tab === 'parties' ? 4 : 5}" style="text-align:center; padding:18px; color:var(--if-muted);">Is tarikh/filter me koi entry nahi mili</td></tr>`;
                } else if (s.tab === 'parties') {
                    tb.innerHTML = pg.rows.map((p, i) => `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.dbOpenRowIdx(${i})">
                            <td><strong>${IF.esc(p.partyName)}</strong></td>
                            <td>${p.ordCount} Ord · <b>${p.ordPcs} Pc</b></td>
                            <td>${p.chCount} Ch · <b>${p.chPcs} Pc</b></td>
                            <td style="text-align:right;"><strong>₹ ${p.totAmt.toLocaleString('en-IN')}</strong></td>
                        </tr>
                    `).join('');
                } else {
                    tb.innerHTML = pg.rows.map((u, i) => {
                        const typeBadge = u.kind === 'order'
                            ? `<span style="background:#fee2e2;color:#991b1b;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:800;">ORDER</span>`
                            : `<span style="background:#dcfce7;color:#15803d;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:800;">CHALLAN</span>`;
                        return `
                            <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.dbOpenRowIdx(${i})">
                                <td>${IF.fmtDate(u.date)}<br>${typeBadge}</td>
                                <td><strong>#${IF.esc(u.no)}</strong><br><small>${IF.esc(u.status)}</small></td>
                                <td><strong>${IF.esc(u.partyName)}</strong><br><small>Marka: ${IF.esc(u.marka)}</small></td>
                                <td><small>${IF.esc(u.itemsTxt || '-')}</small></td>
                                <td style="text-align:right;"><strong>${u.pcs} Pc</strong>${u.amt ? `<br><small>₹${u.amt.toLocaleString('en-IN')}</small>` : ''}</td>
                            </tr>
                        `;
                    }).join('');
                }
            }
            const pgBox = document.getElementById('dk-db-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkDbPage');
            showSidePreview(pg.rows[s.navIdx], ds);
        };

        drawRows();

        IF.dbOpenRowIdx = (idx) => {
            const row = IF.paginate(getFilteredRows(ds), s.page, 25).rows[idx];
            if (row) IF.dbOpenRow(row);
        };

        const qEl = document.getElementById('dk-db-q');
        if (qEl) {
            qEl.addEventListener('input', () => { s.search = qEl.value; s.page = 1; s.navIdx = 0; drawRows(); });
            qEl.focus();
        }

        IF.onCustomFieldEnter = (id) => {
            if (id === 'dk-db-date') { IF.dbSetDate(document.getElementById('dk-db-date')?.value); return true; }
            return false;
        };

        IF.bindFormControls({
            focusOrder: ['dk-db-date'],
            listNav: {
                selector: '#dk-db-tb .if-nav-row',
                searchId: 'dk-db-q',
                getIdx: () => s.navIdx,
                setIdx: (i) => { s.navIdx = i; },
                onHighlight: (i) => showSidePreview(IF.paginate(getFilteredRows(ds), s.page, 25).rows[i], ds),
                onEnter: (i) => IF.dbOpenRowIdx(i)
            }
        });
    }

    function render() {
        const ds = buildDataset();
        if (s.mode === 'menu') renderMenuScreen(ds);
        else renderReportScreen(ds);
    }

    /* ========================================================================
       3. A4 PRINT (DAYBOOK + SELECTED VOUCHER)
    ======================================================================== */
    IF.printDayBook = () => {
        const ds = buildDataset();
        const rows = getFilteredRows(ds);
        if (!rows.length) return IF.toast('⚠️ Print karne ke liye koi record nahi hai!');

        const dateTxt = s.allDates ? 'All Dates' : IF.fmtDate(s.date);
        const titleMap = { all: 'ALL VOUCHERS', orders: 'DAILY ORDERS', challans: 'DAILY CHALLANS', parties: 'PARTY-WISE SUMMARY' };
        let bodyRows = '', th = '', foot = '';
        let totPcs = 0, totAmt = 0;

        if (s.tab === 'parties') {
            th = `<tr><th>#</th><th>PARTY</th><th>ORDERS</th><th>CHALLANS</th><th style="text-align:right;">AMT</th></tr>`;
            bodyRows = rows.map((p, i) => {
                totPcs += p.ordPcs + p.chPcs;
                totAmt += p.totAmt;
                return `<tr><td>${i + 1}</td><td><b>${IF.esc(p.partyName)}</b></td><td>${p.ordCount} (${p.ordPcs} Pc)</td><td>${p.chCount} (${p.chPcs} Pc)</td><td style="text-align:right;">₹${p.totAmt.toLocaleString('en-IN')}</td></tr>`;
            }).join('');
            foot = `<tr><th colspan="4">TOTAL (${rows.length} Parties · ${totPcs} Pcs)</th><th style="text-align:right;">₹ ${totAmt.toLocaleString('en-IN')}</th></tr>`;
        } else {
            th = `<tr><th>#</th><th>TYPE / NO.</th><th>PARTY</th><th>ITEMS</th><th style="text-align:right;">PCS</th></tr>`;
            bodyRows = rows.map((u, i) => {
                totPcs += u.pcs;
                totAmt += u.amt;
                return `<tr><td>${i + 1}</td><td><b>${u.kind === 'order' ? 'ORD' : 'CH'} #${IF.esc(u.no)}</b><br><small>${IF.fmtDate(u.date)}</small></td><td><b>${IF.esc(u.partyName)}</b><br><small>${IF.esc(u.marka)}</small></td><td>${IF.esc(u.itemsTxt)}</td><td style="text-align:right;"><b>${u.pcs}</b></td></tr>`;
            }).join('');
            foot = `<tr><th colspan="4">TOTAL (${rows.length} Entries)${totAmt ? ` · ₹ ${totAmt.toLocaleString('en-IN')}` : ''}</th><th style="text-align:right;">${totPcs} Pc</th></tr>`;
        }

        try {
            const w = window.open('', '_blank', 'width=850,height=780');
            if (!w) return IF.toast('⚠️ Popup block hai!');
            w.document.open();
            w.document.write(`<html><head><title>Dukan Day-Book</title><style>
                @page{size:A4 portrait;margin:10mm}
                body{font-family:Inter,Arial,sans-serif;margin:0;color:#111;font-size:12.5px}
                .box{border:2px solid #5A2E3C;padding:16px}
                .hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #5A2E3C;padding-bottom:10px;margin-bottom:12px}
                table{width:100%;border-collapse:collapse}
                th,td{border:1px solid #333;padding:7px 8px;font-size:12px;text-align:left;vertical-align:top}
                th{background:#FAF6F0;color:#5A2E3C;font-weight:800}
            </style></head><body>
                <div class="box">
                    <div class="hd">
                        <div><strong style="font-size:19px;color:#5A2E3C;">INDIAN FABRICS — DAY-BOOK</strong><div style="margin-top:2px;">${titleMap[s.tab] || 'DAY-BOOK'}</div></div>
                        <div style="text-align:right;"><div><b>Date:</b> ${IF.esc(dateTxt)}</div><div><b>Entries:</b> ${rows.length}</div></div>
                    </div>
                    <table><thead>${th}</thead><tbody>${bodyRows}</tbody><tfoot>${foot}</tfoot></table>
                </div>
                <script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script>
            </body></html>`);
            w.document.close();
        } catch (err) {
            console.error('[daybook:print]', err);
            IF.toast(`⚠️ Print error: ${err?.message || 'Blocked'}`);
        }
    };

    IF.printSelectedDayBookVoucher = () => {
        const ds = buildDataset();
        const pg = IF.paginate(getFilteredRows(ds), s.page, 25);
        const row = pg.rows[s.navIdx];
        if (!row) return;
        if (row.kind === 'order' && typeof IF.ofPrintSaved === 'function') IF.ofPrintSaved(row.id);
        else if (row.kind === 'challan' && typeof IF.chPrintSaved === 'function') IF.chPrintSaved(row.id);
    };

    /* ========================================================================
       4. ZERO-MOUSE DAYBOOK HOTKEYS
    ======================================================================== */
    if (!window._ifDbKeyBound) {
        window._ifDbKeyBound = true;
        window.addEventListener('keydown', (e) => {
            if (!e || !e.key || IF.screen !== 'dk-daybook') return;

            if (e.key === 'F2' || (e.altKey && e.key.toLowerCase() === 'd')) {
                e.preventDefault(); e.stopImmediatePropagation();
                IF.focusField(s.mode === 'menu' ? 'dk-db-menu-date' : 'dk-db-date');
                return;
            }
            if (e.key === 'F3') {
                e.preventDefault(); e.stopImmediatePropagation();
                IF.dbToggleAllDates();
                return;
            }
            if (e.key === 'F4' || (s.mode === 'report' && e.key === 'Tab')) {
                e.preventDefault(); e.stopImmediatePropagation();
                if (s.mode === 'menu') IF.dbToggleAllDates();
                else IF.dbCycleTab();
                return;
            }
            if (e.altKey && e.key.toLowerCase() === 'p') {
                e.preventDefault(); e.stopImmediatePropagation();
                if (s.mode === 'report') IF.printDayBook();
                return;
            }
            if (e.altKey && e.key.toLowerCase() === 'v') {
                e.preventDefault(); e.stopImmediatePropagation();
                if (s.mode === 'report') IF.printSelectedDayBookVoucher();
                return;
            }
            if (s.mode === 'report' && (e.key === 'PageDown' || e.key === 'PageUp')) {
                e.preventDefault(); e.stopImmediatePropagation();
                const ds = buildDataset();
                const pg = IF.paginate(getFilteredRows(ds), s.page, 25);
                const nxt = e.key === 'PageDown' ? Math.min(pg.pages, s.page + 1) : Math.max(1, s.page - 1);
                if (nxt !== pg.page) window.dkDbPage(nxt);
            }
        }, true);
    }
})();