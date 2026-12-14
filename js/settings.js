(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;

    const SETTINGS_KEY = 'if_dukan_settings';
    const BC_CFG_KEY = 'if_bc_print_cfg_v1';
    const JW_SEQ_KEY = 'if_jw_challan_seq';

    const s = {
        view: 'menu', // 'menu' | 'company' | 'barcode' | 'data' | 'shortcuts' | 'security'
        menuIdx: 0,
        selFirmId: '',
        selFirmName: '',
        selPack: 'Box',
        selFold: 'Box Fold',
        defSpecs: '3.60 CM EMB. JHALAR',
        jwSeq: 0,
        bcMode: 'tsc2up_pitch',
        bcTop: 1.5,
        bcGap: 2.8,
        bcTextOnly: false,
        isBusy: false
    };

    const getArr = (k) => (Array.isArray(window.__IFDB_CACHE?.[k]) ? window.__IFDB_CACHE[k].filter(Boolean) : []);

    function getSavedSettings() {
        const raw = window.__IFDB_CACHE?.[SETTINGS_KEY];
        return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    }

    function loadBcCfg() {
        try {
            const raw = localStorage.getItem(BC_CFG_KEY);
            const p = raw ? JSON.parse(raw) : {};
            return {
                mode: p.mode || 'tsc2up_pitch',
                gap: p.gap !== undefined && Number.isFinite(Number(p.gap)) ? Number(p.gap) : 2.8,
                top: p.top !== undefined && Number.isFinite(Number(p.top)) ? Number(p.top) : 1.5,
                textOnly: Boolean(p.textOnly)
            };
        } catch {
            return { mode: 'tsc2up_pitch', gap: 2.8, top: 1.5, textOnly: false };
        }
    }

    async function preloadSettings() {
        await Promise.all([
            'if_firms', 'if_parties', 'if_suppliers', 'if_karigers',
            'if_jobwork_groups', 'if_jobwork_workers', 'if_stock_in',
            'if_saree_history', 'if_dukan_transfer_history', 'if_jw_bills_list',
            'if_jw_payments_list', 'if_designs', 'if_orders', 'if_challans',
            'if_auth_cfg', SETTINGS_KEY, JW_SEQ_KEY
        ].map((k) => IFDB.get(k)));
    }

    function syncStateFromStores() {
        const cfg = getSavedSettings();
        const firms = getArr('if_firms');
        const defFirm = firms.find((f) => f.isDefault) || firms.find((f) => f.id === cfg.defaultFirmId) || firms[0] || {};
        s.selFirmId = defFirm.id || cfg.defaultFirmId || '';
        s.selFirmName = defFirm.name || cfg.defaultFirmName || '';
        s.selPack = cfg.defaultPack || 'Box';
        s.selFold = cfg.defaultFold || 'Box Fold';
        s.defSpecs = cfg.defaultBarcodeSpecs || '3.60 CM EMB. JHALAR';
        s.jwSeq = parseInt(window.__IFDB_CACHE?.[JW_SEQ_KEY] || 0, 10) || 0;

        const bc = loadBcCfg();
        s.bcMode = bc.mode;
        s.bcTop = bc.top;
        s.bcGap = bc.gap;
        s.bcTextOnly = bc.textOnly;
    }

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

    IF.openSettings = async () => {
        await preloadSettings();
        syncStateFromStores();
        IF.screen = 'dk-settings';
        IF.onCustomFieldEnter = null;
        s.view = 'menu';
        s.menuIdx = 0;
        bindEsc();
        render();
    };

    /* ========================================================================
       1. SETTINGS MENU
    ======================================================================== */
    function renderMenu() {
        const firms = getArr('if_firms');
        const curUser = typeof IF.getAuthUsername === 'function' ? IF.getAuthUsername() : 'admin';
        const opts = [
            { k: 'c', view: 'company', label: '🏢 <span class="if-gw-key">C</span>ompany &amp; Default Setup', meta: s.selFirmName || 'Not Set' },
            { k: 'b', view: 'barcode', label: '🏷️ <span class="if-gw-key">B</span>arcode / TSC Print Calibration', meta: s.bcMode },
            { k: 'd', view: 'data', label: '💾 <span class="if-gw-key">D</span>ata, Backup &amp; Session Reset', meta: `${firms.length} Firms` },
            { k: 'k', view: 'shortcuts', label: '⌨️ <span class="if-gw-key">K</span>eyboard Shortcuts Guide', meta: 'Tally Mode' },
            { k: 'l', view: 'security', label: '🔐 <span class="if-gw-key">L</span>ogin &amp; Security', meta: `Admin: ${curUser}` }
        ];
        if (s.menuIdx < 0 || s.menuIdx >= opts.length) s.menuIdx = 0;

        IF.stOpenView = (view, i = 0) => {
            s.menuIdx = i;
            s.view = view;
            syncStateFromStores();
            render();
        };

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">⚙️ System Settings &amp; Configuration</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    [↑ ↓ + Enter] ya [C / B / D / K / L] shortcut se chunein
                </div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === s.menuIdx ? 'active' : ''}" onclick="IF.stOpenView('${o.view}', ${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.renderShell('<h2>⚙️ Settings</h2>', left, '[↑ ↓] Option · [Enter] Kholein · [C / B / D / K / L] Shortcut · [Esc] Gateway');
        IF.renderSide('Current Configuration', 'Indian Fabrics', [
            { label: 'Default Firm', meta: s.selFirmName || 'Not Set', active: true },
            { label: 'Default Pack / Fold', meta: `${s.selPack} · ${s.selFold}` },
            { label: 'JW Challan Seq', meta: `JW-${String(s.jwSeq + 1).padStart(3, '0')}` },
            { label: 'TSC Mode', meta: `${s.bcMode} (Top ${s.bcTop}mm)` },
            { label: 'Admin Account', meta: curUser }
        ], false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => s.menuIdx,
                setIdx: (i) => { s.menuIdx = i; },
                onEnter: (i) => IF.stOpenView(opts[i].view, i),
                onKey: (k) => {
                    const idx = opts.findIndex((x) => x.k === k);
                    if (idx >= 0) { IF.stOpenView(opts[idx].view, idx); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.menuIdx]?.focus(), 20);
    }

    /* ========================================================================
       2. COMPANY & DEFAULTS SETUP
    ======================================================================== */
    function renderCompanyView() {
        const firms = getArr('if_firms');

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:14px;">
                <strong style="color:var(--if-primary);">Company &amp; Voucher Defaults</strong>
                <div style="font-size:12px; color:var(--if-muted);">Default Billing Firm, Order Defaults aur JobWork Sequence set karein</div>
            </div>

            <div class="if-row"><label>Default Firm :</label><input id="st-firm" value="${IF.esc(s.selFirmName)}" placeholder="Side List se Apni Firm chunein..." autocomplete="off"></div>
            <div class="if-row"><label>Default Packing :</label><input id="st-pack" value="${IF.esc(s.selPack)}" readonly style="cursor:pointer;"></div>
            <div class="if-row"><label>Default Fold :</label><input id="st-fold" value="${IF.esc(s.selFold)}" readonly style="cursor:pointer;"></div>
            <div class="if-row"><label>Barcode Top Line :</label><input id="st-specs" value="${IF.esc(s.defSpecs)}" placeholder="3.60 CM EMB. JHALAR" autocomplete="off"></div>
            <div class="if-row"><label>Last JW Challan # :</label><input id="st-jwseq" type="number" min="0" value="${s.jwSeq}" title="Agla challan iske +1 se banega"></div>

            <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:16px;">
                <button type="button" class="if-btn" onclick="IF.handleEsc()">Cancel [Esc]</button>
                <button type="button" class="if-btn-gold" onclick="IF.stAskSaveCompany()">💾 Save Settings [Ctrl+Enter]</button>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Save Company Settings?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.stAskSaveCompany = () => {
            if (s.isBusy) return;
            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    const firmTxt = (document.getElementById('st-firm')?.value || '').trim().toUpperCase();
                    const packVal = (document.getElementById('st-pack')?.value || 'Box').trim();
                    const foldVal = (document.getElementById('st-fold')?.value || 'Box Fold').trim();
                    const specsVal = (document.getElementById('st-specs')?.value || '3.60 CM EMB. JHALAR').trim().toUpperCase();
                    const seqVal = Math.max(0, parseInt(document.getElementById('st-jwseq')?.value || '0', 10) || 0);

                    const nextFirms = getArr('if_firms').map((f) => ({
                        ...f,
                        isDefault: Boolean((s.selFirmId && f.id === s.selFirmId) || (firmTxt && String(f.name || '').toUpperCase() === firmTxt))
                    }));

                    const prevCfg = getSavedSettings();
                    await IFDB.set('if_firms', nextFirms);
                    await IFDB.set(JW_SEQ_KEY, seqVal);
                    await IFDB.set(SETTINGS_KEY, {
                        ...prevCfg,
                        defaultFirmId: s.selFirmId,
                        defaultFirmName: firmTxt,
                        defaultPack: packVal,
                        defaultFold: foldVal,
                        defaultBarcodeSpecs: specsVal
                    });

                    syncStateFromStores();
                    IF.toast('✅ Company Settings Save Ho Gayi!');
                    s.view = 'menu';
                    render();
                } finally {
                    s.isBusy = false;
                }
            }, () => IF.focusField('st-firm'), 'Save Company & Default Settings?');
        };

        IF.renderShell('<h2>Settings › Company &amp; Defaults</h2>', left, '[Enter] Agla Box · [↑↓] Side List · [Ctrl+Enter] Save · [Esc] Settings Menu');

        IF.bindFormControls({
            focusOrder: ['st-firm', 'st-pack', 'st-fold', 'st-specs', 'st-jwseq'],
            sideBindings: {
                'st-firm': {
                    title: `List of Firms (${firms.length})`,
                    noAutoHighlight: firms.length === 0,
                    getItems: (q) => firms.filter((f) => !q || String(f.name || '').toLowerCase().includes(q.toLowerCase()))
                        .map((f) => ({ id: f.id, label: f.name, meta: f.city || f.gst || 'Firm', active: f.id === s.selFirmId })),
                    onPick: (it) => {
                        s.selFirmId = it.id;
                        s.selFirmName = it.label;
                        const el = document.getElementById('st-firm');
                        if (el) el.value = it.label;
                        IF.focusField('st-pack');
                    }
                },
                'st-pack': {
                    title: 'Default Packing',
                    getItems: () => ['Box', 'Paper', 'No Box'].map((x) => ({ label: x, meta: 'Pack', active: x === s.selPack })),
                    onPick: (it) => { s.selPack = it.label; document.getElementById('st-pack').value = it.label; IF.focusField('st-fold'); }
                },
                'st-fold': {
                    title: 'Default Fold',
                    getItems: () => ['Box Fold', 'Book Fold', 'Patti Fold', 'Roll Fold'].map((x) => ({ label: x, meta: 'Fold', active: x === s.selFold })),
                    onPick: (it) => { s.selFold = it.label; document.getElementById('st-fold').value = it.label; IF.focusField('st-specs'); }
                }
            },
            onFinishForm: () => IF.stAskSaveCompany()
        });
        IF.focusField('st-firm');
    }

    /* ========================================================================
       3. BARCODE / TSC PRINT CALIBRATION
    ======================================================================== */
    function renderBarcodeView() {
        const modes = [
            { val: 'tsc2up_pitch', label: 'TSC 2-Up (Lagatar - Bina Gap Skip)' },
            { val: 'tsc2up', label: 'TSC 2-Up Roll (104×25mm Page)' },
            { val: 'tsc1up', label: 'TSC 1-Up Roll (50×25mm)' },
            { val: 'a4', label: 'A4 Sticker Sheet' }
        ];
        const modeLabel = modes.find((m) => m.val === s.bcMode)?.label || s.bcMode;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:14px;">
                <strong style="color:var(--if-primary);">TSC Barcode Printer Calibration</strong>
                <div style="font-size:12px; color:var(--if-muted);">Sticker alignment aur print mode set karein</div>
            </div>

            <div class="if-row"><label>Printer Mode :</label><input id="st-bc-mode" value="${IF.esc(modeLabel)}" readonly style="cursor:pointer;"></div>
            <div class="if-row"><label>Top Margin (mm) :</label><input id="st-bc-top" type="number" step="0.5" min="-5" max="15" value="${s.bcTop}"></div>
            <div class="if-row"><label>Row Gap (mm) :</label><input id="st-bc-gap" type="number" step="0.2" min="0" max="10" value="${s.bcGap}"></div>
            <div class="if-row"><label>2-Line Bina Barcode :</label><input id="st-bc-txt" value="${s.bcTextOnly ? 'Yes (2-Line Text Only)' : 'No (With Barcode)'}" readonly style="cursor:pointer;"></div>

            <div style="display:flex; justify-content:space-between; gap:8px; margin-top:16px; flex-wrap:wrap;">
                <button type="button" class="if-btn" onclick="IF.stResetBcCfg()">↺ Reset Default</button>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn" onclick="IF.handleEsc()">Cancel [Esc]</button>
                    <button type="button" class="if-btn-gold" onclick="IF.stAskSaveBc()">💾 Save Calibration [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Save Barcode Calibration?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.stResetBcCfg = () => {
            s.bcMode = 'tsc2up_pitch';
            s.bcTop = 1.5;
            s.bcGap = 2.8;
            s.bcTextOnly = false;
            localStorage.setItem(BC_CFG_KEY, JSON.stringify({ mode: s.bcMode, top: s.bcTop, gap: s.bcGap, textOnly: s.bcTextOnly }));
            IF.toast('↺ TSC Default Calibration Reset!');
            renderBarcodeView();
        };

        IF.stAskSaveBc = () => {
            IF.askAccept(async () => {
                const topVal = parseFloat(document.getElementById('st-bc-top')?.value ?? '1.5');
                const gapVal = parseFloat(document.getElementById('st-bc-gap')?.value ?? '2.8');
                const cfg = {
                    mode: s.bcMode,
                    top: Number.isFinite(topVal) ? topVal : 1.5,
                    gap: Number.isFinite(gapVal) ? gapVal : 2.8,
                    textOnly: s.bcTextOnly
                };
                localStorage.setItem(BC_CFG_KEY, JSON.stringify(cfg));
                const prevCfg = getSavedSettings();
                await IFDB.set(SETTINGS_KEY, { ...prevCfg, barcodePrintCfg: cfg });
                IF.toast('✅ Barcode Calibration Save Ho Gayi!');
                s.view = 'menu';
                render();
            }, () => IF.focusField('st-bc-top'), 'Save TSC Print Calibration?');
        };

        IF.renderShell('<h2>Settings › Barcode Calibration</h2>', left, '[Enter] Agla Box · [↑↓] Side List · [Ctrl+Enter] Save · [Esc] Settings Menu');

        IF.bindFormControls({
            focusOrder: ['st-bc-mode', 'st-bc-top', 'st-bc-gap', 'st-bc-txt'],
            sideBindings: {
                'st-bc-mode': {
                    title: 'Select Sticker Layout',
                    getItems: () => modes.map((m) => ({ val: m.val, label: m.label, meta: m.val, active: m.val === s.bcMode })),
                    onPick: (it) => { s.bcMode = it.val; document.getElementById('st-bc-mode').value = it.label; IF.focusField('st-bc-top'); }
                },
                'st-bc-txt': {
                    title: 'Sticker Content Type',
                    getItems: () => [
                        { val: false, label: 'No (With Barcode)', meta: 'Code-39', active: !s.bcTextOnly },
                        { val: true, label: 'Yes (2-Line Text Only)', meta: 'Bina Barcode', active: s.bcTextOnly }
                    ],
                    onPick: (it) => { s.bcTextOnly = it.val; document.getElementById('st-bc-txt').value = it.label; IF.stAskSaveBc(); }
                }
            },
            onFinishForm: () => IF.stAskSaveBc()
        });
        IF.focusField('st-bc-mode');
    }

    /* ========================================================================
       4. DATA SUMMARY, BACKUP & SELECTIVE RESET
    ======================================================================== */
    function renderDataView() {
        const stats = [
            { label: 'Firms', cnt: getArr('if_firms').length },
            { label: 'Parties', cnt: getArr('if_parties').length },
            { label: 'Suppliers', cnt: getArr('if_suppliers').length },
            { label: 'Karigers / Loom', cnt: getArr('if_karigers').length },
            { label: 'JobWork Workers', cnt: getArr('if_jobwork_workers').length },
            { label: 'Designs & Barcodes', cnt: getArr('if_designs').length },
            { label: 'Stock Inward Vouchers', cnt: getArr('if_stock_in').length },
            { label: 'Orders', cnt: getArr('if_orders').length },
            { label: 'Challans', cnt: getArr('if_challans').length },
            { label: 'JobWork Bills', cnt: getArr('if_jw_bills_list').length },
            { label: 'Saree History Logs', cnt: getArr('if_saree_history').length }
        ];

        const wipeKeys = async (keys) => {
            for (const k of keys) {
                await IFDB.set(k, []);
            }
            if (typeof IF.invalidateJobWorkCache === 'function') IF.invalidateJobWorkCache();
        };

        IF.stResetSales = () => {
            IF.askAccept(async () => {
                const hist = getArr('if_saree_history').filter((h) => !String(h.id || '').startsWith('saree_out_') && !String(h.id || '').startsWith('fs_man_'));
                await IFDB.set('if_saree_history', hist);
                await wipeKeys(['if_orders', 'if_challans']);
                IF.toast('🗑️ Sabhi Orders & Challans reset ho gaye (Masters safe hain)!');
                await preloadSettings();
                renderDataView();
            }, null, '⚠️ Sirf Orders & Challans delete karein? (Masters safe rahenge)');
        };

        IF.stResetAllTxns = () => {
            IF.askAccept(async () => {
                const workers = getArr('if_jobwork_workers');
                const sheetKeys = workers.map((w) => `jobwork_sheets_${w.id}`);
                await wipeKeys([
                    'if_stock_in', 'if_saree_history', 'if_dukan_transfer_history',
                    'if_jw_bills_list', 'if_jw_payments_list', 'if_orders', 'if_challans',
                    ...sheetKeys
                ]);
                await IFDB.set(JW_SEQ_KEY, 0);
                IF.toast('🗑️ Sabhi Transactions reset ho gaye (Masters safe hain)!');
                await preloadSettings();
                renderDataView();
            }, null, '⚠️ Sabhi Stock, JobWork, Orders & Challans clear karein? (Masters safe rahenge)');
        };

        const left = `
            <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
                <button type="button" class="if-btn-gold" onclick="IFDB.exportAll()">💾 Download Full Backup (.JSON)</button>
                <button type="button" class="if-btn" onclick="document.getElementById('if-import-file').click()">📂 Import / Restore Session (.JSON)</button>
            </div>

            <div class="if-sec">Database Records Summary</div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th>Module / Data Store</th><th style="text-align:right;">Saved Records</th></tr></thead>
                    <tbody>
                        ${stats.map((st) => `<tr><td><strong>${IF.esc(st.label)}</strong></td><td style="text-align:right;"><b>${st.cnt}</b></td></tr>`).join('')}
                    </tbody>
                </table>
            </div>

            <div class="if-sec" style="color:var(--if-danger);">Danger Zone (Pehle Backup Zaroor Lein!)</div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:8px;">
                <button type="button" class="if-btn-del" onclick="IF.stResetSales()">🗑️ Clear Orders &amp; Challans Only</button>
                <button type="button" class="if-btn-del" onclick="IF.stResetAllTxns()">⚠️ New Session (Clear All Txns, Keep Masters)</button>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Confirm Reset?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell('<h2>Settings › Data &amp; Backup</h2>', left, '[Esc] Settings Menu');
        IF.renderSide('Session Tools', 'IndexedDB Local', [
            { label: 'Total Masters', meta: `${stats.slice(0, 6).reduce((a, b) => a + b.cnt, 0)} Records`, active: true },
            { label: 'Total Vouchers/Logs', meta: `${stats.slice(6).reduce((a, b) => a + b.cnt, 0)} Records` },
            { label: 'Tip', meta: 'Roz shaam Backup zaroor lein' }
        ], false);
        IF.bindFormControls({ focusOrder: [] });
    }

    /* ========================================================================
       5. KEYBOARD SHORTCUTS GUIDE
    ======================================================================== */
    function renderShortcutsView() {
        const rows = [
            ['Enter', 'Agle field par jaana / Menu ya Row kholna'],
            ['Shift + Enter', 'Pichhle field par wapas jaana'],
            ['Ctrl + Enter / Ctrl + A', 'Direct Form Save prompt kholna'],
            ['↑ / ↓ Arrow', 'Gateway, Menu, Table Rows ya Right-Side List chunein'],
            ['/ (Slash)', 'Table screen par seedhe Search box me jump karein'],
            ['Y / N', 'Accept / Delete confirmation bar me Yes / No'],
            ['Esc', 'Ek step pichhe (Confirm ➔ Subscreen ➔ Menu ➔ Gateway)'],
            ['Daybook: F2 / F3 / F4', 'Date badalna / All Dates toggle / Tabs badalna'],
            ['Daybook / Reports: Alt+P', 'Current Report A5 print karna'],
            ['Daybook: Alt+V', 'Selected Order ya Challan voucher direct print karna'],
            ['JobWork Voucher: P / L / B', 'Confirm bar par Challan / Packing Slip / Both print']
        ];

        const left = `
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead><tr><th style="width:190px;">Shortcut Key</th><th>Kaam (Action)</th></tr></thead>
                    <tbody>
                        ${rows.map(([k, d]) => `<tr><td><strong>${IF.esc(k)}</strong></td><td>${IF.esc(d)}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        `;

        IF.renderShell('<h2>Settings › Keyboard Shortcuts</h2>', left, '[Esc] Settings Menu');
        IF.renderSide('Tally Mode', 'Zero-Mouse', [
            { label: 'Navigation', meta: 'Enter / Shift+Enter', active: true },
            { label: 'Quick Save', meta: 'Ctrl+Enter' },
            { label: 'Back', meta: 'Esc' }
        ], false);
        IF.bindFormControls({ focusOrder: [] });
    }

    /* ========================================================================
       6. LOGIN & SECURITY
    ======================================================================== */
    function renderSecurityView() {
        const curUser = typeof IF.getAuthUsername === 'function' ? IF.getAuthUsername() : 'admin';

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:14px;">
                <strong style="color:var(--if-primary);">🔐 Admin Login &amp; Security</strong>
                <div style="font-size:12px; color:var(--if-muted);">Admin Username, Password aur Recovery PIN update karein</div>
            </div>

            <div class="if-row"><label>Admin Username :</label><input id="st-auth-user" value="${IF.esc(curUser)}" autocomplete="off"></div>
            <div class="if-row"><label>Current Password :</label><input id="st-auth-cur" type="password" placeholder="Verify karne ke liye current password dalein" autocomplete="off"></div>
            <div class="if-row"><label>New Password :</label><input id="st-auth-new" type="password" placeholder="Naya password (optional)" autocomplete="new-password"></div>
            <div class="if-row"><label>Confirm Password :</label><input id="st-auth-cfm" type="password" placeholder="Naya password dobara dalein" autocomplete="new-password"></div>
            <div class="if-row"><label>New Recovery PIN :</label><input id="st-auth-pin" type="password" placeholder="Forgot Password ke liye PIN (optional)" autocomplete="off"></div>

            <div style="display:flex; justify-content:space-between; gap:8px; margin-top:16px; flex-wrap:wrap;">
                <button type="button" class="if-btn-del" onclick="IF.logout()">🚪 Logout Now</button>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn" onclick="IF.handleEsc()">Cancel [Esc]</button>
                    <button type="button" class="if-btn-gold" onclick="IF.stAskSaveSecurity()">💾 Save Security [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Update Login Credentials?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.stAskSaveSecurity = () => {
            if (s.isBusy) return;
            const userVal = (document.getElementById('st-auth-user')?.value || '').trim();
            const curVal = document.getElementById('st-auth-cur')?.value || '';
            const newVal = document.getElementById('st-auth-new')?.value || '';
            const cfmVal = document.getElementById('st-auth-cfm')?.value || '';
            const pinVal = (document.getElementById('st-auth-pin')?.value || '').trim();

            if (!userVal) {
                IF.toast('⚠️ Username khali nahi reh sakta');
                return IF.focusField('st-auth-user');
            }
            if (!curVal) {
                IF.toast('⚠️ Change karne ke liye Current Password dalein');
                return IF.focusField('st-auth-cur');
            }
            if (newVal && newVal.length < 4) {
                IF.toast('⚠️ Naya password kam se kam 4 characters ka rakhein');
                return IF.focusField('st-auth-new');
            }
            if (newVal !== cfmVal) {
                IF.toast('⚠️ Dono naye password match nahi ho rahe');
                return IF.focusField('st-auth-cfm');
            }

            IF.askAccept(async () => {
                if (s.isBusy) return;
                s.isBusy = true;
                try {
                    const ok = await IF.verifyAdminPassword(curVal);
                    if (!ok) {
                        IF.toast('❌ Current Password galat hai!');
                        IF.focusField('st-auth-cur');
                        return;
                    }
                    await IF.updateAdminAuth({
                        username: userVal,
                        newPassword: newVal || undefined,
                        recoveryPin: pinVal || undefined
                    });
                    IF.toast('✅ Admin Login & Security Update Ho Gayi!');
                    s.view = 'menu';
                    render();
                } finally {
                    s.isBusy = false;
                }
            }, () => IF.focusField('st-auth-cur'), 'Save New Login Credentials?');
        };

        IF.renderShell('<h2>Settings › Login &amp; Security</h2>', left, '[Enter] Agla Box · [Ctrl+Enter] Save · [Esc] Settings Menu');
        IF.renderSide('Admin Security', 'Offline Auth', [
            { label: 'Current Admin', meta: curUser, active: true },
            { label: 'Session Mode', meta: 'Until Logout' },
            { label: 'Tip', meta: 'Backup mein credentials bhi save rehte hain' }
        ], false);

        IF.bindFormControls({
            focusOrder: ['st-auth-user', 'st-auth-cur', 'st-auth-new', 'st-auth-cfm', 'st-auth-pin'],
            onFinishForm: () => IF.stAskSaveSecurity()
        });
        IF.focusField('st-auth-cur');
    }

    function render() {
        if (s.view === 'menu') renderMenu();
        else if (s.view === 'company') renderCompanyView();
        else if (s.view === 'barcode') renderBarcodeView();
        else if (s.view === 'data') renderDataView();
        else if (s.view === 'shortcuts') renderShortcutsView();
        else if (s.view === 'security') renderSecurityView();
    }
})();
