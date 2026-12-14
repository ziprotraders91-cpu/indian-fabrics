(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const s = {
        view: 'list',      // 'list' | 'detail' | 'adjust'
        filter: 'all',     // 'all' | 'positive' | 'negative'
        search: '',
        page: 1,
        navIdx: 0,
        selSaree: '',
        adjType: 'in',     // 'in' | 'out'
        isSaving: false
    };

    IF.openFinishedStock = async () => {
        await DK().preloadDukan();
        s.view = 'list';
        s.filter = 'all';
        s.search = '';
        s.page = 1;
        s.navIdx = 0;
        renderList();
    };

    window.dkFsPage = (p) => {
        s.page = p;
        s.navIdx = 0;
        renderList();
    };

    /* ========================================================================
       1. FINISHED STOCK LIST (POSITIVE + NEGATIVE TALLY VIEW)
    ======================================================================== */
    function renderList() {
        s.view = 'list';
        IF.screen = 'dk-finished-stock';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openGateway();

        const summaries = DK().getFinishedDesignSummaries();
        const designs = DK().getSync(DK().KEYS.DESIGNS);

        let posPcs = 0, negPcs = 0, netPcs = 0, negCount = 0;
        summaries.forEach((x) => {
            netPcs += x.bachi;
            if (x.bachi > 0) posPcs += x.bachi;
            else if (x.bachi < 0) { negPcs += x.bachi; negCount++; }
        });

        const getFiltered = () => {
            const q = s.search.trim().toLowerCase();
            return summaries.filter((x) => {
                if (s.filter === 'positive' && x.bachi <= 0) return false;
                if (s.filter === 'negative' && x.bachi >= 0) return false;
                if (!q) return true;
                const dObj = designs.find((d) => DK().norm(d.sareeName || d.design) === x.sareeName);
                const kTxt = x.karigers.map((k) => k.karigerName).join(' ');
                const blob = `${x.sareeName} ${dObj?.design || ''} ${dObj?.code || ''} ${kTxt}`.toLowerCase();
                return blob.includes(q);
            });
        };

        const showSide = (row) => {
            if (!row) return IF.renderSide('Finished Stock', '0', [], false);
            const dObj = designs.find((d) => DK().norm(d.sareeName || d.design) === row.sareeName);
            IF.renderSide(row.sareeName, `Net: ${row.bachi} Pc`, [
                { label: `Total Tayyar (+)`, meta: `${row.aai} Pc` },
                { label: `Total Challan (-)`, meta: `${row.gai} Pc` },
                { label: `Net Bachi Stock`, meta: `${row.bachi} Pc`, active: true },
                ...(dObj ? [{ label: `Barcode: ${dObj.code || '-'}`, meta: dObj.design }] : []),
                ...row.karigers.map((k) => ({
                    label: `Kariger: ${k.karigerName}`,
                    meta: `${k.bachi} Pc (${k.aai}-${k.gai})`
                }))
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, s.page, 25);
            if (pg.pages && s.page > pg.pages) {
                s.page = pg.pages;
                pg = IF.paginate(flt, s.page, 25);
            }
            if (s.navIdx >= pg.rows.length) s.navIdx = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('fs-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((r, i) => {
                    const dObj = designs.find((d) => DK().norm(d.sareeName || d.design) === r.sareeName);
                    const bStyle = r.bachi < 0
                        ? 'color:#b91c1c; background:#fef2f2; padding:2px 8px; border-radius:999px; font-weight:800;'
                        : (r.bachi > 0 ? 'color:#15803d; font-weight:800;' : 'color:#6b7280;');
                    const escName = IF.esc(r.sareeName);
                    return `
                        <tr class="if-nav-row ${i === s.navIdx ? 'active' : ''}" onclick="IF.fsOpenDetail('${escName}')">
                            <td>
                                <strong>${escName}</strong>
                                ${dObj ? `<br><small>Design: ${IF.esc(dObj.design)}${dObj.code ? ` · ${IF.esc(dObj.code)}` : ''}</small>` : ''}
                            </td>
                            <td style="text-align:right;">+${r.aai}</td>
                            <td style="text-align:right;">-${r.gai}</td>
                            <td style="text-align:right;"><span style="${bStyle}">${r.bachi} Pc</span></td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi finished stock record nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('fs-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkFsPage');
            showSide(pg.rows[s.navIdx]);
        };

        IF.fsSetFilter = (f) => { s.filter = f; s.page = 1; s.navIdx = 0; renderList(); };
        IF.fsOpenDetail = (name) => { s.selSaree = name; renderDetail(); };
        IF.fsOpenAdjust = (presetName = '') => {
            s.selSaree = presetName;
            s.adjType = 'in';
            renderAdjust();
        };

        const headL = `
            <h2>✨ Finished Stock (${summaries.length})</h2>
            <button type="button" class="if-tab" onclick="IF.fsOpenAdjust('')">+ Opening / Adjust Stock</button>
        `;

        const left = `
            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; margin-bottom:14px;">
                <button type="button" class="if-stock-card ${s.filter === 'positive' ? 'active' : ''}" onclick="IF.fsSetFilter('positive')" style="padding:10px; border-radius:8px; text-align:center;">
                    <div style="font-size:10.5px; font-weight:700; text-transform:uppercase;">Available (+)</div>
                    <div style="font-size:19px; font-weight:800; font-family:'Playfair Display',serif; margin-top:2px;">${posPcs} Pcs</div>
                </button>
                <button type="button" class="if-stock-card ${s.filter === 'negative' ? 'active' : ''}" onclick="IF.fsSetFilter('negative')" style="padding:10px; border-radius:8px; text-align:center;">
                    <div style="font-size:10.5px; font-weight:700; text-transform:uppercase; ${s.filter !== 'negative' && negCount ? 'color:#b91c1c;' : ''}">Negative (${negCount})</div>
                    <div style="font-size:19px; font-weight:800; font-family:'Playfair Display',serif; margin-top:2px; ${s.filter !== 'negative' && negCount ? 'color:#b91c1c;' : ''}">${negPcs} Pcs</div>
                </button>
                <button type="button" class="if-stock-card ${s.filter === 'all' ? 'active' : ''}" onclick="IF.fsSetFilter('all')" style="padding:10px; border-radius:8px; text-align:center;">
                    <div style="font-size:10.5px; font-weight:700; text-transform:uppercase;">Net Stock</div>
                    <div style="font-size:19px; font-weight:800; font-family:'Playfair Display',serif; margin-top:2px;">${netPcs} Pcs</div>
                </button>
            </div>

            <div class="if-row">
                <label>🔍 Search Design :</label>
                <input id="fs-q" value="${IF.esc(s.search)}" placeholder="Design, Saree, Barcode Code ya Kariger..." autocomplete="off">
            </div>

            <div class="table-responsive">
                <table class="if-tbl">
                    <thead>
                        <tr>
                            <th>Saree / Design</th>
                            <th style="text-align:right;">Tayyar (+)</th>
                            <th style="text-align:right;">Challan (-)</th>
                            <th style="text-align:right;">Net Bachi</th>
                        </tr>
                    </thead>
                    <tbody id="fs-tb"></tbody>
                </table>
            </div>
            <div id="fs-pg"></div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Enter] Passbook Dekhein · [/] Search · [Esc] Gateway');
        drawRows();

        const qEl = document.getElementById('fs-q');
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
                selector: '#fs-tb .if-nav-row',
                searchId: 'fs-q',
                getIdx: () => s.navIdx,
                setIdx: (i) => { s.navIdx = i; },
                onHighlight: (i) => showSide(IF.paginate(getFiltered(), s.page, 25).rows[i]),
                onEnter: (i) => {
                    const row = IF.paginate(getFiltered(), s.page, 25).rows[i];
                    if (row) IF.fsOpenDetail(row.sareeName);
                }
            }
        });
    }

    /* ========================================================================
       2. DESIGN PASSBOOK & KARIGER BREAKDOWN
    ======================================================================== */
    function renderDetail() {
        s.view = 'detail';
        IF.screen = 'dk-finished-detail';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => renderList();

        const summaries = DK().getFinishedDesignSummaries();
        const row = summaries.find((x) => x.sareeName === s.selSaree);
        const hist = DK().getSync(DK().KEYS.HIST).filter((h) => {
            if (!h) return false;
            const isFin = h.stageBucket
                ? String(h.stageBucket).toLowerCase() === 'finished'
                : ['finished', 'finish', 'calender'].includes(String(h.type || '').toLowerCase());
            return isFin && DK().norm(h.sareeName || h.name || h.saree) === s.selSaree;
        }).slice().sort((a, b) => (IF.num(b.timestamp) - IF.num(a.timestamp)));

        IF.fsDelManual = (id) => {
            IF.askAccept(async () => {
                const next = DK().getSync(DK().KEYS.HIST).filter((h) => String(h.id) !== String(id));
                await DK().setAsync(DK().KEYS.HIST, next);
                if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
                IF.toast('🗑️ Manual Entry Delete Ho Gayi!');
                renderDetail();
            }, null, '🗑️ Is manual stock entry ko delete karein?');
        };

        const headL = `
            <h2>✨ ${IF.esc(s.selSaree)} — Passbook</h2>
            <button type="button" class="if-tab" onclick="IF.fsOpenAdjust('${IF.esc(s.selSaree)}')">+ Adjust Stock</button>
        `;

        const left = `
            <div class="if-sec">1. Kariger-Wise Balance (Net: ${row ? row.bachi : 0} Pc)</div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>Kariger / Source</th><th style="text-align:right;">Aai (+)</th><th style="text-align:right;">Gayi (-)</th><th style="text-align:right;">Net</th></tr></thead>
                    <tbody>
                        ${row && row.karigers.length ? row.karigers.map((k) => `
                            <tr>
                                <td><strong>${IF.esc(k.karigerName)}</strong></td>
                                <td style="text-align:right;">+${k.aai}</td>
                                <td style="text-align:right;">-${k.gai}</td>
                                <td style="text-align:right;"><strong style="color:${k.bachi < 0 ? '#b91c1c' : '#15803d'};">${k.bachi} Pc</strong></td>
                            </tr>
                        `).join('') : `<tr><td colspan="4" style="text-align:center; padding:12px;">No balance</td></tr>`}
                    </tbody>
                </table>
            </div>

            <div class="if-sec">2. Finished Movement Passbook (${hist.length})</div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>Tarikh</th><th>Detail / Party</th><th>Kariger</th><th style="text-align:right;">Aai (+)</th><th style="text-align:right;">Gayi (-)</th><th></th></tr></thead>
                    <tbody>
                        ${hist.length ? hist.map((h) => {
                            const isOut = h.isOut === true || IF.num(h.gai) > 0;
                            const q = Math.round(isOut ? IF.num(h.gai || h.pcs) : IF.num(h.aai || h.pcs));
                            const isMan = String(h.id || '').startsWith('fs_man_');
                            return `
                                <tr>
                                    <td>${IF.fmtDate(h.date)}</td>
                                    <td>${IF.esc(h.typeLabel || h.partyName || h.note || '-')}</td>
                                    <td>${IF.esc(h.karigerName || '-')}</td>
                                    <td style="text-align:right; color:#15803d;">${!isOut ? `+${q}` : '-'}</td>
                                    <td style="text-align:right; color:#b91c1c;">${isOut ? `-${q}` : '-'}</td>
                                    <td style="text-align:right;">${isMan ? `<button type="button" class="if-btn-del" style="padding:2px 6px;" onclick="IF.fsDelManual('${IF.esc(h.id)}')">Del</button>` : ''}</td>
                                </tr>
                            `;
                        }).join('') : `<tr><td colspan="6" style="text-align:center; padding:14px;">Koi movement nahi</td></tr>`}
                    </tbody>
                </table>
            </div>

            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Confirm?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell(headL, left, '[Esc] Finished Stock List');
        IF.renderSide(s.selSaree, `Net: ${row ? row.bachi : 0} Pc`, [
            { label: 'Total Tayyar (+)', meta: `${row ? row.aai : 0} Pc` },
            { label: 'Total Challan (-)', meta: `${row ? row.gai : 0} Pc` },
            { label: 'Net Balance', meta: `${row ? row.bachi : 0} Pc`, active: true }
        ], false);
        IF.bindFormControls({ focusOrder: [] });
    }

    /* ========================================================================
       3. OPENING / MANUAL FINISHED STOCK ADJUSTMENT
    ======================================================================== */
    function renderAdjust() {
        s.view = 'adjust';
        IF.screen = 'dk-finished-adjust';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => renderList();

        const designs = DK().getSellableDesignOptions();
        const karigers = DK().getSync(DK().KEYS.KARIGERS);

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:14px;">
                <strong style="color:var(--if-primary);">Opening / Manual Finished Stock Adjustment</strong>
                <div style="font-size:12px; color:var(--if-muted);">Purana opening stock jodne ya adjust karne ke liye</div>
            </div>

            <div class="if-row"><label>Tarikh :</label><input id="fs-a-date" type="date" value="${IF.today()}"></div>
            <div class="if-row"><label>Type :</label><input id="fs-a-type" value="${s.adjType === 'in' ? 'Add (+) Opening / Ready' : 'Minus (-) Adjustment'}" readonly style="cursor:pointer;"></div>
            <div class="if-row"><label>Design / Saree * :</label><input id="fs-a-saree" value="${IF.esc(s.selSaree)}" placeholder="Design naam likhein ya ↑↓ chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Kariger :</label><input id="fs-a-kar" placeholder="Optional (default: OPENING)..." autocomplete="off"></div>
            <div class="if-row"><label>Quantity (Pcs) * :</label><input id="fs-a-qty" type="number" min="1" placeholder="0"></div>
            <div class="if-row"><label>Note :</label><input id="fs-a-note" value="Opening Finished Stock" placeholder="Reason..."></div>

            <div style="text-align:right; margin-top:14px;">
                <button type="button" class="if-btn-gold" onclick="IF.fsAskSaveAdj()">💾 Save Stock [Ctrl+Enter]</button>
            </div>

            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Save Finished Stock Adjustment?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.fsAskSaveAdj = () => {
            if (s.isSaving) return;
            const saree = DK().norm(document.getElementById('fs-a-saree')?.value);
            const qty = Math.round(IF.num(document.getElementById('fs-a-qty')?.value));
            if (!saree) { IF.toast('⚠️ Design / Saree naam bharein!'); return IF.focusField('fs-a-saree'); }
            if (qty <= 0) { IF.toast('⚠️ Quantity > 0 daalein!'); return IF.focusField('fs-a-qty'); }

            IF.askAccept(async () => {
                if (s.isSaving) return;
                s.isSaving = true;
                try {
                    const kar = DK().norm(document.getElementById('fs-a-kar')?.value, 'OPENING');
                    const date = document.getElementById('fs-a-date')?.value || IF.today();
                    const note = (document.getElementById('fs-a-note')?.value || '').trim() || 'Opening Stock';
                    const isOut = s.adjType === 'out';
                    const id = IF.genId('fs_man');

                    const hist = DK().getSync(DK().KEYS.HIST).slice();
                    hist.push({
                        id,
                        refId: id,
                        date,
                        sareeName: saree,
                        karigerName: kar,
                        kariger: kar,
                        partyName: note,
                        karkhanaId: 'k_main',
                        type: 'finished',
                        typeLabel: `${isOut ? '➖ Manual Minus' : '✨ Opening / Ready'}: ${note}`,
                        aai: isOut ? 0 : qty,
                        gai: isOut ? qty : 0,
                        isOut,
                        stageBucket: 'finished',
                        note,
                        timestamp: Date.now()
                    });
                    await DK().setAsync(DK().KEYS.HIST, hist);
                    if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
                    IF.toast(`✅ ${saree} (${isOut ? '-' : '+'}${qty} Pc) Save Ho Gaya!`);
                    renderList();
                } finally {
                    s.isSaving = false;
                }
            }, () => IF.focusField('fs-a-saree'), `${s.adjType === 'out' ? 'Minus' : 'Add'} ${saree} (${qty} Pc)?`);
        };

        IF.renderShell('<h2>Opening / Adjust Finished Stock</h2>', left, '[Enter] Agla Box · [↑↓] Side List · [Ctrl+Enter] Save · [Esc] Back');

        IF.bindFormControls({
            focusOrder: ['fs-a-date', 'fs-a-type', 'fs-a-saree', 'fs-a-kar', 'fs-a-qty', 'fs-a-note'],
            sideBindings: {
                'fs-a-type': {
                    title: 'Adjustment Type',
                    getItems: () => [
                        { val: 'in', label: 'Add (+) Opening / Ready', meta: 'Plus', active: s.adjType === 'in' },
                        { val: 'out', label: 'Minus (-) Adjustment', meta: 'Minus', active: s.adjType === 'out' }
                    ],
                    onPick: (it) => {
                        s.adjType = it.val;
                        const el = document.getElementById('fs-a-type');
                        if (el) el.value = it.label;
                        IF.focusField('fs-a-saree');
                    }
                },
                'fs-a-saree': {
                    title: `Designs / Sarees (${designs.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const ql = (q || '').trim().toLowerCase();
                        return designs
                            .filter((d) => !ql || `${d.design} ${d.sareeName} ${d.kariger}`.toLowerCase().includes(ql))
                            .slice(0, 60)
                            .map((d) => ({ label: d.sareeName || d.design, meta: `${d.finishedQty} Pc Fin` }));
                    },
                    onPick: (it) => {
                        const el = document.getElementById('fs-a-saree');
                        if (el) el.value = it.label;
                        IF.focusField('fs-a-kar');
                    }
                },
                'fs-a-kar': {
                    title: `Karigers (${karigers.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const ql = (q || '').trim().toLowerCase();
                        return karigers
                            .filter((k) => !ql || `${k.name} ${k.mob || ''}`.toLowerCase().includes(ql))
                            .slice(0, 60)
                            .map((k) => ({ label: DK().norm(k.name), meta: k.mob || 'Kariger' }));
                    },
                    onPick: (it) => {
                        const el = document.getElementById('fs-a-kar');
                        if (el) el.value = it.label;
                        IF.focusField('fs-a-qty');
                    }
                }
            },
            onFinishForm: () => IF.fsAskSaveAdj()
        });

        IF.focusField(s.selSaree ? 'fs-a-qty' : 'fs-a-saree');
    }
})();