(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const CFG_KEY = 'if_bc_print_cfg_v4';
    const BRIDGE_URL = 'http://127.0.0.1:9123';

    const s = {
        view: 'choice', // 'choice' | 'form' | 'register'
        choiceIdx: 0,
        editId: '',
        fromRegister: false,
        linkedSareeName: '',
        regSearch: '',
        regPage: 1,
        regNav: 0,
        isSaving: false,
        isDeleting: false,
        lastSaveTime: 0,
        bridgeOk: false,
        bridgePrinter: 'TSC TE244 (Copy 1)',
        bridgePrinters: []
    };

    function loadPrintCfg() {
        try {
            const raw = localStorage.getItem(CFG_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return {
                mode: parsed.mode || 'tsc_direct',
                gap: parsed.gap !== undefined && Number.isFinite(Number(parsed.gap)) ? Number(parsed.gap) : 3.0,
                top: parsed.top !== undefined && Number.isFinite(Number(parsed.top)) ? Number(parsed.top) : 0.0,
                shiftX: parsed.shiftX !== undefined && Number.isFinite(Number(parsed.shiftX)) ? Number(parsed.shiftX) : 0.0,
                textOnly: !!parsed.textOnly,
                printer: parsed.printer || 'TSC TE244 (Copy 1)'
            };
        } catch {
            return { mode: 'tsc_direct', gap: 3.0, top: 0.0, shiftX: 0.0, textOnly: false, printer: 'TSC TE244 (Copy 1)' };
        }
    }

    let _cfgTimer = null;
    IF.bcSavePrintCfg = (immediate = false) => {
        const write = () => {
            try {
                const gapRaw = parseFloat(document.getElementById('bc-gap')?.value ?? '3.0');
                const topRaw = parseFloat(document.getElementById('bc-top')?.value ?? '0.0');
                const xRaw = parseFloat(document.getElementById('bc-shiftx')?.value ?? '0.0');
                const cfg = {
                    mode: document.getElementById('bc-psize')?.value || 'tsc_direct',
                    gap: Number.isFinite(gapRaw) ? gapRaw : 3.0,
                    top: Number.isFinite(topRaw) ? topRaw : 0.0,
                    shiftX: Number.isFinite(xRaw) ? xRaw : 0.0,
                    textOnly: !!document.getElementById('bc-textonly')?.checked,
                    printer: (document.getElementById('bc-printer')?.value || s.bridgePrinter || 'TSC TE244 (Copy 1)').trim()
                };
                localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
            } catch (_) {}
        };
        if (_cfgTimer) clearTimeout(_cfgTimer);
        if (immediate === true) return write();
        _cfgTimer = setTimeout(write, 250);
    };

    async function checkBridgeStatus() {
        const badge = document.getElementById('bc-bridge-status');
        try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 1400);
            const res = await fetch(`${BRIDGE_URL}/status`, { signal: ctrl.signal });
            clearTimeout(t);
            const data = await res.json();
            if (data && data.ok) {
                s.bridgeOk = true;
                s.bridgePrinter = data.printer || s.bridgePrinter;
                s.bridgePrinters = Array.isArray(data.printers) ? data.printers : [];
                if (badge) {
                    badge.style.color = '#15803d';
                    badge.textContent = `🟢 Direct TSC Ready (${s.bridgePrinter})`;
                }
                const pInp = document.getElementById('bc-printer');
                if (pInp && !pInp.value.trim()) pInp.value = s.bridgePrinter;
                return true;
            }
        } catch (_) {}
        s.bridgeOk = false;
        if (badge) {
            badge.style.color = '#b91c1c';
            badge.textContent = '🔴 Print Helper Band Hai (Start-TSC-Print.bat chalu karein)';
        }
        return false;
    }

    IF.bcCheckBridge = () => checkBridgeStatus();

    IF.openBarcode = async () => {
        try {
            await DK().preloadDukan();
        } catch (err) {
            console.error('[barcode:open]', err);
            IF.toast(`⚠️ Data load error: ${err?.message || 'Error'}`);
        }
        IF.screen = 'dk-barcode';
        IF.onCustomFieldEnter = null;
        s.view = 'choice';
        s.choiceIdx = 0;
        s.editId = '';
        s.fromRegister = false;
        s.linkedSareeName = '';
        s.regSearch = '';
        s.regPage = 1;
        s.regNav = 0;
        bindEsc();
        render();
    };

    function bindEsc() {
        IF.onEsc = () => {
            if (s.view === 'form') {
                s.view = s.fromRegister ? 'register' : 'choice';
                s.editId = '';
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

    IF.bcOpenChoice = (idx) => {
        s.choiceIdx = idx;
        if (idx === 0) {
            s.view = 'form';
            s.editId = '';
            s.fromRegister = false;
            s.linkedSareeName = '';
            render('bc-kar');
        } else {
            s.view = 'register';
            s.regPage = 1;
            s.regNav = 0;
            render();
        }
    };

    IF.bcBackToChoice = () => {
        s.view = 'choice';
        s.editId = '';
        s.fromRegister = false;
        render();
    };

    window.dkBcRegPage = (p) => {
        s.regPage = p;
        s.regNav = 0;
        render();
    };

    /* ========================================================================
       1. CHOICE MENU
    ======================================================================== */
    function renderChoiceScreen() {
        const designs = DK().getSync(DK().KEYS.DESIGNS);
        const finRows = DK().getFinishedDesignSummaries();

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">🏷️ Naming &amp; Barcoding Menu</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    Bina stock ki rok-tok ke naya Design/Barcode banayein ya Register dekhein
                </div>
            </div>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 0 ? 'active' : ''}" onclick="IF.bcOpenChoice(0)">
                <span>🏷️ <span class="if-gw-key">D</span>esign &amp; Barcode (New / Direct TSC)</span>
                <span class="if-cnt-pill">${finRows.length} Fin</span>
            </button>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 1 ? 'active' : ''}" onclick="IF.bcOpenChoice(1)">
                <span>📋 Barcode <span class="if-gw-key">R</span>egister (All Saved List)</span>
                <span class="if-cnt-pill">${designs.length}</span>
            </button>
        `;

        IF.renderShell('<h2>Naming &amp; Barcoding (Direct TSPL)</h2>', left, '[↑ ↓] Option Chunein · [Enter] Kholein · [D / R] Shortcut · [Esc] Gateway');
        IF.renderSide('Barcoding Summary', `${designs.length} Saved`, [
            { label: 'Design & Barcode', meta: 'Direct TSC Print', active: s.choiceIdx === 0 },
            { label: 'Barcode Register', meta: `${designs.length} Saved`, active: s.choiceIdx === 1 },
            { label: 'Finished Stock Designs', meta: `${finRows.length} Active` }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.choiceIdx,
                setIdx: (i) => { s.choiceIdx = i; },
                onEnter: (i) => IF.bcOpenChoice(i),
                onKey: (k) => {
                    if (k === 'd') { IF.bcOpenChoice(0); return true; }
                    if (k === 'r') { IF.bcOpenChoice(1); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.choiceIdx]?.focus(), 20);
    }

    /* ========================================================================
       2. BARCODE REGISTER
    ======================================================================== */
    function renderRegisterScreen() {
        const designs = DK().getSync(DK().KEYS.DESIGNS);

        const getFiltered = () => {
            const q = s.regSearch.trim().toLowerCase();
            if (!q) return designs;
            return designs.filter((d) => {
                const bachi = DK().getDesignFinishedStock(d);
                const blob = `${d.design || ''} ${d.kariger || ''} ${d.sareeName || ''} ${d.specs || ''} ${d.code || ''} ${bachi}`.toLowerCase();
                return blob.includes(q);
            });
        };

        const showRegSide = (d) => {
            if (!d) return IF.renderSide('Barcode Register', '0', [], false);
            const bachi = DK().getDesignFinishedStock(d);
            IF.renderSide(d.design, d.code || '-', [
                { label: `Code: ${d.code || '-'}`, meta: 'Barcode', active: true },
                { label: `Specs: ${d.specs || '-'}`, meta: 'Top Line' },
                { label: `Kariger: ${d.kariger || '-'}`, meta: d.sareeName || '-' },
                { label: `Live Finished Stock`, meta: `${bachi} Pc` }
            ], false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, s.regPage, 25);
            if (pg.pages && s.regPage > pg.pages) {
                s.regPage = pg.pages;
                pg = IF.paginate(flt, s.regPage, 25);
            }
            if (s.regNav >= pg.rows.length) s.regNav = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('bc-reg-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((d, i) => {
                    const bachi = DK().getDesignFinishedStock(d);
                    const safeId = IF.esc(String(d.id || ''));
                    const qtyCol = bachi < 0 ? '#b91c1c' : (bachi > 0 ? '#15803d' : '#6b7280');
                    return `
                        <tr class="if-nav-row ${i === s.regNav ? 'active' : ''}" onclick="IF.bcEditFromReg('${safeId}')">
                            <td><strong>${IF.esc(d.design)}</strong><br><small>${IF.esc(d.specs || '-')}</small></td>
                            <td><b>${IF.esc(d.code || '-')}</b></td>
                            <td>${IF.esc(d.kariger || '-')}<br><small>${IF.esc(d.sareeName || '-')}</small></td>
                            <td style="text-align:right;"><strong style="color:${qtyCol};">${bachi} Pc</strong></td>
                            <td style="white-space:nowrap; text-align:right;">
                                <button type="button" class="if-btn" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.bcEditFromReg('${safeId}')">✏️ Edit</button>
                                <button type="button" class="if-btn" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.bcQuickPrint('${safeId}')">🖨️ TSC</button>
                                <button type="button" class="if-btn-del" style="padding:3px 7px; font-size:11px;" onclick="event.stopPropagation(); IF.bcDeleteById('${safeId}')">🗑️ Del</button>
                            </td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="5" style="text-align:center; padding:18px; color:var(--if-muted);">Koi barcode / design nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('bc-reg-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkBcRegPage');
            showRegSide(pg.rows[s.regNav]);
        };

        const headL = `
            <h2>Barcode Register (${designs.length})</h2>
            <button type="button" class="if-tab" onclick="IF.bcOpenChoice(0)">+ Design &amp; Barcode</button>
            <button type="button" class="if-btn" onclick="IF.bcBackToChoice()">← Menu</button>
        `;

        const left = `
            <div class="if-row">
                <label>🔍 Universal Search :</label>
                <input id="bc-reg-q" value="${IF.esc(s.regSearch)}" placeholder="Design, Barcode Code, Kariger, Saree ya Specs..." autocomplete="off">
            </div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead>
                        <tr>
                            <th>Design / Specs</th>
                            <th>Barcode Code</th>
                            <th>Kariger / Saree</th>
                            <th style="text-align:right;">Stock</th>
                            <th style="text-align:right;">Action</th>
                        </tr>
                    </thead>
                    <tbody id="bc-reg-tb"></tbody>
                </table>
            </div>
            <div id="bc-reg-pg"></div>
            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Delete Design &amp; Barcode?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Enter] Edit Kholein · [/] Search · [Esc] Menu');
        drawRows();

        const qEl = document.getElementById('bc-reg-q');
        if (qEl) {
            qEl.addEventListener('input', () => {
                s.regSearch = qEl.value;
                s.regPage = 1;
                s.regNav = 0;
                drawRows();
            });
            qEl.focus();
        }

        IF.bindFormControls({
            listNav: {
                selector: '#bc-reg-tb .if-nav-row',
                searchId: 'bc-reg-q',
                getIdx: () => s.regNav,
                setIdx: (i) => { s.regNav = i; },
                onHighlight: (i) => showRegSide(IF.paginate(getFiltered(), s.regPage, 25).rows[i]),
                onEnter: (i) => {
                    const row = IF.paginate(getFiltered(), s.regPage, 25).rows[i];
                    if (row) IF.bcEditFromReg(row.id);
                }
            }
        });
    }

    /* ========================================================================
       3. DESIGN & BARCODE ENTRY FORM
    ======================================================================== */
    function renderFormScreen(focusId = 'bc-kar') {
        const designs = DK().getSync(DK().KEYS.DESIGNS);
        const finRows = DK().getFinishedStockRows();
        const karigers = DK().getSync(DK().KEYS.KARIGERS);
        const cur = s.editId ? designs.find((x) => x.id === s.editId) : null;
        const cfg = loadPrintCfg();

        const curKar = cur?.kariger || '';
        const curSaree = cur?.sareeName || s.linkedSareeName || '';
        const liveFin = cur ? DK().getDesignFinishedStock(cur) : 0;

        const headL = `
            <h2>Design &amp; Barcode (${cur ? `Edit: ${IF.esc(cur.design)}` : 'New Naming'})</h2>
            <button type="button" class="if-tab" onclick="IF.bcOpenChoice(1)">📋 Barcode Register (${designs.length})</button>
            <button type="button" class="if-btn" onclick="IF.bcBackToChoice()">← Menu</button>
        `;

        const left = `
            <div class="if-row"><label>Kariger (Optional) :</label><input id="bc-kar" value="${IF.esc(curKar)}" placeholder="Optional — Enter se skip ya ↑↓ chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Saree Name :</label><input id="bc-saree" value="${IF.esc(curSaree)}" placeholder="Optional — Saree naam (default = Design)" autocomplete="off"></div>
            <div class="if-row"><label>Design Name * :</label><input id="bc-des" value="${IF.esc(cur?.design || '')}" placeholder="Jaise: RASHMIKA" oninput="IF.bcUpdSticker()" autocomplete="off"></div>
            <div class="if-row"><label>Top Specs Line :</label><input id="bc-spec" value="${IF.esc(cur?.specs || '3.60 CM EMB. JHALAR')}" oninput="IF.bcUpdSticker()" autocomplete="off"></div>
            <div class="if-row"><label>Barcode Code :</label><input id="bc-code" value="${IF.esc(cur?.code || '')}" placeholder="Jaise: RASHMIKA-KT" oninput="IF.bcUpdSticker()" autocomplete="off"></div>
            <div class="if-row"><label>Finished Stock (Info) :</label><input id="bc-fin" value="${liveFin} Pcs (Stock mandatory nahi hai)" readonly style="background:var(--if-cream); color:${liveFin < 0 ? '#b91c1c' : '#15803d'};"></div>
            <div class="if-row">
                <label>Sticker Qty &amp; Mode :</label>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <input type="number" id="bc-pqty" value="${liveFin > 0 ? liveFin : 10}" min="1" style="width:75px;" title="Total Stickers">
                    <select id="bc-psize" onchange="IF.bcSavePrintCfg()" style="flex:1; min-width:200px;">
                        <option value="tsc_direct" ${cfg.mode === 'tsc_direct' ? 'selected' : ''}>Direct TSC 2-Up (Exact Any Qty · Auto-Fit)</option>
                        <option value="a4" ${cfg.mode === 'a4' ? 'selected' : ''}>A4 Sticker Sheet (Normal Printer)</option>
                    </select>
                </div>
            </div>
            <div class="if-row">
                <label>Calibration (mm) :</label>
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px;">
                        Top: <input type="number" id="bc-top" value="${cfg.top}" step="0.5" min="-5" max="10" style="width:54px;" oninput="IF.bcSavePrintCfg()">
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px;">
                        L/R: <input type="number" id="bc-shiftx" value="${cfg.shiftX}" step="0.5" min="-8" max="8" style="width:54px;" oninput="IF.bcSavePrintCfg()" title="Left(-) / Right(+)">
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px;">
                        Gap: <input type="number" id="bc-gap" value="${cfg.gap}" step="0.5" min="0" max="10" style="width:54px;" oninput="IF.bcSavePrintCfg()">
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; cursor:pointer;">
                        <input type="checkbox" id="bc-textonly" ${cfg.textOnly ? 'checked' : ''} onchange="IF.bcSavePrintCfg(); IF.bcUpdSticker();" style="width:auto;">
                        Bina Barcode (2-Line)
                    </label>
                </div>
            </div>
            <div class="if-row">
                <label>TSC Printer :</label>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <input id="bc-printer" value="${IF.esc(cfg.printer)}" oninput="IF.bcSavePrintCfg()" style="flex:1; min-width:170px;" placeholder="TSC TE244 (Copy 1)">
                    <button type="button" class="if-btn" onclick="IF.bcCheckBridge()" style="padding:6px 10px;">↻ Check</button>
                </div>
            </div>
            <div style="font-size:11.5px; font-weight:700; margin:0 0 8px 165px;" id="bc-bridge-status">Checking Direct TSC Print Helper...</div>

            <div style="display:flex; gap:16px; align-items:center; flex-wrap:wrap; background:var(--if-cream); border:1px solid var(--if-gold); padding:14px; border-radius:10px; margin:12px 0;">
                <div id="if-bc-prev" style="width:225px; border:1px solid var(--if-gold); border-radius:6px; padding:7px 10px; background:#fff; text-align:center;"></div>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    <button type="button" class="if-btn-gold" onclick="IF.bcAskSave()">💾 ${cur ? 'Update' : 'Save'} Naming [Ctrl+Enter]</button>
                    <button type="button" class="if-btn" onclick="IF.bcPrintStickers()">🖨️ Print TSC Stickers</button>
                    ${cur ? `<button type="button" class="if-btn-del" onclick="IF.bcDeleteById('${IF.esc(cur.id)}')">🗑️ Delete Design</button>` : ''}
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">${cur ? 'Update' : 'Save'} Design &amp; Barcode?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [Shift+Enter] Pichhla · [Ctrl+Enter] Save · [Esc] Back');
        IF.bcUpdSticker();
        checkBridgeStatus();

        IF.onCustomFieldEnter = (id) => {
            if (id === 'bc-des') {
                const desEl = document.getElementById('bc-des');
                const codeEl = document.getElementById('bc-code');
                const val = (desEl?.value || '').trim().toUpperCase();
                if (val && codeEl && !codeEl.value.trim()) codeEl.value = `${val}-KT`;
                IF.bcUpdSticker();
            }
            return false;
        };

        IF.bindFormControls({
            focusOrder: ['bc-kar', 'bc-saree', 'bc-des', 'bc-spec', 'bc-code', 'bc-pqty'],
            sideBindings: {
                'bc-kar': {
                    title: `Karigers (${karigers.length}) & Finished`,
                    noAutoHighlight: true,
                    getItems: (q) => {
                        const ql = (q || '').toLowerCase();
                        const items = [];
                        finRows
                            .filter((r) => !ql || `${r.karigerName} ${r.sareeName}`.toLowerCase().includes(ql))
                            .forEach((r) => {
                                const ex = designs.find((d) =>
                                    DK().norm(d.kariger) === r.karigerName &&
                                    (!d.sareeName || DK().norm(d.sareeName) === r.sareeName)
                                );
                                items.push({
                                    label: `${r.karigerName} · ${r.sareeName}`,
                                    meta: `${r.bachi} Pc Fin${ex ? ` → ${ex.design}` : ''}`,
                                    karigerName: r.karigerName,
                                    sareeName: r.sareeName,
                                    bachi: r.bachi,
                                    existingId: ex?.id || ''
                                });
                            });
                        karigers
                            .filter((k) => k && k.name && (!ql || `${k.name} ${k.mob || ''}`.toLowerCase().includes(ql)))
                            .slice(0, 40)
                            .forEach((k) => {
                                const nm = DK().norm(k.name);
                                const ex = designs.find((d) => DK().norm(d.kariger) === nm);
                                items.push({
                                    label: nm,
                                    meta: ex ? `Design: ${ex.design}` : (k.mob || 'Kariger'),
                                    karigerName: nm,
                                    sareeName: '',
                                    bachi: 0,
                                    existingId: ex?.id || ''
                                });
                            });
                        return items.slice(0, 60);
                    },
                    onPick: (it) => {
                        s.linkedSareeName = it.sareeName || '';
                        if (it.existingId) {
                            s.editId = it.existingId;
                            IF.toast(`🔗 [${it.karigerName}] ka purana design load hua`);
                            renderFormScreen('bc-spec');
                        } else {
                            s.editId = '';
                            document.getElementById('bc-kar').value = it.karigerName || '';
                            if (it.sareeName) document.getElementById('bc-saree').value = it.sareeName;
                            const finEl = document.getElementById('bc-fin');
                            if (finEl) finEl.value = `${it.bachi || 0} Pcs (Stock mandatory nahi hai)`;
                            IF.focusField('bc-saree');
                        }
                    }
                },
                'bc-des': {
                    title: `Saved Designs (${designs.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => designs
                        .filter((d) => !q || `${d.design || ''} ${d.kariger || ''}`.toLowerCase().includes(q.toLowerCase()))
                        .slice(0, 60)
                        .map((d) => ({ id: d.id, label: d.design, meta: `${d.kariger || '-'} · ${DK().getDesignFinishedStock(d)} Pc` })),
                    onPick: (it) => {
                        const typed = (document.getElementById('bc-des')?.value || '').trim().toUpperCase();
                        if (typed && typed !== it.label) {
                            const cd = document.getElementById('bc-code');
                            if (cd && !cd.value.trim()) cd.value = `${typed}-KT`;
                            IF.bcUpdSticker();
                            IF.focusField('bc-spec');
                        } else {
                            IF.bcLoadDesign(it.id);
                        }
                    }
                }
            },
            defaultSide: () => IF.renderSide('Saved Designs', `${designs.length} Total`, designs.slice(0, 40).map((d) => ({
                label: d.design,
                meta: `${d.code || '-'} · ${DK().getDesignFinishedStock(d)} Pc`
            })), false),
            onFinishForm: () => IF.bcAskSave()
        });

        IF.focusField(focusId);
    }

    function render(focusId = 'bc-kar') {
        if (s.view === 'choice') return renderChoiceScreen();
        if (s.view === 'register') return renderRegisterScreen();
        return renderFormScreen(focusId);
    }

    IF.bcEditFromReg = (id) => {
        const rec = DK().getSync(DK().KEYS.DESIGNS).find((x) => x.id === id);
        if (!rec) return IF.toast('⚠️ Design nahi mila!');
        s.editId = id;
        s.linkedSareeName = rec.sareeName || '';
        s.fromRegister = true;
        s.view = 'form';
        render('bc-spec');
    };

    IF.bcLoadDesign = (id) => {
        const rec = DK().getSync(DK().KEYS.DESIGNS).find((x) => x.id === id);
        if (!rec) return IF.toast('⚠️ Design nahi mila!');
        s.editId = id;
        s.linkedSareeName = rec.sareeName || '';
        s.fromRegister = false;
        s.view = 'form';
        render('bc-spec');
    };

    IF.bcUpdSticker = () => {
        const sp = (document.getElementById('bc-spec')?.value || '3.60 CM EMB. JHALAR').toUpperCase();
        const nm = (document.getElementById('bc-des')?.value || 'RASHMIKA').toUpperCase();
        const cd = (document.getElementById('bc-code')?.value || (nm ? `${nm}-KT` : 'RASHMIKA-KT')).toUpperCase();
        const textOnly = !!document.getElementById('bc-textonly')?.checked;
        const box = document.getElementById('if-bc-prev');
        if (!box) return;
        if (textOnly) {
            box.innerHTML = `
                <div style="font-size:11px; font-weight:800; color:#000; line-height:1.2; margin-bottom:6px;">${IF.esc(sp)}</div>
                <div style="font-size:15px; font-weight:900; color:#000; line-height:1.2; letter-spacing:0.6px;">${IF.esc(cd || nm)}</div>
            `;
        } else {
            box.innerHTML = `
                <div style="font-size:10px; font-weight:800; color:#000; line-height:1.15;">${IF.esc(sp)}</div>
                <div style="font-size:15px; font-weight:800; color:#000; line-height:1.15; margin:1px 0;">${IF.esc(nm)}</div>
                <div style="padding:0 10px;">${DK().barcodeSVG(cd, 26)}</div>
                <div style="font-size:11px; font-weight:800; color:#000; line-height:1.15;">${IF.esc(cd)}</div>
            `;
        }
    };

    IF.bcAskSave = () => {
        const des = (document.getElementById('bc-des')?.value || '').trim();
        if (!des) { IF.toast('⚠️ Design Name bharein!'); return IF.focusField('bc-des'); }
        if (s.isSaving) return IF.toast('⏳ Save chal raha hai...');
        IF.askAccept(
            () => IF.bcSaveDesign(),
            () => IF.focusField('bc-spec'),
            `${s.editId ? 'Update' : 'Save'} Design & Barcode [${des.toUpperCase()}]?`
        );
    };

    IF.bcSaveDesign = async () => {
        if (s.isSaving) return;
        const now = Date.now();
        if (now - s.lastSaveTime < 1000) return IF.toast('⏳ 1 second baad try karein');

        const kariger = DK().norm(document.getElementById('bc-kar')?.value || '');
        const sareeName = DK().norm(document.getElementById('bc-saree')?.value || '');
        const design = DK().norm(document.getElementById('bc-des')?.value || '');
        if (!design) { IF.toast('⚠️ Design Name bharein!'); return IF.focusField('bc-des'); }
        const specs = DK().norm(document.getElementById('bc-spec')?.value || '');
        const code = DK().norm(document.getElementById('bc-code')?.value || `${design}-KT`);

        s.isSaving = true;
        s.lastSaveTime = now;
        try {
            const list = DK().getSync(DK().KEYS.DESIGNS).map((x) => ({ ...x }));
            const prevRec = s.editId ? list.find((x) => x.id === s.editId) : null;
            const isActualEdit = Boolean(prevRec);

            const dup = list.find((x) => DK().norm(x.design) === design && x.id !== s.editId);
            if (dup) {
                IF.toast(`⚠️ Design [${design}] pehle se saved hai!`);
                return IF.focusField('bc-des');
            }

            if (isActualEdit) {
                prevRec.kariger = kariger;
                prevRec.sareeName = sareeName || design;
                prevRec.design = design;
                prevRec.specs = specs;
                prevRec.code = code;
            } else {
                list.push({
                    id: IF.genId('des'),
                    kariger,
                    sareeName: sareeName || design,
                    design,
                    specs,
                    code
                });
            }

            await DK().setAsync(DK().KEYS.DESIGNS, list);
            IF.toast(isActualEdit ? `✅ [${design}] Update Ho Gaya!` : `✅ [${design}] Save Ho Gaya!`);

            s.editId = '';
            s.linkedSareeName = '';
            s.fromRegister = false;
            s.view = 'register';
            render();
        } catch (err) {
            console.error('[barcode:save]', err);
            IF.toast(`❌ Save fail: ${err?.message || 'Error'}`);
        } finally {
            s.isSaving = false;
        }
    };

    IF.bcDeleteById = (id) => {
        if (!id || s.isDeleting) return;
        const list = DK().getSync(DK().KEYS.DESIGNS);
        const target = list.find((x) => x.id === id);
        if (!target) return IF.toast('⚠️ Record nahi mila!');

        IF.askAccept(async () => {
            if (s.isDeleting) return;
            s.isDeleting = true;
            try {
                const next = DK().getSync(DK().KEYS.DESIGNS).filter((x) => x.id !== id);
                await DK().setAsync(DK().KEYS.DESIGNS, next);
                if (s.editId === id) s.editId = '';
                s.fromRegister = false;
                s.view = 'register';
                IF.toast(`🗑️ [${target.design}] Delete Ho Gaya!`);
                render();
            } catch (err) {
                console.error('[barcode:delete]', err);
                IF.toast(`❌ Delete fail: ${err?.message || 'Error'}`);
            } finally {
                s.isDeleting = false;
            }
        }, null, `🗑️ [${target.design}] Design & Barcode delete karein?`);
    };

    /* ========================================================================
       4. AUTO-FIT DIRECT TSPL GENERATOR (203 DPI · NEVER CLIPS LONG NAMES)
    ======================================================================== */
    const tsplClean = (v) => String(v || '').replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim();
    const code39Clean = (v) => String(v || 'SAREE').toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '').trim() || 'SAREE';

    function buildSingleStickerTSPL(centerX, minX, maxX, topDots, sp, nm, cd, textOnly) {
        const lines = [];
        const safeSp = tsplClean(sp);
        const safeNm = tsplClean(nm);
        const safeCd = code39Clean(cd || nm);
        const safeWidth = maxX - minX; // ~328-336 dots (~41mm inside 48mm sticker)

        // Real-world TSC 203 DPI font char widths (including inter-char spacing)
        const fontSpecs = {
            '4':   { font: '4', xm: 1, ym: 1, w: 22, h: 32 },
            '3':   { font: '3', xm: 1, ym: 1, w: 17, h: 24 },
            '2':   { font: '2', xm: 1, ym: 1, w: 14, h: 20 },
            '1x2': { font: '1', xm: 1, ym: 2, w: 10, h: 24 }, // Narrow & tall for long specs/names!
            '1':   { font: '1', xm: 1, ym: 1, w: 10, h: 12 }
        };

        const clampX = (x, elemW) => Math.min(maxX - elemW, Math.max(minX, x));

        const drawAutoText = (txt, y, order) => {
            if (!txt) return 0;
            let chosen = fontSpecs[order[order.length - 1]];
            for (const key of order) {
                const spc = fontSpecs[key];
                if (txt.length * spc.w <= safeWidth) {
                    chosen = spc;
                    break;
                }
            }
            const maxChars = Math.max(1, Math.floor(safeWidth / chosen.w));
            const clipped = txt.slice(0, maxChars);
            const estW = clipped.length * chosen.w;
            const x = clampX(Math.round(centerX - estW / 2), estW);
            lines.push(`TEXT ${x},${y},"${chosen.font}",0,${chosen.xm},${chosen.ym},"${clipped}"`);
            return chosen.h;
        };

        if (textOnly) {
            drawAutoText(safeSp, 42 + topDots, ['2', '1x2', '1']);
            drawAutoText(tsplClean(safeCd || safeNm), 94 + topDots, ['4', '3', '2', '1x2', '1']);
            return lines;
        }

        // Line 1: Top Specs (<=23 chars uses Font 2; 24..33 chars auto-switches to tall narrow Font 1x2)
        const spH = drawAutoText(safeSp, 12 + topDots, ['2', '1x2', '1']);

        // Line 2: Design Name (<=15 chars Font 4, <=19 chars Font 3, etc.)
        const nmTop = (spH >= 24 ? 40 : 38) + topDots;
        const nmH = drawAutoText(safeNm, nmTop, ['4', '3', '2', '1x2', '1']);
        const bcTop = nmTop + nmH + 6;

        // Line 3: Code-39 Barcode (max 304 dots = 38mm for safe left/right white quiet zone)
        const maxBcW = Math.min(304, safeWidth - 16);
        const totalChars = safeCd.length + 2; // + '*' start & stop
        const ratios = [[2, 4], [1, 3], [1, 2]];
        let narrow = 1, wide = 2;
        let bcWidth = totalChars * (7 * narrow + 3 * wide);
        for (const [n, w] of ratios) {
            const candidateW = totalChars * (7 * n + 3 * w);
            if (candidateW <= maxBcW) {
                narrow = n; wide = w; bcWidth = candidateW;
                break;
            }
        }
        const bcH = Math.max(44, Math.min(56, 134 + topDots - bcTop));
        const bcX = clampX(Math.round(centerX - bcWidth / 2), bcWidth);
        lines.push(`BARCODE ${bcX},${bcTop},"39",${bcH},0,0,${narrow},${wide},"${safeCd}"`);

        // Line 4: Code Text below barcode
        drawAutoText(safeCd, bcTop + bcH + 8, ['2', '1x2', '1']);

        return lines;
    }

    function buildFullTSPL(sp, nm, cd, count, textOnly, gapMm, topMm, shiftXMm) {
        const safeGap = Math.max(0, Math.min(10, Number(gapMm) || 3.0));
        const topDots = Math.round((Number(topMm) || 0) * 8);
        const shiftDots = Math.round((Number(shiftXMm) || 0) * 8);

        // Calibrated safe boundaries inside both stickers (from 203 DPI roll test)
        const leftMinX = 24 + shiftDots;
        const leftMaxX = 360 + shiftDots;
        const leftCenterX = Math.round((leftMinX + leftMaxX) / 2); // 192

        const rightMinX = 418 + shiftDots;
        const rightMaxX = 746 + shiftDots;
        const rightCenterX = Math.round((rightMinX + rightMaxX) / 2); // 582

        const fullRows = Math.floor(count / 2);
        const hasOdd = (count % 2) === 1;

        const cmds = [
            'SIZE 101.6 mm,25 mm',
            `GAP ${safeGap} mm,0 mm`,
            'DIRECTION 1,0',
            'REFERENCE 0,0',
            'OFFSET 0 mm',
            'SET PEEL OFF',
            'SET TEAR ON'
        ];

        if (fullRows > 0) {
            cmds.push('CLS');
            cmds.push(...buildSingleStickerTSPL(leftCenterX, leftMinX, leftMaxX, topDots, sp, nm, cd, textOnly));
            cmds.push(...buildSingleStickerTSPL(rightCenterX, rightMinX, rightMaxX, topDots, sp, nm, cd, textOnly));
            cmds.push(`PRINT ${fullRows},1`);
        }

        if (hasOdd) {
            cmds.push('CLS');
            cmds.push(...buildSingleStickerTSPL(leftCenterX, leftMinX, leftMaxX, topDots, sp, nm, cd, textOnly));
            cmds.push('PRINT 1,1');
        }

        return cmds.join('\r\n') + '\r\n';
    }

    async function sendDirectTSPL(sp, nm, cd, count, cfg) {
        const tspl = buildFullTSPL(sp, nm, cd, count, cfg.textOnly, cfg.gap, cfg.top, cfg.shiftX);
        try {
            const res = await fetch(`${BRIDGE_URL}/print`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ printer: cfg.printer, tspl })
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                throw new Error(data?.error || 'Print fail');
            }
            s.bridgeOk = true;
            IF.toast(`✅ ${count} Stickers Direct Print Hue (${data.printer || cfg.printer})!`);
        } catch (err) {
            console.error('[barcode:directTSPL]', err);
            await checkBridgeStatus();
            IF.toast(`❌ Direct Print Fail: Start-TSC-Print.bat chalu karein (${err?.message || 'Not connected'})`);
        }
    }

    function printA4Browser(sp, nm, cd, count, textOnly) {
        try {
            const svg = DK().barcodeSVG(cd, 22);
            const cellHTML = textOnly
                ? `<div class="lbl lbl-2line"><div class="sp sp-2line">${IF.esc(sp)}</div><div class="cd cd-2line">${IF.esc(cd || nm)}</div></div>`
                : `<div class="lbl"><div class="sp">${IF.esc(sp)}</div><div class="nm">${IF.esc(nm)}</div><div class="bc">${svg}</div><div class="cd">${IF.esc(cd)}</div></div>`;
            const bodyHTML = Array(count).fill(cellHTML).join('');

            const w = window.open('', '_blank', 'width=850,height=600');
            if (!w) return IF.toast('⚠️ Popup block hai! Browser me popups allow karein.');
            w.document.open();
            w.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>A4 Sticker Print</title>
<style>
    @page { size: A4; margin: 8mm; }
    * { font-family: Arial, Helvetica, sans-serif; color: #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; background: #fff; display: flex; flex-wrap: wrap; gap: 3mm; align-content: flex-start; }
    .lbl { width: 50mm; height: 25mm; border: 1px dashed #ccc; padding: 1mm 1.5mm; box-sizing: border-box; text-align: center; display: flex; flex-direction: column; justify-content: center; align-items: center; page-break-inside: avoid; break-inside: avoid; overflow: hidden; }
    .sp { font-size: 7.4pt; font-weight: 800; line-height: 1.08; white-space: nowrap; max-width: 46mm; overflow: hidden; text-overflow: ellipsis; }
    .nm { font-size: 10.6pt; font-weight: 900; line-height: 1.08; margin: 0.4mm 0; max-width: 46mm; white-space: nowrap; overflow: hidden; }
    .bc { width: 38mm; height: 6.4mm; display: flex; align-items: center; justify-content: center; }
    .bc svg { width: 100%; height: 100%; shape-rendering: crispEdges; }
    .cd { font-size: 8.2pt; font-weight: 800; line-height: 1.08; margin-top: 0.4mm; }
    .lbl-2line { justify-content: center; gap: 2mm; }
    .sp-2line { font-size: 8.2pt; font-weight: 800; max-width: 46.5mm; }
    .cd-2line { font-size: 10.8pt; font-weight: 900; }
</style></head><body>${bodyHTML}<script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script></body></html>`);
            w.document.close();
        } catch (err) {
            console.error('[barcode:a4print]', err);
            IF.toast(`⚠️ Print error: ${err?.message || 'Error'}`);
        }
    }

    function printStickerJob(sp, nm, cd, count, cfg) {
        if (cfg.mode === 'a4') {
            printA4Browser(sp, nm, cd, count, cfg.textOnly);
        } else {
            sendDirectTSPL(sp, nm, cd, count, cfg);
        }
    }

    IF.bcPrintStickers = () => {
        IF.bcSavePrintCfg(true);
        const count = Math.max(1, parseInt(document.getElementById('bc-pqty')?.value, 10) || 1);
        const cfg = loadPrintCfg();
        const sp = (document.getElementById('bc-spec')?.value || '3.60 CM EMB. JHALAR').toUpperCase();
        const nm = (document.getElementById('bc-des')?.value || 'RASHMIKA').toUpperCase();
        const cd = (document.getElementById('bc-code')?.value || `${nm}-KT`).toUpperCase();
        printStickerJob(sp, nm, cd, count, cfg);
    };

    IF.bcQuickPrint = (id) => {
        const d = DK().getSync(DK().KEYS.DESIGNS).find((x) => x.id === id);
        if (!d) return IF.toast('⚠️ Design nahi mila!');
        const bachi = DK().getDesignFinishedStock(d);
        const defaultQty = bachi > 0 ? bachi : 10;
        const input = window.prompt ? window.prompt(`[${d.design}] ke kitne TSC stickers print karne hain?`, String(defaultQty)) : String(defaultQty);
        if (input === null) return;
        const count = Math.max(1, parseInt(input, 10) || defaultQty);
        const cfg = loadPrintCfg();
        printStickerJob(d.specs || '3.60 CM EMB. JHALAR', d.design, d.code || `${d.design}-KT`, count, cfg);
    };
})();
