(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const JW = IF._JW = IF._JW || {};
    const E = () => IF._JWE;
    const getSnap = () => IF.getJobWorkState();

    const s = {
        ownIdx: 0,
        ownWrkNav: 0,
        ownWrkSearch: '',
        ownWorkerId: null,
        ownGdmNav: 0,
        ownGdmSearch: '',
        ownGodamKey: null,

        stkBucket: 'all',
        stkSearch: '',
        stkNav: 0,
        stkDetailKey: null
    };

    /* ========================================================================
       1. OWNER REPORT (5-KPI RECONCILIATION + WORKERS + GODAM)
    ======================================================================== */
    function openOwnerMenu() {
        const snap = getSnap();
        const t = snap.totals;
        IF.screen = 'jw-owner-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => JW.renderGateway?.();

        const opts = [
            { label: '1. Har Job Worker Ke Pass', meta: `${t.pending} Pcs`, fn: () => { s.ownWrkSearch = ''; s.ownWrkNav = 0; openOwnerWorkers(); } },
            { label: '2. Godam Me Maujud (WIP / Finished / Lott)', meta: `${t.raw + t.finished + t.lott} Pcs`, fn: () => { s.ownGdmSearch = ''; s.ownGdmNav = 0; openOwnerGodam(); } }
        ];
        if (s.ownIdx < 0 || s.ownIdx >= opts.length) s.ownIdx = 0;

        const left = `
            <div style="display:grid; grid-template-columns:repeat(5,1fr); gap:8px; margin-bottom:14px;">
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Godam WIP</small><div style="font-weight:800;">${t.raw} Pc</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Worker Pass</small><div style="font-weight:800;">${t.pending} Pc</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Finished</small><div style="font-weight:800;">${t.finished} Pc</div></div>
                <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:8px; padding:8px; text-align:center;"><small>Lott</small><div style="font-weight:800;">${t.lott} Pc</div></div>
                <div style="background:var(--if-primary); color:#fff; border-radius:8px; padding:8px; text-align:center;"><small>Kul Saree</small><div style="font-weight:800;">${t.total} Pc</div></div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === s.ownIdx ? 'active' : ''}" onclick="IF.jwRunOwn(${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.jwRunOwn = (i) => { s.ownIdx = i; opts[i]?.fn(); };
        IF.renderShell('<h2>Owner Report (100% Reconciliation)</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [Esc] JobWork Hub');
        IF.renderSide('Reconciliation', `${t.total} Pcs`, [
            { label: 'Godam WIP', meta: `${t.raw} Pc` },
            { label: 'Worker Pending', meta: `${t.pending} Pc`, active: true },
            { label: 'Finished Ready', meta: `${t.finished} Pc` },
            { label: 'Lott / Damage', meta: `${t.lott} Pc` }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.ownIdx,
                setIdx: (i) => { s.ownIdx = i; },
                onEnter: (i) => IF.jwRunOwn(i)
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.ownIdx]?.focus(), 20);
    }

    function openOwnerWorkers() {
        const snap = getSnap();
        IF.screen = 'jw-owner-workers';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openOwnerMenu();

        const getFiltered = () => {
            const q = s.ownWrkSearch.trim().toLowerCase();
            return snap.workers.filter((w) => !q || `${w.name} ${E().grpLabel(w.group)} ${w.mobile}`.toLowerCase().includes(q));
        };

        const showSide = (w) => {
            if (!w) return IF.renderSide('Worker Pending', '0', [], false);
            IF.renderSide(w.name, `${w.pending} Pc Pending`, w.pendingItems.map((p) => ({
                label: `${p.saree} (${p.maker})`,
                meta: `${p.pcs} Pc`
            })), false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            if (s.ownWrkNav >= flt.length) s.ownWrkNav = Math.max(0, flt.length - 1);
            const tb = document.getElementById('jw-ow-tb');
            if (tb) {
                tb.innerHTML = flt.length ? flt.map((w, i) => `
                    <tr class="if-nav-row ${i === s.ownWrkNav ? 'active' : ''}" onclick="IF.jwOpenOwnWrkDetail('${IF.esc(w.id)}')">
                        <td><strong>${IF.esc(w.name)}</strong><br><small>${IF.esc(E().grpLabel(w.group))}</small></td>
                        <td style="text-align:right;">${w.diya}</td>
                        <td style="text-align:right;">${w.aai}</td>
                        <td style="text-align:right;"><strong>${w.pending} Pc</strong></td>
                    </tr>
                `).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi worker nahi</td></tr>`;
            }
            showSide(flt[s.ownWrkNav]);
        };

        IF.jwOpenOwnWrkDetail = (wId) => { s.ownWorkerId = wId; openOwnerWorkerDetail(); };

        IF.renderShell('<h2>Har Job Worker Ke Pass</h2>', `
            <div class="if-row"><label>🔍 Search Worker :</label><input id="jw-ow-q" value="${IF.esc(s.ownWrkSearch)}" placeholder="Worker / Group..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Worker / Group</th><th style="text-align:right;">Diya</th><th style="text-align:right;">Aai</th><th style="text-align:right;">Pending</th></tr></thead><tbody id="jw-ow-tb"></tbody></table></div>
        `, '[↑ ↓] Worker · [Enter] Pending Detail · [Esc] Owner Report');
        drawRows();

        const qEl = document.getElementById('jw-ow-q');
        if (qEl) {
            qEl.addEventListener('input', () => { s.ownWrkSearch = qEl.value; s.ownWrkNav = 0; drawRows(); });
            qEl.focus();
        }
        IF.bindFormControls({
            listNav: {
                selector: '#jw-ow-tb .if-nav-row',
                searchId: 'jw-ow-q',
                getIdx: () => s.ownWrkNav,
                setIdx: (i) => { s.ownWrkNav = i; },
                onHighlight: (i) => showSide(getFiltered()[i]),
                onEnter: (i) => { const w = getFiltered()[i]; if (w) IF.jwOpenOwnWrkDetail(w.id); }
            }
        });
    }

    function openOwnerWorkerDetail() {
        const w = getSnap().workers.find((x) => x.id === s.ownWorkerId);
        if (!w) return openOwnerWorkers();
        IF.screen = 'jw-owner-worker-detail';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openOwnerWorkers();

        IF.jwOwnShareWA = (wId) => JW.shareWA?.(wId);
        IF.jwOwnJump = (wId) => JW.jumpToWorker?.(wId);

        const headL = `
            <h2>${IF.esc(w.name)} (${IF.esc(E().grpLabel(w.group))})</h2>
            <button type="button" class="if-tab" onclick="IF.jwOwnShareWA('${IF.esc(w.id)}')">📱 WhatsApp</button>
            <button type="button" class="if-tab" onclick="IF.jwOwnJump('${IF.esc(w.id)}')">Open Out / In →</button>
        `;

        const left = `
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>#</th><th>Saree Design</th><th>Kariger</th><th>Completed Trail</th><th style="text-align:right;">Pending</th></tr></thead>
                    <tbody>
                        ${w.pendingItems.length ? w.pendingItems.map((p, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td><strong>${IF.esc(p.saree)}</strong></td>
                                <td>${IF.esc(p.maker)}</td>
                                <td>${IF.esc(E().formatTrail(p.doneStages, 'unfinished'))}</td>
                                <td style="text-align:right;"><strong>${p.pcs} Pc</strong></td>
                            </tr>
                        `).join('') : `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--if-muted);">Koi pending saree nahi</td></tr>`}
                    </tbody>
                </table>
            </div>
        `;
        IF.renderShell(headL, left, '[Esc] Workers List');
        IF.renderSide(w.name, `${w.pending} Pc Pending`, [
            { label: 'Total Diya', meta: `${w.diya} Pc` },
            { label: 'Total Aai', meta: `${w.aai} Pc` },
            { label: 'Abhi Pending', meta: `${w.pending} Pc`, active: true }
        ], false);
    }

    function openOwnerGodam() {
        const snap = getSnap();
        IF.screen = 'jw-owner-godam';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openOwnerMenu();

        const getFiltered = () => {
            const q = s.ownGdmSearch.trim().toLowerCase();
            return snap.godamSummaries.filter((g) => !q || `${g.saree} ${g.maker} ${g.bucket}`.toLowerCase().includes(q));
        };

        const showSide = (g) => {
            if (!g) return IF.renderSide('Godam Detail', '0', [], false);
            IF.renderSide(g.saree, `${g.pcs} Pc`, g.batches.map((b) => ({
                label: E().formatTrail(b.doneStages, b.bucket),
                meta: `${b.pcs} Pc`
            })), false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            if (s.ownGdmNav >= flt.length) s.ownGdmNav = Math.max(0, flt.length - 1);
            const tb = document.getElementById('jw-og-tb');
            if (tb) {
                tb.innerHTML = flt.length ? flt.map((g, i) => `
                    <tr class="if-nav-row ${i === s.ownGdmNav ? 'active' : ''}" onclick="IF.jwOpenOwnGodamDetail('${encodeURIComponent(g.summaryKey)}')">
                        <td><strong>${IF.esc(g.saree)}</strong></td>
                        <td>${IF.esc(g.maker)}</td>
                        <td>${g.bucket === 'finished' ? 'Finished' : (g.bucket === 'lott' ? 'Lott' : 'Godam WIP')}</td>
                        <td style="text-align:right;"><strong>${g.pcs} Pc</strong></td>
                    </tr>
                `).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Godam khali hai</td></tr>`;
            }
            showSide(flt[s.ownGdmNav]);
        };

        IF.jwOpenOwnGodamDetail = (enc) => { s.ownGodamKey = decodeURIComponent(enc); openOwnerGodamDetail(); };

        IF.renderShell('<h2>Godam Me Maujud</h2>', `
            <div class="if-row"><label>🔍 Search Stock :</label><input id="jw-og-q" value="${IF.esc(s.ownGdmSearch)}" placeholder="Saree / Kariger / Status..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Saree Design</th><th>Kariger</th><th>Status</th><th style="text-align:right;">Available</th></tr></thead><tbody id="jw-og-tb"></tbody></table></div>
        `, '[↑ ↓] Row · [Enter] Stages Detail · [Esc] Owner Report');
        drawRows();

        const qEl = document.getElementById('jw-og-q');
        if (qEl) {
            qEl.addEventListener('input', () => { s.ownGdmSearch = qEl.value; s.ownGdmNav = 0; drawRows(); });
            qEl.focus();
        }
        IF.bindFormControls({
            listNav: {
                selector: '#jw-og-tb .if-nav-row',
                searchId: 'jw-og-q',
                getIdx: () => s.ownGdmNav,
                setIdx: (i) => { s.ownGdmNav = i; },
                onHighlight: (i) => showSide(getFiltered()[i]),
                onEnter: (i) => { const g = getFiltered()[i]; if (g) IF.jwOpenOwnGodamDetail(encodeURIComponent(g.summaryKey)); }
            }
        });
    }

    function openOwnerGodamDetail() {
        const g = getSnap().godamSummaries.find((x) => x.summaryKey === s.ownGodamKey);
        if (!g) return openOwnerGodam();
        IF.screen = 'jw-owner-godam-detail';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openOwnerGodam();

        IF.renderShell(`<h2>${IF.esc(g.saree)} (${IF.esc(g.maker)})</h2>`, `
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>#</th><th>Completed Stages Trail</th><th>Last Date</th><th style="text-align:right;">Available</th></tr></thead>
                    <tbody>
                        ${g.batches.map((b, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td><strong>${IF.esc(E().formatTrail(b.doneStages, b.bucket))}</strong></td>
                                <td>${IF.esc(IF.fmtDate(b.lastDate))}</td>
                                <td style="text-align:right;"><strong>${b.pcs} Pc</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `, '[Esc] Godam Summary');
        IF.renderSide(g.saree, `${g.pcs} Pc`, g.batches.map((b) => ({
            label: E().formatTrail(b.doneStages, b.bucket),
            meta: `${b.pcs} Pc`
        })), false);
    }

    /* ========================================================================
       2. SAREE STOCK (TABS + SEARCH + PASSBOOK)
    ======================================================================== */
    function openStockList() {
        const snap = getSnap();
        IF.screen = 'jw-stock-list';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => JW.renderGateway?.();

        const tabs = [
            { key: 'all', lbl: 'Sabhi' },
            { key: 'unfinished', lbl: 'Kaam Baaki (WIP)' },
            { key: 'finished', lbl: 'Finished (Ready)' },
            { key: 'lott', lbl: 'Lott' }
        ];

        const getFiltered = () => {
            const q = s.stkSearch.trim().toLowerCase();
            return snap.godamSummaries
                .filter((g) => s.stkBucket === 'all' || g.bucket === s.stkBucket)
                .filter((g) => !q || `${g.saree} ${g.maker} ${g.batches.map((b) => E().formatTrail(b.doneStages, b.bucket)).join(' ')}`.toLowerCase().includes(q));
        };

        const showSide = (g) => {
            if (!g) return IF.renderSide('Saree Stock', '0', [], false);
            IF.renderSide(g.saree, `${g.pcs} Pc`, g.batches.map((b) => ({
                label: E().formatTrail(b.doneStages, b.bucket),
                meta: `${b.pcs} Pc`
            })), false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            if (s.stkNav >= flt.length) s.stkNav = Math.max(0, flt.length - 1);
            const tb = document.getElementById('jw-stk-tb');
            if (tb) {
                tb.innerHTML = flt.length ? flt.map((g, i) => `
                    <tr class="if-nav-row ${i === s.stkNav ? 'active' : ''}" onclick="IF.jwOpenStockDetail('${encodeURIComponent(g.summaryKey)}')">
                        <td><strong>${IF.esc(g.saree)}</strong></td>
                        <td>${IF.esc(g.maker)}</td>
                        <td>${g.bucket === 'finished' ? 'Finished' : (g.bucket === 'lott' ? 'Lott' : 'Godam WIP')}</td>
                        <td style="text-align:right;"><strong>${g.pcs} Pc</strong></td>
                    </tr>
                `).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi stock nahi mila</td></tr>`;
            }
            showSide(flt[s.stkNav]);
        };

        IF.jwSetStkTab = (k) => { s.stkBucket = k; s.stkNav = 0; openStockList(); };
        IF.jwOpenStockDetail = (enc) => { s.stkDetailKey = decodeURIComponent(enc); openStockDetail(); };

        const headL = `
            <h2>Saree Stock</h2>
            ${tabs.map((t) => {
                const cnt = (t.key === 'all' ? snap.godamSummaries : snap.godamSummaries.filter((x) => x.bucket === t.key)).reduce((sum, x) => sum + x.pcs, 0);
                return `<button type="button" class="if-tab ${s.stkBucket === t.key ? 'active' : ''}" onclick="IF.jwSetStkTab('${t.key}')">${IF.esc(t.lbl)} (${cnt})</button>`;
            }).join('')}
        `;

        IF.renderShell(headL, `
            <div class="if-row"><label>🔍 Search Stock :</label><input id="jw-stk-q" value="${IF.esc(s.stkSearch)}" placeholder="Saree, Kariger, Stage..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Saree Design</th><th>Kariger</th><th>Bucket</th><th style="text-align:right;">Bachi</th></tr></thead><tbody id="jw-stk-tb"></tbody></table></div>
        `, '[↑ ↓] Row · [Enter] Trail & Passbook · [Esc] JobWork Hub');
        drawRows();

        const qEl = document.getElementById('jw-stk-q');
        if (qEl) {
            qEl.addEventListener('input', () => { s.stkSearch = qEl.value; s.stkNav = 0; drawRows(); });
            qEl.focus();
        }
        IF.bindFormControls({
            listNav: {
                selector: '#jw-stk-tb .if-nav-row',
                searchId: 'jw-stk-q',
                getIdx: () => s.stkNav,
                setIdx: (i) => { s.stkNav = i; },
                onHighlight: (i) => showSide(getFiltered()[i]),
                onEnter: (i) => { const g = getFiltered()[i]; if (g) IF.jwOpenStockDetail(encodeURIComponent(g.summaryKey)); }
            }
        });
    }

    function openStockDetail() {
        const snap = getSnap();
        const g = snap.godamSummaries.find((x) => x.summaryKey === s.stkDetailKey);
        if (!g) return openStockList();
        IF.screen = 'jw-stock-detail';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => openStockList();

        const workerRunning = snap.pendingBatches.filter((p) => p.saree === g.saree && p.maker === g.maker);
        const sH = E().safeArr(E().getStoreSync(E().KEYS.HIST_KEY)).filter((h) => {
            if (!h) return false;
            return E().normText(h.sareeName || h.name || h.saree, 'GENERAL SAREE') === g.saree
                && E().normText(h.karigerName || h.kariger || h.partyName, 'KARKHANA') === g.maker;
        }).slice().reverse().slice(0, 40);

        const left = `
            <div class="if-sec">1. Godam Stage-Wise Stock</div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>#</th><th>Completed Stages Trail</th><th style="text-align:right;">Available</th></tr></thead>
                    <tbody>${g.batches.map((b, i) => `<tr><td>${i + 1}</td><td><strong>${IF.esc(E().formatTrail(b.doneStages, b.bucket))}</strong></td><td style="text-align:right;"><strong>${b.pcs} Pc</strong></td></tr>`).join('')}</tbody>
                </table>
            </div>

            ${workerRunning.length ? `
                <div class="if-sec">2. Workers Ke Pass Pending</div>
                <div class="table-responsive">
                    <table class="if-tbl">
                        <thead><tr><th>Worker</th><th>Group</th><th>Trail</th><th style="text-align:right;">Pending</th></tr></thead>
                        <tbody>${workerRunning.map((p) => `<tr><td><strong>${IF.esc(p.workerName)}</strong></td><td>${IF.esc(E().grpLabel(p.workerGroup))}</td><td>${IF.esc(E().formatTrail(p.doneStages, 'unfinished'))}</td><td style="text-align:right;"><strong>${p.pcs} Pc</strong></td></tr>`).join('')}</tbody>
                    </table>
                </div>
            ` : ''}

            <div class="if-sec">Movement Passbook (Recent 40)</div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>Tarikh</th><th>Detail</th><th style="text-align:right;">Aai (+)</th><th style="text-align:right;">Gayi (-)</th></tr></thead>
                    <tbody>
                        ${sH.map((h) => {
                            const isOut = h.isOut === true || E().safeNum(h.gai) > 0;
                            const q = isOut ? E().safeInt(h.gai) : E().safeInt(h.aai);
                            return `<tr><td>${IF.fmtDate(h.date)}</td><td>${IF.esc(h.typeLabel || h.note || '-')}</td><td style="text-align:right;">${!isOut ? `+${q}` : '-'}</td><td style="text-align:right;">${isOut ? `-${q}` : '-'}</td></tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;

        IF.renderShell(`<h2>${IF.esc(g.saree)} (${IF.esc(g.maker)})</h2>`, left, '[Esc] Saree Stock');
        IF.renderSide(g.saree, `${g.pcs} Pc`, g.batches.map((b) => ({ label: E().formatTrail(b.doneStages, b.bucket), meta: `${b.pcs} Pc` })), false);
    }

    JW.openOwnerMenu = openOwnerMenu;
    JW.openStockList = openStockList;
})();