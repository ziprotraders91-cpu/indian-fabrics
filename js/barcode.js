(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const CFG_KEY = 'if_bc_print_cfg_v2';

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
        lastSaveTime: 0
    };

    function loadPrintCfg() {
        try {
            const raw = localStorage.getItem(CFG_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return {
                mode: parsed.mode || 'tsc_user_4x6',
                gap: parsed.gap !== undefined && Number.isFinite(Number(parsed.gap)) ? Number(parsed.gap) : 3.0,
                top: parsed.top !== undefined && Number.isFinite(Number(parsed.top)) ? Number(parsed.top) : 0.5,
                textOnly: !!parsed.textOnly
            };
        } catch {
            return { mode: 'tsc_user_4x6', gap: 3.0, top: 0.5, textOnly: false };
        }
    }

    let _cfgTimer = null;
    IF.bcSavePrintCfg = (immediate = false) => {
        const write = () => {
            try {
                const gapRaw = parseFloat(document.getElementById('bc-gap')?.value ?? '3.0');
                const topRaw = parseFloat(document.getElementById('bc-top')?.value ?? '0.5');
                const cfg = {
                    mode: document.getElementById('bc-psize')?.value || 'tsc_user_4x6',
                    gap: Number.isFinite(gapRaw) ? gapRaw : 3.0,
                    top: Number.isFinite(topRaw) ? topRaw : 0.5,
                    textOnly: !!document.getElementById('bc-textonly')?.checked
                };
                localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
            } catch (_) {}
        };
        if (_cfgTimer) clearTimeout(_cfgTimer);
        if (immediate === true) return write();
        _cfgTimer = setTimeout(write, 250);
    };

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
                <span>🏷️ <span class="if-gw-key">D</span>esign &amp; Barcode (New / TSC Print)</span>
                <span class="if-cnt-pill">${finRows.length} Fin</span>
            </button>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 1 ? 'active' : ''}" onclick="IF.bcOpenChoice(1)">
                <span>📋 Barcode <span class="if-gw-key">R</span>egister (All Saved List)</span>
                <span class="if-cnt-pill">${designs.length}</span>
            </button>
        `;

        IF.renderShell('<h2>Naming &amp; Barcoding (TSC 2-Up)</h2>', left, '[↑ ↓] Option Chunein · [Enter] Kholein · [D / R] Shortcut · [Esc] Gateway');
        IF.renderSide('Barcoding Summary', `${designs.length} Saved`, [
            { label: 'Design & Barcode', meta: 'Naya Naming / TSC Print', active: s.choiceIdx === 0 },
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
       3. DESIGN & BARCODE ENTRY FORM (INDEPENDENT OF STOCK)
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
                <label>Sticker Qty &amp; Size :</label>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <input type="number" id="bc-pqty" value="${liveFin > 0 ? liveFin : 10}" min="1" style="width:70px;" title="Total Stickers">
                    <select id="bc-psize" onchange="IF.bcSavePrintCfg()" style="flex:1; min-width:190px;">
                        <option value="tsc_user_4x6" ${cfg.mode === 'tsc_user_4x6' ? 'selected' : ''}>TSC USER (101.6×152.4mm · 5 Rows=10)</option>
                        <option value="tsc2up" ${cfg.mode === 'tsc2up' ? 'selected' : ''}>TSC 2-Up Roll (25mm Row)</option>
                        <option value="tsc1up" ${cfg.mode === 'tsc1up' ? 'selected' : ''}>TSC 1-Up Roll (50×25mm)</option>
                        <option value="a4" ${cfg.mode === 'a4' ? 'selected' : ''}>A4 Sticker Sheet</option>
                    </select>
                </div>
            </div>
            <div class="if-row">
                <label>Calibration (mm) :</label>
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px;">
                        Top: <input type="number" id="bc-top" value="${cfg.top}" step="0.5" min="-5" max="10" style="width:58px;" oninput="IF.bcSavePrintCfg()">
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px;">
                        Gap: <input type="number" id="bc-gap" value="${cfg.gap}" step="0.2" min="0" max="10" style="width:58px;" oninput="IF.bcSavePrintCfg()">
                    </label>
                    <label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; cursor:pointer;">
                        <input type="checkbox" id="bc-textonly" ${cfg.textOnly ? 'checked' : ''} onchange="IF.bcSavePrintCfg(); IF.bcUpdSticker();" style="width:auto;">
                        Bina Barcode (2-Line)
                    </label>
                </div>
            </div>
            <div style="font-size:11px; color:var(--if-muted); margin:-2px 0 8px 165px;">
                Chrome Print popup me sirf <b>Margins: None</b> aur <b>Headers and footers: OFF</b> rakhein (10 stickers = 1 full sheet).
            </div>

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
       4. TSC PRINT ENGINE (MATCHED TO USER 101.6×152.4mm + 3.0mm GAP)
    ======================================================================== */
    function printStickerJob(sp, nm, cd, count, mode, textOnly = false, gapMm = 3.0, topMm = 0.5) {
        try {
            const svg = DK().barcodeSVG(cd, 22);

            const cellHTML = textOnly
                ? `<div class="lbl lbl-2line">
                       <div class="sp sp-2line">${IF.esc(sp)}</div>
                       <div class="cd cd-2line">${IF.esc(cd || nm)}</div>
                   </div>`
                : `<div class="lbl">
                       <div class="sp">${IF.esc(sp)}</div>
                       <div class="nm">${IF.esc(nm)}</div>
                       <div class="bc">${svg}</div>
                       <div class="cd">${IF.esc(cd)}</div>
                   </div>`;

            let bodyHTML = '';
            let pageCSS = '';
            const safeTop = Math.max(-5, Math.min(10, Number(topMm) || 0));
            const safeGap = Math.max(0, Math.min(10, Number(gapMm) || 0));

            if (mode === 'tsc_user_4x6') {
                // Exact match to TSC TE244 USER (101.6mm x 152.4mm Portrait, Left/Right 1.3mm, Gap 3.0mm)
                // 5 rows (10 stickers) per 152.4mm sheet; CSS size matches driver Portrait 100% (no 90deg rotation!)
                pageCSS = `
                    @page { size: 101.6mm 152.4mm; margin: 0; }
                    html, body { margin: 0 !important; padding: 0 !important; width: 101.6mm; background: #fff; }
                    .sheet {
                        width: 101.6mm;
                        height: 151mm;
                        padding: ${safeTop}mm 1.3mm 0 1.3mm;
                        box-sizing: border-box;
                        overflow: hidden;
                        page-break-after: always;
                        break-after: page;
                    }
                    .sheet:last-child { page-break-after: auto; break-after: auto; }
                    .row2 {
                        width: 99mm;
                        height: 25mm;
                        margin: 0 auto ${safeGap}mm auto;
                        box-sizing: border-box;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 2mm;
                        overflow: hidden;
                    }
                    .row2:last-child { margin-bottom: 0; }
                    .lbl { width: 48.5mm; height: 24mm; padding: 0.4mm 1.2mm; box-sizing: border-box; text-align: center; display: flex; flex-direction: column; justify-content: center; align-items: center; overflow: hidden; }`;

                for (let p = 0; p < count; p += 10) {
                    let sheetRows = '';
                    for (let r = 0; r < 5 && (p + r * 2) < count; r++) {
                        const i = p + r * 2;
                        sheetRows += `<div class="row2">${cellHTML}${i + 1 < count ? cellHTML : '<div class="lbl"></div>'}</div>`;
                    }
                    bodyHTML += `<div class="sheet">${sheetRows}</div>`;
                }
            } else if (mode === 'tsc2up') {
                pageCSS = `
                    @page { margin: 0; }
                    html, body { margin: 0 !important; padding: 0 !important; width: 101.6mm; background: #fff; }
                    .row2 {
                        width: 99mm;
                        height: 24.4mm;
                        padding-top: ${safeTop}mm;
                        margin: 0 auto;
                        box-sizing: border-box;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 2mm;
                        overflow: hidden;
                        page-break-inside: avoid;
                        break-inside: avoid;
                        page-break-after: always;
                        break-after: page;
                    }
                    .row2:last-child { page-break-after: auto; break-after: auto; }
                    .lbl { width: 48.5mm; height: 23.5mm; padding: 0.4mm 1.2mm; box-sizing: border-box; text-align: center; display: flex; flex-direction: column; justify-content: center; align-items: center; overflow: hidden; }`;
                for (let i = 0; i < count; i += 2) {
                    bodyHTML += `<div class="row2">${cellHTML}${i + 1 < count ? cellHTML : '<div class="lbl"></div>'}</div>`;
                }
            } else if (mode === 'tsc1up') {
                pageCSS = `
                    @page { margin: 0; }
                    html, body { margin: 0 !important; padding: 0 !important; width: 50mm; background: #fff; }
                    .lbl {
                        width: 50mm;
                        height: 24.4mm;
                        padding: ${Math.max(0.4, safeTop)}mm 1.5mm 0.4mm;
                        box-sizing: border-box;
                        text-align: center;
                        display: flex;
                        flex-direction: column;
                        justify-content: center;
                        align-items: center;
                        overflow: hidden;
                        page-break-inside: avoid;
                        break-inside: avoid;
                        page-break-after: always;
                        break-after: page;
                    }
                    .lbl:last-child { page-break-after: auto; break-after: auto; }`;
                bodyHTML = Array(count).fill(cellHTML).join('');
            } else {
                pageCSS = `
                    @page { size: A4; margin: 8mm; }
                    html, body { margin: 0; padding: 0; background: #fff; }
                    body { display: flex; flex-wrap: wrap; gap: 3mm; align-content: flex-start; }
                    .lbl { width: 50mm; height: 25mm; border: 1px dashed #ccc; padding: 1mm 1.5mm; box-sizing: border-box; text-align: center; display: flex; flex-direction: column; justify-content: center; align-items: center; page-break-inside: avoid; break-inside: avoid; overflow: hidden; }`;
                bodyHTML = Array(count).fill(cellHTML).join('');
            }

            const w = window.open('', '_blank', 'width=850,height=600');
            if (!w) return IF.toast('⚠️ Popup block hai! Browser me popups allow karein.');
            w.document.open();
            w.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>TSC Sticker Print</title>
<style>
    * { font-family: Arial, Helvetica, sans-serif; color: #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    ${pageCSS}
    .sp { font-size: 7.4pt; font-weight: 800; line-height: 1.08; white-space: nowrap; max-width: 46mm; overflow: hidden; text-overflow: ellipsis; letter-spacing: -0.2px; }
    .nm { font-size: 10.6pt; font-weight: 900; line-height: 1.08; margin: 0.4mm 0; max-width: 46mm; white-space: nowrap; overflow: hidden; }
    .bc { width: 38mm; height: 6.4mm; display: flex; align-items: center; justify-content: center; }
    .bc svg { width: 100%; height: 100%; shape-rendering: crispEdges; }
    .cd { font-size: 8.2pt; font-weight: 800; line-height: 1.08; margin-top: 0.4mm; letter-spacing: 0.3px; }
    .lbl-2line { justify-content: center; gap: 2mm; }
    .sp-2line { font-size: 8.2pt; font-weight: 800; letter-spacing: -0.25px; max-width: 46.5mm; }
    .cd-2line { font-size: 10.8pt; font-weight: 900; letter-spacing: 0.7px; margin-top: 0; }
</style></head><body>${bodyHTML}<script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script></body></html>`);
            w.document.close();
        } catch (err) {
            console.error('[barcode:print]', err);
            IF.toast(`⚠️ Print error: ${err?.message || 'Error'}`);
        }
    }

    IF.bcPrintStickers = () => {
        IF.bcSavePrintCfg(true);
        const count = Math.max(1, parseInt(document.getElementById('bc-pqty')?.value, 10) || 1);
        const cfg = loadPrintCfg();
        const sp = (document.getElementById('bc-spec')?.value || '3.60 CM EMB. JHALAR').toUpperCase();
        const nm = (document.getElementById('bc-des')?.value || 'RASHMIKA').toUpperCase();
        const cd = (document.getElementById('bc-code')?.value || `${nm}-KT`).toUpperCase();
        printStickerJob(sp, nm, cd, count, cfg.mode, cfg.textOnly, cfg.gap, cfg.top);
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
        printStickerJob(d.specs || '3.60 CM EMB. JHALAR', d.design, d.code || `${d.design}-KT`, count, cfg.mode, cfg.textOnly, cfg.gap, cfg.top);
    };
})();
