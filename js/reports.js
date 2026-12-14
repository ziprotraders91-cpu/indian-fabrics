(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const s = {
        view: 'menu',       // 'menu' | 'design' | 'party' | 'jobwork' | 'agent'
        menuIdx: 0,
        fromDate: '',
        toDate: '',
        search: '',
        page: 1,
        navIdx: 0
    };

    const sumPcs = (items) => (items || []).reduce((a, b) => a + IF.num(b?.qty), 0);
    const sumAmt = (items) => (items || []).reduce((a, b) => a + (IF.num(b?.qty) * IF.num(b?.rate)), 0);
    const norm = (v, fb = '') => (DK() ? DK().norm(v, fb) : (String(v ?? fb).trim().toUpperCase() || fb));
    const toIso = (v) => (DK() ? DK().toIso(v) : String(v || '').slice(0, 10));

    function inRange(dateVal) {
        const iso = toIso(dateVal);
        if (s.fromDate && (!iso || iso < s.fromDate)) return false;
        if (s.toDate && (!iso || iso > s.toDate)) return false;
        return true;
    }

    async function preloadAll() {
        try {
            if (DK() && typeof DK().preloadDukan === 'function') {
                await DK().preloadDukan();
            } else {
                await Promise.all([
                    'if_firms', 'if_parties', 'if_karigers', 'if_designs',
                    'if_orders', 'if_challans', 'if_saree_history', 'if_dukan_settings'
                ].map((k) => IFDB.get(k)));
            }
            await Promise.all([
                IFDB.get('if_stock_in'),
                IFDB.get('if_jw_bills_list'),
                IFDB.get('if_jw_payments_list')
            ]);
            if (typeof IF.computeJobWorkState === 'function') {
                await IF.computeJobWorkState();
            }
        } catch (err) {
            console.error('[reports:preloadAll]', err);
            IF.toast(`⚠️ Reports data load error: ${err?.message || 'Error'}`);
        }
    }

    const getStore = (k) => (DK() ? DK().getSync(k) : (Array.isArray(window.__IFDB_CACHE?.[k]) ? window.__IFDB_CACHE[k].filter(Boolean) : []));

    function bindEsc() {
        IF.onEsc = () => {
            if (s.view !== 'menu') {
                s.view = 'menu';
                render();
            } else {
                IF.openGateway();
            }
        };
    }

    IF.openReports = async (resume = false) => {
        await preloadAll();
        IF.screen = 'dk-reports';
        IF.onCustomFieldEnter = null;
        if (!resume) {
            s.view = 'menu';
            s.menuIdx = 0;
            s.fromDate = '';
            s.toDate = '';
            s.search = '';
            s.page = 1;
            s.navIdx = 0;
        }
        bindEsc();
        render();
    };

    window.dkRepModPage = (p) => {
        s.page = p;
        s.navIdx = 0;
        render();
    };

    IF.repSetDates = () => {
        s.fromDate = document.getElementById('rep-from')?.value || '';
        s.toDate = document.getElementById('rep-to')?.value || '';
        s.page = 1;
        s.navIdx = 0;
        render();
    };

    IF.repClearDates = () => {
        s.fromDate = '';
        s.toDate = '';
        s.page = 1;
        s.navIdx = 0;
        render();
    };

    /* ========================================================================
       DATA BUILDERS
    ======================================================================== */
    function buildDesignRows() {
        const orders = getStore('if_orders').filter((o) => inRange(o.date));
        const challans = getStore('if_challans').filter((c) => inRange(c.date));
        const designs = getStore('if_designs');
        const map = new Map();

        const ensure = (name) => {
            const key = norm(name, 'UNKNOWN');
            if (!map.has(key)) {
                const dObj = designs.find((d) => norm(d.design) === key || norm(d.sareeName) === key);
                map.set(key, {
                    name: key,
                    code: dObj?.code || '',
                    kariger: dObj?.kariger || '',
                    ordCount: 0,
                    ordPcs: 0,
                    chCount: 0,
                    chPcs: 0,
                    salesAmt: 0,
                    finStock: DK() ? DK().getDesignFinishedStock(dObj || key) : 0,
                    parties: new Set()
                });
            }
            return map.get(key);
        };

        designs.forEach((d) => ensure(d.design));

        orders.forEach((o) => {
            const seen = new Set();
            (o.items || []).forEach((it) => {
                const r = ensure(it.name);
                if (!seen.has(r.name)) { r.ordCount++; seen.add(r.name); }
                r.ordPcs += IF.num(it.qty);
                if (o.partyName) r.parties.add(norm(o.partyName));
            });
        });

        challans.forEach((c) => {
            const seen = new Set();
            (c.items || []).forEach((it) => {
                const r = ensure(it.name);
                if (!seen.has(r.name)) { r.chCount++; seen.add(r.name); }
                const q = IF.num(it.qty);
                r.chPcs += q;
                r.salesAmt += q * IF.num(it.rate);
                if (c.partyName) r.parties.add(norm(c.partyName));
            });
        });

        return Array.from(map.values())
            .filter((r) => r.ordPcs > 0 || r.chPcs > 0 || r.finStock !== 0)
            .sort((a, b) => (b.chPcs + b.ordPcs) - (a.chPcs + a.ordPcs) || a.name.localeCompare(b.name));
    }

    function buildPartyRows() {
        const orders = getStore('if_orders').filter((o) => inRange(o.date));
        const challans = getStore('if_challans').filter((c) => inRange(c.date));
        const partyMasters = getStore('if_parties');
        const map = new Map();

        const ensure = (pName, pId = '') => {
            const key = norm(pName, 'PARTY');
            if (!map.has(key)) {
                const pm = partyMasters.find((x) => (pId && x.id === pId) || norm(x.name) === key) || {};
                map.set(key, {
                    name: key,
                    city: pm.city || '',
                    agent: pm.agent || '',
                    marka: pm.marka || '',
                    mob: pm.mob || '',
                    ordCount: 0,
                    pendOrdCount: 0,
                    ordPcs: 0,
                    chCount: 0,
                    chPcs: 0,
                    chAmt: 0,
                    entries: []
                });
            }
            return map.get(key);
        };

        orders.forEach((o) => {
            const p = ensure(o.partyName, o.partyId);
            const pcs = sumPcs(o.items);
            p.ordCount++;
            if (o.status !== 'Complete') p.pendOrdCount++;
            p.ordPcs += pcs;
            if (!p.agent && o.agent) p.agent = o.agent;
            if (!p.marka && o.marka) p.marka = o.marka;
            p.entries.push({ kind: 'ORD', no: o.no, date: o.date, pcs, amt: sumAmt(o.items), status: o.status || 'Pending' });
        });

        challans.forEach((c) => {
            const p = ensure(c.partyName, c.partyId);
            const pcs = sumPcs(c.items);
            const amt = sumAmt(c.items);
            p.chCount++;
            p.chPcs += pcs;
            p.chAmt += amt;
            if (!p.city && c.city) p.city = c.city;
            p.entries.push({ kind: 'CH', no: c.no, date: c.date, pcs, amt, status: 'Dispatch' });
        });

        return Array.from(map.values()).sort((a, b) => (b.chPcs + b.ordPcs) - (a.chPcs + a.ordPcs) || a.name.localeCompare(b.name));
    }

    function buildAgentRows() {
        const orders = getStore('if_orders').filter((o) => inRange(o.date));
        const challans = getStore('if_challans').filter((c) => inRange(c.date));
        const parties = getStore('if_parties');
        const map = new Map();

        const ensure = (agent, transport) => {
            const a = norm(agent, 'DIRECT / NO AGENT');
            const tr = norm(transport, '-');
            const key = `${a}|||${tr}`;
            if (!map.has(key)) {
                map.set(key, { key, agent: a, transport: tr, ordCount: 0, ordPcs: 0, chCount: 0, chPcs: 0, chAmt: 0, parties: new Set() });
            }
            return map.get(key);
        };

        orders.forEach((o) => {
            const pm = parties.find((x) => x.id === o.partyId || norm(x.name) === norm(o.partyName)) || {};
            const r = ensure(o.agent || pm.agent, o.transport || pm.transport);
            r.ordCount++;
            r.ordPcs += sumPcs(o.items);
            if (o.partyName) r.parties.add(norm(o.partyName));
        });

        challans.forEach((c) => {
            const pm = parties.find((x) => x.id === c.partyId || norm(x.name) === norm(c.partyName)) || {};
            const ord = c.orderId ? orders.find((o) => o.id === c.orderId) : null;
            const r = ensure(ord?.agent || pm.agent, ord?.transport || pm.transport);
            r.chCount++;
            r.chPcs += sumPcs(c.items);
            r.chAmt += sumAmt(c.items);
            if (c.partyName) r.parties.add(norm(c.partyName));
        });

        return Array.from(map.values()).sort((a, b) => (b.ordPcs + b.chPcs) - (a.ordPcs + a.chPcs));
    }

    function buildJobWorkSummaryRows() {
        const snap = typeof IF.getJobWorkState === 'function' ? IF.getJobWorkState() : { workers: [], groups: [], totals: {} };
        const bills = getStore('if_jw_bills_list');

        return (snap.workers || []).map((w) => {
            const wBills = bills.filter((b) => String(b.workerId) === String(w.id) && inRange(b.date));
            const billAmt = wBills.reduce((a, b) => a + IF.num(b.billAmt), 0);
            const paidAmt = wBills.reduce((a, b) => a + IF.num(b.paidAmt), 0);
            const grp = (snap.groups || []).find((g) => g.key === w.group);
            return {
                id: w.id,
                name: w.name,
                group: grp ? grp.label : (w.group || '-'),
                mobile: w.mobile || '',
                diya: w.diya || 0,
                aai: w.aai || 0,
                pending: w.pending || 0,
                billAmt,
                paidAmt,
                bakiAmt: Math.max(0, billAmt - paidAmt),
                pendingItems: w.pendingItems || []
            };
        }).sort((a, b) => b.pending - a.pending || b.bakiAmt - a.bakiAmt || a.name.localeCompare(b.name));
    }

    /* ========================================================================
       1. REPORTS HUB MENU
    ======================================================================== */
    function renderMenu() {
        const orders = getStore('if_orders');
        const challans = getStore('if_challans');
        const stockIn = getStore('if_stock_in');
        const bills = getStore('if_jw_bills_list');

        const pendOrd = orders.filter((o) => o.status !== 'Complete').length;
        const compOrd = orders.filter((o) => o.status === 'Complete').length;
        const finList = DK() ? DK().getFinishedDesignSummaries() : [];
        const netFin = finList.reduce((a, b) => a + b.bachi, 0);
        const totChPcs = challans.reduce((a, c) => a + sumPcs(c.items), 0);
        const bakiBills = bills.reduce((a, b) => a + Math.max(0, IF.num(b.billAmt) - IF.num(b.paidAmt)), 0);
        const totInw = stockIn.reduce((a, x) => a + IF.num(x.pcs), 0);

        const opts = [
            {
                k: 'p',
                label: '⏳ <span class="if-gw-key">P</span>ending Orders Report',
                meta: `${pendOrd} Pending`,
                fn: () => {
                    if (typeof IF.openAllOrders === 'function') IF.openAllOrders('Pending', () => IF.openReports(true));
                    else IF.toast('⚠️ order.js link nahi hai!');
                }
            },
            {
                k: 'c',
                label: '✅ <span class="if-gw-key">C</span>ompleted Orders Report',
                meta: `${compOrd} Complete`,
                fn: () => {
                    if (typeof IF.openAllOrders === 'function') IF.openAllOrders('Complete', () => IF.openReports(true));
                    else IF.toast('⚠️ order.js link nahi hai!');
                }
            },
            {
                k: 'd',
                label: '🎨 <span class="if-gw-key">D</span>esign-Wise Sales &amp; Stock',
                meta: `${finList.length} Designs`,
                fn: () => openSubReport('design')
            },
            {
                k: 'a',
                label: '👥 P<span class="if-gw-key">a</span>rty-Wise Business Summary',
                meta: `${challans.length} Challans`,
                fn: () => openSubReport('party')
            },
            {
                k: 't',
                label: '🚛 Agent &amp; <span class="if-gw-key">T</span>ransport Summary',
                meta: `${totChPcs} Pc Dispatch`,
                fn: () => openSubReport('agent')
            },
            {
                k: 'j',
                label: '⚙️ <span class="if-gw-key">J</span>obWork &amp; Hisab Summary',
                meta: `Baki ₹${bakiBills.toFixed(0)}`,
                fn: () => openSubReport('jobwork')
            }
        ];
        if (s.menuIdx < 0 || s.menuIdx >= opts.length) s.menuIdx = 0;

        IF.repRunMenu = (i) => { s.menuIdx = i; opts[i]?.fn(); };

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">📊 Reports &amp; Business Analysis</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    [↑ ↓ + Enter] ya [P / C / D / A / T / J] shortcut se report kholein
                </div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === s.menuIdx ? 'active' : ''}" onclick="IF.repRunMenu(${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.renderShell('<h2>📊 Reports Hub</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [P/C/D/A/T/J] Shortcut · [Esc] Gateway');
        IF.renderSide('Live Business Pulse', IF.fmtDate(IF.today()), [
            { label: 'Pending Orders', meta: `${pendOrd} Orders`, active: s.menuIdx === 0 },
            { label: 'Completed Orders', meta: `${compOrd} Orders`, active: s.menuIdx === 1 },
            { label: 'Total Stock Inward', meta: `${totInw} Pcs` },
            { label: 'Total Dispatched', meta: `${totChPcs} Pcs` },
            { label: 'Net Finished Stock', meta: `${netFin} Pcs` },
            { label: 'JobWork Baki Hisab', meta: `₹ ${bakiBills.toLocaleString('en-IN')}` }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.menuIdx,
                setIdx: (i) => { s.menuIdx = i; },
                onEnter: (i) => IF.repRunMenu(i),
                onKey: (k) => {
                    const idx = opts.findIndex((x) => x.k === k);
                    if (idx >= 0) { IF.repRunMenu(idx); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.menuIdx]?.focus(), 20);
    }

    function openSubReport(viewName) {
        s.view = viewName;
        s.search = '';
        s.page = 1;
        s.navIdx = 0;
        render();
    }

    /* ========================================================================
       2. SUB-REPORTS RENDERER + A4 PRINT
    ======================================================================== */
    function renderSubReport() {
        const titles = {
            design: '🎨 Design-Wise Sales & Stock',
            party: '👥 Party-Wise Business Summary',
            agent: '🚛 Agent & Transport Summary',
            jobwork: '⚙️ JobWork & Hisab Summary'
        };

        const rawRows = s.view === 'design' ? buildDesignRows()
            : s.view === 'party' ? buildPartyRows()
            : s.view === 'agent' ? buildAgentRows()
            : buildJobWorkSummaryRows();

        const getFiltered = () => {
            const q = s.search.trim().toLowerCase();
            if (!q) return rawRows;
            return rawRows.filter((r) => {
                const blob = s.view === 'design' ? `${r.name} ${r.code} ${r.kariger}`
                    : s.view === 'party' ? `${r.name} ${r.city} ${r.agent} ${r.marka} ${r.mob}`
                    : s.view === 'agent' ? `${r.agent} ${r.transport}`
                    : `${r.name} ${r.group} ${r.mobile}`;
                return blob.toLowerCase().includes(q);
            });
        };

        const showSide = (r) => {
            if (!r) return IF.renderSide(titles[s.view], '0 Records', [], false);
            if (s.view === 'design') {
                IF.renderSide(r.name, `${r.finStock} Pc Fin`, [
                    { label: 'Ordered', meta: `${r.ordPcs} Pc (${r.ordCount} Ord)` },
                    { label: 'Dispatched', meta: `${r.chPcs} Pc (${r.chCount} Ch)`, active: true },
                    { label: 'Net Finished Stock', meta: `${r.finStock} Pc` },
                    { label: 'Sales Value', meta: `₹ ${r.salesAmt.toLocaleString('en-IN')}` },
                    { label: 'Parties Bought', meta: `${r.parties.size} Parties` }
                ], false);
            } else if (s.view === 'party') {
                IF.renderSide(r.name, `${r.city || 'Party'}`, [
                    { label: 'Orders', meta: `${r.ordCount} (${r.pendOrdCount} Pend) · ${r.ordPcs} Pc` },
                    { label: 'Challans', meta: `${r.chCount} · ${r.chPcs} Pc`, active: true },
                    { label: 'Challan Value', meta: `₹ ${r.chAmt.toLocaleString('en-IN')}` },
                    ...r.entries.slice(0, 15).map((e) => ({
                        label: `${e.kind} #${e.no} (${IF.fmtDate(e.date)})`,
                        meta: `${e.pcs} Pc${e.amt ? ` · ₹${e.amt.toLocaleString('en-IN')}` : ''}`
                    }))
                ], false);
            } else if (s.view === 'agent') {
                IF.renderSide(r.agent, r.transport, [
                    { label: 'Orders', meta: `${r.ordCount} Ord · ${r.ordPcs} Pc` },
                    { label: 'Challans', meta: `${r.chCount} Ch · ${r.chPcs} Pc`, active: true },
                    { label: 'Dispatch Value', meta: `₹ ${r.chAmt.toLocaleString('en-IN')}` },
                    ...Array.from(r.parties).slice(0, 20).map((pn) => ({ label: pn, meta: 'Party' }))
                ], false);
            } else {
                IF.renderSide(r.name, `${r.group} · ${r.pending} Pc Pend`, [
                    { label: 'Diya / Aai', meta: `${r.diya} / ${r.aai} Pc` },
                    { label: 'Bill / Paid', meta: `₹${r.billAmt.toFixed(0)} / ₹${r.paidAmt.toFixed(0)}` },
                    { label: 'Dena Baki', meta: `₹ ${r.bakiAmt.toFixed(2)}`, active: true },
                    ...r.pendingItems.map((p) => ({ label: `${p.saree} (${p.maker})`, meta: `${p.pcs} Pc` }))
                ], false);
            }
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, s.page, 25);
            if (pg.pages && s.page > pg.pages) { s.page = pg.pages; pg = IF.paginate(flt, s.page, 25); }
            if (s.navIdx >= pg.rows.length) s.navIdx = Math.max(0, pg.rows.length - 1);

            const th = document.getElementById('rep-th');
            const tb = document.getElementById('rep-tb');

            if (th) {
                th.innerHTML = s.view === 'design'
                    ? `<tr><th>Design / Code</th><th style="text-align:right;">Ordered</th><th style="text-align:right;">Dispatched</th><th style="text-align:right;">Fin Stock</th><th style="text-align:right;">Sales ₹</th></tr>`
                    : s.view === 'party'
                    ? `<tr><th>Party / City</th><th style="text-align:right;">Orders</th><th style="text-align:right;">Challans</th><th style="text-align:right;">Dispatch ₹</th></tr>`
                    : s.view === 'agent'
                    ? `<tr><th>Agent / Transport</th><th style="text-align:right;">Parties</th><th style="text-align:right;">Orders</th><th style="text-align:right;">Challans</th><th style="text-align:right;">Amount ₹</th></tr>`
                    : `<tr><th>Worker / Group</th><th style="text-align:right;">Diya / Aai</th><th style="text-align:right;">Pending Pc</th><th style="text-align:right;">Total Bill</th><th style="text-align:right;">Baki ₹</th></tr>`;
            }

            if (tb) {
                if (!pg.rows.length) {
                    tb.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--if-muted);">Koi record nahi mila</td></tr>`;
                } else if (s.view === 'design') {
                    tb.innerHTML = pg.rows.map((r, i) => `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.repPickRow(${i})">
                            <td><strong>${IF.esc(r.name)}</strong>${r.code ? `<br><small>${IF.esc(r.code)}</small>` : ''}</td>
                            <td style="text-align:right;">${r.ordPcs} Pc<br><small>${r.ordCount} Ord</small></td>
                            <td style="text-align:right; color:#15803d;"><strong>${r.chPcs} Pc</strong><br><small>${r.chCount} Ch</small></td>
                            <td style="text-align:right; color:${r.finStock < 0 ? '#b91c1c' : '#15803d'};"><strong>${r.finStock} Pc</strong></td>
                            <td style="text-align:right;">₹ ${r.salesAmt.toLocaleString('en-IN')}</td>
                        </tr>
                    `).join('');
                } else if (s.view === 'party') {
                    tb.innerHTML = pg.rows.map((r, i) => `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.repPickRow(${i})">
                            <td><strong>${IF.esc(r.name)}</strong><br><small>${IF.esc(r.city || '-')} · ${IF.esc(r.agent || '-')}</small></td>
                            <td style="text-align:right;">${r.ordPcs} Pc<br><small>${r.ordCount} (${r.pendOrdCount} Pend)</small></td>
                            <td style="text-align:right; color:#15803d;"><strong>${r.chPcs} Pc</strong><br><small>${r.chCount} Ch</small></td>
                            <td style="text-align:right;"><strong>₹ ${r.chAmt.toLocaleString('en-IN')}</strong></td>
                        </tr>
                    `).join('');
                } else if (s.view === 'agent') {
                    tb.innerHTML = pg.rows.map((r, i) => `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.repPickRow(${i})">
                            <td><strong>${IF.esc(r.agent)}</strong><br><small>Transport: ${IF.esc(r.transport)}</small></td>
                            <td style="text-align:right;">${r.parties.size}</td>
                            <td style="text-align:right;">${r.ordPcs} Pc<br><small>${r.ordCount} Ord</small></td>
                            <td style="text-align:right;"><strong>${r.chPcs} Pc</strong><br><small>${r.chCount} Ch</small></td>
                            <td style="text-align:right;">₹ ${r.chAmt.toLocaleString('en-IN')}</td>
                        </tr>
                    `).join('');
                } else {
                    tb.innerHTML = pg.rows.map((r, i) => `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.repPickRow(${i})">
                            <td><strong>${IF.esc(r.name)}</strong><br><small>${IF.esc(r.group)}</small></td>
                            <td style="text-align:right;">${r.diya} / ${r.aai}</td>
                            <td style="text-align:right;"><strong>${r.pending} Pc</strong></td>
                            <td style="text-align:right;">₹ ${r.billAmt.toLocaleString('en-IN')}</td>
                            <td style="text-align:right; color:${r.bakiAmt > 0 ? '#b91c1c' : '#15803d'};"><strong>₹ ${r.bakiAmt.toLocaleString('en-IN')}</strong></td>
                        </tr>
                    `).join('');
                }
            }
            const pgBox = document.getElementById('rep-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkRepModPage');
            showSide(pg.rows[s.navIdx]);
        };

        IF.repPickRow = (i) => {
            s.navIdx = i;
            document.querySelectorAll('#rep-tb .if-nav-row').forEach((tr, idx) => tr.classList.toggle('active', idx === i));
            showSide(IF.paginate(getFiltered(), s.page, 25).rows[i]);
        };

        IF.repPrintCurrent = () => {
            const flt = getFiltered();
            if (!flt.length) return IF.toast('⚠️ Print karne ke liye koi record nahi hai!');
            let th = '', rowsHtml = '';
            if (s.view === 'design') {
                th = `<tr><th>#</th><th>DESIGN</th><th style="text-align:right;">ORD</th><th style="text-align:right;">CHALLAN</th><th style="text-align:right;">FIN STK</th><th style="text-align:right;">SALES ₹</th></tr>`;
                rowsHtml = flt.map((r, i) => `<tr><td>${i + 1}</td><td><b>${IF.esc(r.name)}</b></td><td style="text-align:right;">${r.ordPcs}</td><td style="text-align:right;">${r.chPcs}</td><td style="text-align:right;">${r.finStock}</td><td style="text-align:right;">₹${r.salesAmt.toLocaleString('en-IN')}</td></tr>`).join('');
            } else if (s.view === 'party') {
                th = `<tr><th>#</th><th>PARTY</th><th style="text-align:right;">ORD PCS</th><th style="text-align:right;">CH PCS</th><th style="text-align:right;">AMOUNT ₹</th></tr>`;
                rowsHtml = flt.map((r, i) => `<tr><td>${i + 1}</td><td><b>${IF.esc(r.name)}</b><br><small>${IF.esc(r.city || '-')}</small></td><td style="text-align:right;">${r.ordPcs}</td><td style="text-align:right;">${r.chPcs}</td><td style="text-align:right;">₹${r.chAmt.toLocaleString('en-IN')}</td></tr>`).join('');
            } else if (s.view === 'agent') {
                th = `<tr><th>#</th><th>AGENT / TRANSPORT</th><th style="text-align:right;">ORD PCS</th><th style="text-align:right;">CH PCS</th><th style="text-align:right;">AMOUNT ₹</th></tr>`;
                rowsHtml = flt.map((r, i) => `<tr><td>${i + 1}</td><td><b>${IF.esc(r.agent)}</b><br><small>${IF.esc(r.transport)}</small></td><td style="text-align:right;">${r.ordPcs}</td><td style="text-align:right;">${r.chPcs}</td><td style="text-align:right;">₹${r.chAmt.toLocaleString('en-IN')}</td></tr>`).join('');
            } else {
                th = `<tr><th>#</th><th>WORKER</th><th style="text-align:right;">PENDING</th><th style="text-align:right;">BILL ₹</th><th style="text-align:right;">BAKI ₹</th></tr>`;
                rowsHtml = flt.map((r, i) => `<tr><td>${i + 1}</td><td><b>${IF.esc(r.name)}</b> (${IF.esc(r.group)})</td><td style="text-align:right;">${r.pending} Pc</td><td style="text-align:right;">₹${r.billAmt.toLocaleString('en-IN')}</td><td style="text-align:right;">₹${r.bakiAmt.toLocaleString('en-IN')}</td></tr>`).join('');
            }
            try {
                const w = window.open('', '_blank', 'width=850,height=780');
                if (!w) return IF.toast('⚠️ Popup block hai!');
                w.document.open();
                w.document.write(`<html><head><title>${IF.esc(titles[s.view])}</title><style>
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
                            <div><strong style="font-size:19px;color:#5A2E3C;">INDIAN FABRICS</strong><div style="margin-top:2px;">${IF.esc(titles[s.view])}</div></div>
                            <div style="text-align:right;"><div>${s.fromDate || s.toDate ? `${IF.fmtDate(s.fromDate) || '...'} to ${IF.fmtDate(s.toDate) || '...'}` : 'All Dates'}</div><div><b>Records:</b> ${flt.length}</div></div>
                        </div>
                        <table><thead>${th}</thead><tbody>${rowsHtml}</tbody></table>
                    </div>
                    <script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script>
                </body></html>`);
                w.document.close();
            } catch (err) {
                console.error('[reports:print]', err);
                IF.toast(`⚠️ Print error: ${err?.message || 'Blocked'}`);
            }
        };

        const headL = `
            <h2>${titles[s.view]}</h2>
            <button type="button" class="if-tab" onclick="IF.repPrintCurrent()">🖨️ Print A4 [Alt+P]</button>
            <button type="button" class="if-btn" onclick="IF.openReports(true); IF.onEsc();">← Reports Menu</button>
        `;

        const left = `
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
                <input id="rep-from" type="date" value="${IF.esc(s.fromDate)}" onchange="IF.repSetDates()" style="width:140px;" title="From Date">
                <input id="rep-to" type="date" value="${IF.esc(s.toDate)}" onchange="IF.repSetDates()" style="width:140px;" title="To Date">
                ${(s.fromDate || s.toDate) ? `<button type="button" class="if-btn" onclick="IF.repClearDates()">All Dates</button>` : ''}
                <input id="rep-q" value="${IF.esc(s.search)}" placeholder="🔍 Search..." autocomplete="off" style="flex:1; min-width:180px;">
            </div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead id="rep-th"></thead>
                    <tbody id="rep-tb"></tbody>
                </table>
            </div>
            <div id="rep-pg"></div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Alt+P] Print A4 · [/] Search · [Esc] Reports Menu');
        drawRows();

        const qEl = document.getElementById('rep-q');
        if (qEl) {
            qEl.addEventListener('input', () => {
                s.search = qEl.value;
                s.page = 1;
                s.navIdx = 0;
                drawRows();
            });
            qEl.focus();
        }

        IF.bindFormControls({
            listNav: {
                selector: '#rep-tb .if-nav-row',
                searchId: 'rep-q',
                getIdx: () => s.navIdx,
                setIdx: (i) => { s.navIdx = i; },
                onHighlight: (i) => showSide(IF.paginate(getFiltered(), s.page, 25).rows[i]),
                onEnter: (i) => IF.repPickRow(i)
            }
        });
    }

    function render() {
        if (s.view === 'menu') renderMenu();
        else renderSubReport();
    }

    if (!window._ifRepKeyBound) {
        window._ifRepKeyBound = true;
        window.addEventListener('keydown', (e) => {
            if (!e || !e.key || IF.screen !== 'dk-reports') return;
            if (e.altKey && e.key.toLowerCase() === 'p' && s.view !== 'menu') {
                e.preventDefault();
                e.stopImmediatePropagation();
                IF.repPrintCurrent();
            }
        }, true);
    }
})();