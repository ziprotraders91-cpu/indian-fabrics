(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    const DEFAULT_JW_GROUPS = [
        { key: 'cutting', label: 'Cutting', outstation: false },
        { key: 'embroidery', label: 'Embroidery', outstation: false },
        { key: 'calender', label: 'Calender', outstation: false }
    ];

    const MASTERS = [
        {
            key: 'if_parties',
            label: 'Parties',
            meta: 'Dukan Buyers / Customers',
            fields: [
                { k: 'name', l: 'Party Name', req: true, upper: true },
                { k: 'mob', l: 'Mobile No.' },
                { k: 'email', l: 'Email ID', type: 'email' },
                { k: 'address', l: 'Address' },
                { k: 'city', l: 'City', upper: true },
                { k: 'gst', l: 'GSTIN', upper: true },
                { k: 'marka', l: 'Marka', upper: true },
                { k: 'agent', l: 'Agent Name' },
                { k: 'transport', l: 'Transport' }
            ]
        },
        {
            key: 'if_firms',
            label: 'Firms',
            meta: 'Apni Billing Firms',
            fields: [
                { k: 'name', l: 'Firm Name', req: true, upper: true },
                { k: 'mob', l: 'Mobile No.' },
                { k: 'email', l: 'Email ID', type: 'email' },
                { k: 'address', l: 'Address' },
                { k: 'city', l: 'City', upper: true },
                { k: 'gst', l: 'GSTIN', upper: true }
            ]
        },
        {
            key: 'if_suppliers',
            label: 'Suppliers',
            meta: 'Saree / Kapda Suppliers',
            fields: [
                { k: 'name', l: 'Supplier Name', req: true, upper: true },
                { k: 'mob', l: 'Mobile No.' },
                { k: 'address', l: 'Address' },
                { k: 'city', l: 'City', upper: true },
                { k: 'gst', l: 'GSTIN', upper: true }
            ]
        },
        {
            key: 'if_karigers',
            label: 'Karigers / Loom',
            meta: 'Weavers / Bunne Wale',
            fields: [
                { k: 'name', l: 'Kariger Name', req: true, upper: true },
                { k: 'mob', l: 'Mobile No.' },
                { k: 'address', l: 'Address' },
                { k: 'date', l: 'Join Date', type: 'date' }
            ]
        },
        {
            key: 'if_jobwork_groups',
            label: 'Jobwork Groups',
            meta: 'Cutting / Emb / Outstation',
            fields: [
                { k: 'label', l: 'Group Name', req: true },
                { k: 'outstation', l: 'Outstation Bill+Slip', type: 'yesno' }
            ]
        },
        {
            key: 'if_jobwork_workers',
            label: 'Jobwork Workers',
            meta: 'Cutting / Emb / Calender Workers',
            fields: [
                { k: 'name', l: 'Worker Name', req: true, upper: true },
                { k: 'type', l: 'Under Work Group', type: 'jwgroup', req: true },
                { k: 'mobile', l: 'Mobile No.' },
                { k: 'address', l: 'Address / City' },
                { k: 'gst', l: 'GSTIN (Optional)', upper: true },
                { k: 'date', l: 'Join Date', type: 'date' }
            ]
        }
    ];

    let state = {
        mode: 'create',       // 'create' | 'alter'
        menuIdx: 0,
        typeIdx: 0,
        masterKey: null,
        rows: [],
        editId: null,
        fromAlterList: false,
        search: '',
        page: 1,
        navIdx: 0,
        selGroupKey: 'cutting',
        selOutstation: false,
        isSaving: false
    };

    const recId = (r) => String(r?.id || r?.key || '');
    const recName = (r) => String(r?.name || r?.label || r?.key || '');
    const recSub = (r, key) => {
        if (key === 'if_jobwork_groups') return r.outstation ? 'Outstation (Bill+Slip)' : 'Local JobWork';
        if (key === 'if_jobwork_workers') {
            const grps = getGroupsSync();
            const g = grps.find((x) => x.key === String(r.type || '').toLowerCase());
            return `${g ? g.label : (r.type || '-')} · ${r.mobile || '-'}`;
        }
        return [r.city, r.mob || r.mobile, r.email, r.marka].filter(Boolean).join(' · ') || '-';
    };

    function getGroupsSync() {
        const cached = window.__IFDB_CACHE?.if_jobwork_groups;
        return Array.isArray(cached) && cached.length ? cached : DEFAULT_JW_GROUPS;
    }

    async function ensureGroupsSeeded() {
        let rows = await IFDB.get('if_jobwork_groups');
        if (!Array.isArray(rows) || !rows.length) {
            rows = DEFAULT_JW_GROUPS.map((x) => ({ ...x }));
            await IFDB.set('if_jobwork_groups', rows);
        }
        return rows;
    }

    /* ========================================================================
       1. MASTERS GATEWAY (CREATE / ALTER)
    ======================================================================== */
    IF.openMasters = () => {
        IF.screen = 'masters-menu';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openGateway();

        const opts = [
            { k: 'c', label: '<span class="if-gw-key">C</span>reate Master', meta: 'Naya Record Banayein', mode: 'create' },
            { k: 'a', label: '<span class="if-gw-key">A</span>lter Master', meta: 'Purana Edit / Delete Karein', mode: 'alter' }
        ];
        if (state.menuIdx < 0 || state.menuIdx >= opts.length) state.menuIdx = 0;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">Masters Setup (Tally Mode)</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    [C] Create ya [A] Alter chunein · [↑ ↓] + [Enter]
                </div>
            </div>
            ${opts.map((o, i) => `
                <button type="button" class="if-choice-btn ${i === state.menuIdx ? 'active' : ''}" onclick="IF.openMasterTypes('${o.mode}', ${i})">
                    <span>${o.label}</span>
                    <span class="if-cnt-pill">${IF.esc(o.meta)}</span>
                </button>
            `).join('')}
        `;

        IF.renderShell(`<h2>Masters Setup</h2>`, left, '[↑ ↓] Option Chunein · [Enter] Kholein · [C / A] Shortcut · [Esc] Gateway');
        IF.renderSide('Masters Summary', '6 Types', MASTERS.map((m) => {
            const cnt = Array.isArray(window.__IFDB_CACHE?.[m.key]) ? window.__IFDB_CACHE[m.key].length : 0;
            return { label: m.label, meta: `${cnt} Saved` };
        }), false);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => state.menuIdx,
                setIdx: (i) => { state.menuIdx = i; },
                onEnter: (i) => IF.openMasterTypes(opts[i].mode, i),
                onKey: (k) => {
                    const idx = opts.findIndex((x) => x.k === k);
                    if (idx >= 0) { IF.openMasterTypes(opts[idx].mode, idx); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[state.menuIdx]?.focus(), 20);
    };

    /* ========================================================================
       2. SELECT MASTER TYPE
    ======================================================================== */
    IF.openMasterTypes = async (mode, menuIdx = null) => {
        state.mode = mode;
        if (menuIdx !== null) state.menuIdx = menuIdx;
        await ensureGroupsSeeded();

        IF.screen = 'master-types';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openMasters();

        if (state.typeIdx < 0 || state.typeIdx >= MASTERS.length) state.typeIdx = 0;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">${mode === 'create' ? 'Create Master' : 'Alter Master'} — Type Chunein</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    [↑ ↓] Master Chunein · [Enter] Kholein
                </div>
            </div>
            ${MASTERS.map((m, i) => {
                const cnt = Array.isArray(window.__IFDB_CACHE?.[m.key]) ? window.__IFDB_CACHE[m.key].length : 0;
                return `
                    <button type="button" class="if-choice-btn ${i === state.typeIdx ? 'active' : ''}" onclick="IF.openMasterWorkspace('${m.key}', ${i})">
                        <span>${i + 1}. ${IF.esc(m.label)}</span>
                        <span class="if-cnt-pill">${cnt} Saved</span>
                    </button>
                `;
            }).join('')}
        `;

        const showTypeSide = (i) => {
            const m = MASTERS[i];
            if (!m) return;
            const list = Array.isArray(window.__IFDB_CACHE?.[m.key]) ? window.__IFDB_CACHE[m.key] : [];
            IF.renderSide(`${m.label} (${list.length})`, m.meta, list.slice(0, 40).map((r) => ({
                label: recName(r),
                meta: recSub(r, m.key)
            })), false);
        };

        IF.renderShell(`<h2>${mode === 'create' ? 'Create' : 'Alter'} Master</h2>`, left, '[↑ ↓] Select · [Enter] Kholein · [Esc] Back');
        showTypeSide(state.typeIdx);

        IF.bindFormControls({
            listNav: {
                selector: '#if-left .if-choice-btn',
                getIdx: () => state.typeIdx,
                setIdx: (i) => { state.typeIdx = i; },
                onHighlight: (i) => showTypeSide(i),
                onEnter: (i) => IF.openMasterWorkspace(MASTERS[i].key, i)
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[state.typeIdx]?.focus(), 20);
    };

    /* ========================================================================
       3. OPEN WORKSPACE (CREATE FORM OR ALTER LIST)
    ======================================================================== */
    IF.openMasterWorkspace = async (key, typeIdx = null) => {
        if (typeIdx !== null) state.typeIdx = typeIdx;
        state.masterKey = key;
        state.editId = null;
        state.fromAlterList = false;
        state.search = '';
        state.page = 1;
        state.navIdx = 0;

        await ensureGroupsSeeded();
        let rows = await IFDB.get(key);
        if (!Array.isArray(rows)) rows = [];
        state.rows = rows;

        const groups = getGroupsSync();
        state.selGroupKey = groups[0]?.key || 'cutting';
        state.selOutstation = false;

        if (state.mode === 'alter') {
            renderAlterList();
        } else {
            renderMasterForm();
        }
    };

    window.dkMsAltPage = (p) => {
        state.page = p;
        state.navIdx = 0;
        renderAlterList();
    };

    /* ========================================================================
       4. ALTER LIST SCREEN (UNIVERSAL SEARCH + ↑↓ + ENTER TO EDIT)
    ======================================================================== */
    function renderAlterList() {
        const m = MASTERS.find((x) => x.key === state.masterKey);
        if (!m) return;

        IF.screen = 'master-alter-list';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => IF.openMasterTypes('alter');

        const getFiltered = () => {
            const q = state.search.trim().toLowerCase();
            if (!q) return state.rows;
            return state.rows.filter((r) =>
                Object.values(r || {}).some((v) => String(v ?? '').toLowerCase().includes(q))
            );
        };

        const showSidePreview = (r) => {
            if (!r) return IF.renderSide(m.label, '0', [], false);
            const items = m.fields.map((f) => {
                let val = r[f.k];
                if (f.type === 'yesno') val = val ? 'Yes (Outstation Bill+Slip)' : 'No (Local)';
                else if (f.type === 'jwgroup') {
                    const g = getGroupsSync().find((x) => x.key === String(val || '').toLowerCase());
                    val = g ? g.label : (val || '-');
                } else if (f.type === 'date') val = IF.fmtDate(val || '');
                return { label: f.l, meta: String(val || '-'), active: f.k === 'name' || f.k === 'label' };
            });
            IF.renderSide(recName(r), m.label, items, false);
        };

        const drawRows = () => {
            const flt = getFiltered();
            let pg = IF.paginate(flt, state.page, 25);
            if (pg.pages && state.page > pg.pages) {
                state.page = pg.pages;
                pg = IF.paginate(flt, state.page, 25);
            }
            if (state.navIdx >= pg.rows.length) state.navIdx = Math.max(0, pg.rows.length - 1);

            const tb = document.getElementById('ms-alt-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((r, i) => {
                    const id = IF.esc(recId(r));
                    return `
                        <tr class="if-nav-row ${i === state.navIdx ? 'active' : ''}" onclick="IF.msEditFromList('${id}')">
                            <td><strong>${IF.esc(recName(r))}</strong></td>
                            <td>${IF.esc(recSub(r, m.key))}</td>
                            <td style="white-space:nowrap; text-align:right;">
                                <button type="button" class="if-btn" style="padding:3px 9px; font-size:11px;" onclick="event.stopPropagation(); IF.msEditFromList('${id}')">✏️ Edit</button>
                                <button type="button" class="if-btn-del" style="padding:3px 9px; font-size:11px;" onclick="event.stopPropagation(); IF.msQuickDelete('${id}')">🗑️ Del</button>
                            </td>
                        </tr>
                    `;
                }).join('') : `<tr><td colspan="3" style="text-align:center; padding:18px; color:var(--if-muted);">Koi record nahi mila</td></tr>`;
            }

            const pgBox = document.getElementById('ms-alt-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkMsAltPage');
            showSidePreview(pg.rows[state.navIdx]);
        };

        const headL = `
            <h2>Alter ${IF.esc(m.label)} (${state.rows.length})</h2>
            <button type="button" class="if-tab" onclick="IF.msNewFromAlter()">+ New ${IF.esc(m.label)}</button>
        `;

        const left = `
            <div class="if-row">
                <label>🔍 Search ${IF.esc(m.label)} :</label>
                <input id="ms-alt-q" value="${IF.esc(state.search)}" placeholder="Naam, Mobile, Email, City, GST likhein..." autocomplete="off">
            </div>
            <div class="table-responsive">
                <table class="if-tbl">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Details</th>
                            <th style="text-align:right;">Action</th>
                        </tr>
                    </thead>
                    <tbody id="ms-alt-tb"></tbody>
                </table>
            </div>
            <div id="ms-alt-pg"></div>
            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">Delete Record?</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Enter] Edit Kholein · [Esc] Back');
        drawRows();

        const qEl = document.getElementById('ms-alt-q');
        if (qEl) {
            qEl.addEventListener('input', () => {
                state.search = qEl.value;
                state.page = 1;
                state.navIdx = 0;
                drawRows();
            });
            qEl.focus();
        }

        IF.bindFormControls({
            listNav: {
                selector: '#ms-alt-tb .if-nav-row',
                searchId: 'ms-alt-q',
                getIdx: () => state.navIdx,
                setIdx: (i) => { state.navIdx = i; },
                onHighlight: (i) => showSidePreview(IF.paginate(getFiltered(), state.page, 25).rows[i]),
                onEnter: (i) => {
                    const row = IF.paginate(getFiltered(), state.page, 25).rows[i];
                    if (row) IF.msEditFromList(recId(row));
                }
            }
        });
    }

    IF.msEditFromList = (id) => {
        state.editId = id;
        state.fromAlterList = true;
        renderMasterForm();
    };

    IF.msNewFromAlter = () => {
        state.editId = null;
        state.fromAlterList = true;
        renderMasterForm();
    };

    /* ========================================================================
       5. CREATE / EDIT MASTER FORM (100% TALLY RIGHT-SIDE PICKER)
    ======================================================================== */
    function renderMasterForm() {
        const m = MASTERS.find((x) => x.key === state.masterKey);
        if (!m) return;

        IF.screen = 'master-form';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => {
            if (state.fromAlterList) {
                state.editId = null;
                state.fromAlterList = false;
                renderAlterList();
            } else {
                IF.openMasterTypes(state.mode);
            }
        };

        const isEdit = state.editId !== null;
        const activeRec = isEdit ? (state.rows.find((x) => recId(x) === String(state.editId)) || {}) : {};
        const groups = getGroupsSync();

        if (m.key === 'if_jobwork_workers') {
            state.selGroupKey = isEdit
                ? String(activeRec.type || groups[0]?.key || 'cutting').toLowerCase()
                : (state.selGroupKey || groups[0]?.key || 'cutting');
        }
        if (m.key === 'if_jobwork_groups') {
            state.selOutstation = isEdit ? Boolean(activeRec.outstation) : false;
        }

        const fieldsHTML = m.fields.map((f) => {
            let val = activeRec[f.k] ?? '';
            if (f.type === 'date') {
                if (!val && !isEdit) val = IF.today();
                return `<div class="if-row"><label>${f.l} :</label><input id="mf-${f.k}" type="date" value="${IF.esc(val)}"></div>`;
            }
            if (f.type === 'email') {
                return `<div class="if-row"><label>${f.l} :</label><input id="mf-${f.k}" type="email" value="${IF.esc(val)}" placeholder="example@email.com" autocomplete="off"></div>`;
            }
            if (f.type === 'yesno') {
                const txt = state.selOutstation ? 'Yes (Bill+Slip)' : 'No (Local)';
                return `<div class="if-row"><label>${f.l} :</label><input id="mf-${f.k}" type="text" value="${IF.esc(txt)}" readonly style="cursor:pointer;" placeholder="Side List se chunein..."></div>`;
            }
            if (f.type === 'jwgroup') {
                const gObj = groups.find((g) => g.key === state.selGroupKey) || groups[0] || { label: 'Cutting' };
                return `<div class="if-row"><label>${f.l} :</label><input id="mf-${f.k}" type="text" value="${IF.esc(gObj.label)}" placeholder="Side List se Work Group chunein..." autocomplete="off"></div>`;
            }
            return `<div class="if-row"><label>${f.l}${f.req ? ' *' : ''} :</label><input id="mf-${f.k}" type="text" value="${IF.esc(val)}" placeholder="${IF.esc(f.l)} likhein..." autocomplete="off"></div>`;
        }).join('');

        const headL = `
            <h2>${isEdit ? 'Alter' : 'Create'} ${IF.esc(m.label)}</h2>
            <button type="button" class="if-tab" onclick="IF.msSwitchToAlterList()">📋 List of ${IF.esc(m.label)} (${state.rows.length})</button>
        `;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:10px 14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;">
                <strong style="color:var(--if-primary);">${isEdit ? `Editing: ${IF.esc(recName(activeRec))}` : `New ${IF.esc(m.label)} Entry`}</strong>
                <small style="color:var(--if-muted);">${IF.esc(m.meta)}</small>
            </div>

            ${fieldsHTML}

            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:16px; flex-wrap:wrap;">
                <div>
                    ${isEdit ? `<button type="button" class="if-btn-del" onclick="IF.masterDelete('${IF.esc(state.editId)}')">🗑️ Delete</button>` : ''}
                </div>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn" onclick="IF.handleEsc()">Cancel [Esc]</button>
                    <button type="button" class="if-btn-gold" onclick="IF.askMasterSave()">💾 ${isEdit ? 'Update' : 'Save'} [Ctrl+Enter]</button>
                </div>
            </div>

            <div class="if-accept" id="if-accept-box">
                <strong id="if-accept-msg">${isEdit ? `Update ${IF.esc(m.label)}?` : `Save ${IF.esc(m.label)}?`}</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            </div>
        `;

        IF.renderShell(headL, left, '[Enter] Agla Box · [Shift+Enter] Pichhla · [↑↓] Side List · [Ctrl+Enter] Save · [Esc] Back');

        const focusOrder = m.fields.map((f) => `mf-${f.k}`);
        const nameFieldId = `mf-${m.fields[0].k}`;

        const sideBindings = {};

        sideBindings[nameFieldId] = {
            title: `Existing ${m.label} (${state.rows.length})`,
            noAutoHighlight: true,
            getItems: (q) => {
                const ql = (q || '').trim().toLowerCase();
                return state.rows
                    .filter((r) => !ql || `${recName(r)} ${recSub(r, m.key)}`.toLowerCase().includes(ql))
                    .slice(0, 60)
                    .map((r) => ({
                        id: recId(r),
                        label: recName(r),
                        meta: recSub(r, m.key),
                        rec: r
                    }));
            },
            onPick: (it) => {
                if (IF.sideNavigated && it.id) {
                    state.editId = it.id;
                    IF.toast(`✏️ [${it.label}] Alter ke liye load hua`);
                    renderMasterForm();
                } else {
                    IF.moveFocus(nameFieldId, 1);
                }
            }
        };

        if (m.key === 'if_jobwork_workers') {
            sideBindings['mf-type'] = {
                title: `List of Work Groups (${groups.length})`,
                getItems: (q) => {
                    const ql = (q || '').trim().toLowerCase();
                    return groups
                        .filter((g) => !ql || g.label.toLowerCase().includes(ql))
                        .map((g) => ({
                            key: g.key,
                            label: g.label,
                            meta: g.outstation ? 'Bill + Slip' : 'JobWork',
                            active: g.key === state.selGroupKey
                        }));
                },
                onPick: (it) => {
                    state.selGroupKey = it.key;
                    const el = document.getElementById('mf-type');
                    if (el) el.value = it.label;
                    IF.focusField('mf-mobile');
                }
            };
        }

        if (m.key === 'if_jobwork_groups') {
            sideBindings['mf-outstation'] = {
                title: 'Outstation Bill + Packing Slip?',
                getItems: () => [
                    { val: false, label: 'No (Local JobWork)', meta: 'Standard', active: !state.selOutstation },
                    { val: true, label: 'Yes (Outstation Bill + Slip)', meta: 'Transport / LR', active: state.selOutstation }
                ],
                onPick: (it) => {
                    state.selOutstation = Boolean(it.val);
                    const el = document.getElementById('mf-outstation');
                    if (el) el.value = state.selOutstation ? 'Yes (Bill+Slip)' : 'No (Local)';
                    IF.askMasterSave();
                }
            };
        }

        const showDefaultSide = () => {
            IF.renderSide(`Existing ${m.label}`, `${state.rows.length} Saved`, state.rows.slice(0, 40).map((r) => ({
                label: recName(r),
                meta: recSub(r, m.key)
            })), false);
        };

        IF.bindFormControls({
            focusOrder,
            sideBindings,
            defaultSide: showDefaultSide,
            onFinishForm: () => IF.askMasterSave()
        });

        showDefaultSide();
        IF.focusField(nameFieldId);
    }

    IF.msSwitchToAlterList = () => {
        state.editId = null;
        state.fromAlterList = false;
        state.mode = 'alter';
        state.search = '';
        state.page = 1;
        state.navIdx = 0;
        renderAlterList();
    };

    /* ========================================================================
       6. VALIDATE, SAVE & DELETE WITH GUARDS
    ======================================================================== */
    IF.askMasterSave = () => {
        if (state.isSaving) return;
        const m = MASTERS.find((x) => x.key === state.masterKey);
        if (!m) return;

        const firstField = m.fields[0];
        const firstVal = (document.getElementById(`mf-${firstField.k}`)?.value || '').trim();
        if (!firstVal) {
            IF.toast(`⚠️ ${firstField.l} zaroori hai!`);
            IF.focusField(`mf-${firstField.k}`);
            return;
        }

        const isEdit = state.editId !== null;
        IF.askAccept(
            () => IF.masterSave(),
            () => IF.focusField(`mf-${firstField.k}`),
            isEdit ? `Update ${m.label} [${firstVal}]?` : `Save ${m.label} [${firstVal}]?`
        );
    };

    IF.masterSave = async () => {
        if (state.isSaving) return;
        const m = MASTERS.find((x) => x.key === state.masterKey);
        if (!m) return;

        state.isSaving = true;
        try {
            const rec = {};
            m.fields.forEach((f) => {
                const el = document.getElementById(`mf-${f.k}`);
                if (!el) return;
                if (f.type === 'yesno') {
                    rec[f.k] = state.selOutstation;
                } else if (f.type === 'jwgroup') {
                    const groups = getGroupsSync();
                    const typed = (el.value || '').trim().toLowerCase();
                    const matched = groups.find((g) => g.key === state.selGroupKey || g.label.toLowerCase() === typed);
                    rec[f.k] = matched ? matched.key : state.selGroupKey;
                } else {
                    const raw = (el.value || '').trim();
                    rec[f.k] = f.upper ? raw.toUpperCase() : raw;
                }
            });

            if (m.key === 'if_jobwork_groups') {
                if (!rec.label) {
                    IF.toast('⚠️ Group Name zaroori hai!');
                    return IF.focusField('mf-label');
                }
                if (state.editId !== null) {
                    rec.key = String(state.editId);
                } else {
                    const slug = rec.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                    if (!slug || slug === 'all' || slug === 'kariger') {
                        IF.toast('⚠️ Yeh group naam reserve hai!');
                        return IF.focusField('mf-label');
                    }
                    if (state.rows.some((x) => x.key === slug)) {
                        IF.toast(`⚠️ Group [${rec.label}] pehle se maujood hai!`);
                        return IF.focusField('mf-label');
                    }
                    rec.key = slug;
                }
            } else {
                if (!rec.name) {
                    IF.toast('⚠️ Name zaroori hai!');
                    return IF.focusField('mf-name');
                }
                const dup = state.rows.find((x) =>
                    recName(x).toUpperCase() === rec.name.toUpperCase() &&
                    recId(x) !== String(state.editId || '')
                );
                if (dup) {
                    IF.toast(`⚠️ [${rec.name}] pehle se saved hai!`);
                    return IF.focusField('mf-name');
                }

                if (state.editId !== null) {
                    rec.id = String(state.editId);
                } else {
                    const prefix = m.key === 'if_jobwork_workers' ? 'jw' : 'rec';
                    rec.id = IF.genId(prefix);
                }
            }

            let rows = [...state.rows];
            const isEdit = state.editId !== null;
            if (isEdit) {
                const idx = rows.findIndex((x) => recId(x) === String(state.editId));
                if (idx >= 0) rows[idx] = { ...rows[idx], ...rec };
                else rows.push(rec);
            } else {
                rows.push(rec);
            }

            await IFDB.set(state.masterKey, rows);
            state.rows = rows;
            IF.toast(isEdit ? `✅ [${recName(rec)}] Update Ho Gaya!` : `✅ [${recName(rec)}] Save Ho Gaya!`);

            if (isEdit && state.fromAlterList) {
                state.editId = null;
                state.fromAlterList = false;
                renderAlterList();
            } else {
                state.editId = null;
                renderMasterForm();
            }
        } finally {
            state.isSaving = false;
        }
    };

    IF.msQuickDelete = (id) => {
        const target = state.rows.find((x) => recId(x) === String(id));
        if (!target) return;
        IF.masterDelete(id, true);
    };

    IF.masterDelete = (id, stayOnList = false) => {
        const target = state.rows.find((x) => recId(x) === String(id));
        if (!target) return;

        if (state.masterKey === 'if_jobwork_groups') {
            const workers = Array.isArray(window.__IFDB_CACHE?.if_jobwork_workers) ? window.__IFDB_CACHE.if_jobwork_workers : [];
            const usedCnt = workers.filter((w) => String(w?.type || '').toLowerCase() === String(id).toLowerCase()).length;
            if (usedCnt > 0) {
                IF.toast(`⚠️ Is group me ${usedCnt} workers hain! Pehle unhe shift/delete karein.`);
                return;
            }
        }

        IF.askAccept(
            async () => {
                const rows = state.rows.filter((x) => recId(x) !== String(id));
                await IFDB.set(state.masterKey, rows);
                state.rows = rows;
                state.editId = null;
                IF.toast(`🗑️ [${recName(target)}] Delete Ho Gaya!`);
                if (stayOnList || state.fromAlterList || state.mode === 'alter') {
                    state.fromAlterList = false;
                    renderAlterList();
                } else {
                    renderMasterForm();
                }
            },
            () => {
                if (stayOnList) IF.focusField('ms-alt-q');
            },
            `🗑️ [${recName(target)}] ko delete karein?`
        );
    };
})();
