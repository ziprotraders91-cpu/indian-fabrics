(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;
    const IMG_STORE_KEY = 'if_design_images';

    const s = {
        view: 'choice', // 'choice' | 'form' | 'register'
        choiceIdx: 0,
        fromRegister: false,
        externalBack: null,
        editOrderId: '',
        editItemIdx: -1,
        selPartyId: '',
        selFirmId: '',
        batch: [],
        designImages: {},
        pendingEntryPhoto: '',
        photoUploadTarget: 'entry', // 'entry' | number (row index)
        isSaving: false,
        lastSaveTime: 0,
        isDeleting: false,
        regSearch: '',
        regPage: 1,
        regNav: 0,
        repStatus: 'Pending',
        repStep: 'parties',
        repPartyId: '',
        repSearch: '',
        repOrdSearch: '',
        repPage: 1,
        repNav: 0
    };

    function getFirmEmail(f) {
        if (!f || typeof f !== 'object') return '';
        return String(f.email || f.emailId || f.mail || '').trim();
    }

    function normImgKey(name) {
        return DK().norm(name || '');
    }

    async function loadDesignImages() {
        try {
            const raw = await IFDB.get(IMG_STORE_KEY);
            s.designImages = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? { ...raw } : {};
        } catch (err) {
            console.error('[order:loadDesignImages]', err);
            s.designImages = {};
        }
    }

    async function saveDesignImage(designName, dataUrl) {
        const key = normImgKey(designName);
        if (!key) return;
        if (dataUrl) s.designImages[key] = dataUrl;
        else delete s.designImages[key];
        try {
            await IFDB.set(IMG_STORE_KEY, { ...s.designImages });
        } catch (err) {
            console.error('[order:saveDesignImage]', err);
            IF.toast('⚠️ Photo save karne me error aaya');
        }
    }

    function getItemPhoto(item) {
        if (!item) return '';
        const key = normImgKey(item.name);
        return (key && s.designImages[key]) ? s.designImages[key] : (item.photo || '');
    }

    function compressImageFile(file, maxSize = 620, quality = 0.72) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const img = new Image();
                img.onload = () => {
                    let w = img.width, h = img.height;
                    if (w > maxSize || h > maxSize) {
                        if (w >= h) { h = Math.round((h * maxSize) / w); w = maxSize; }
                        else { w = Math.round((w * maxSize) / h); h = maxSize; }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', quality));
                };
                img.onerror = () => reject(new Error('Photo read nahi ho payi'));
                img.src = ev.target.result;
            };
            reader.onerror = () => reject(new Error('File read fail'));
            reader.readAsDataURL(file);
        });
    }

    function ensurePhotoModalAndPickers() {
        if (!document.getElementById('of-cam-picker')) {
            const cam = document.createElement('input');
            cam.id = 'of-cam-picker';
            cam.type = 'file';
            cam.accept = 'image/*';
            cam.setAttribute('capture', 'environment');
            cam.style.display = 'none';
            cam.addEventListener('change', handlePhotoPicked);
            document.body.appendChild(cam);
        }
        if (!document.getElementById('of-file-picker')) {
            const gal = document.createElement('input');
            gal.id = 'of-file-picker';
            gal.type = 'file';
            gal.accept = 'image/*';
            gal.style.display = 'none';
            gal.addEventListener('change', handlePhotoPicked);
            document.body.appendChild(gal);
        }
        if (!document.getElementById('of-photo-modal')) {
            const modal = document.createElement('div');
            modal.id = 'of-photo-modal';
            modal.className = 'if-ord-pmodal';
            modal.innerHTML = `
                <div class="if-ord-pcard">
                    <h3 id="of-pm-title">Saree Photo</h3>
                    <small>Camera se click karein ya Gallery se upload karein</small>
                    <div id="of-pm-prev" style="margin-bottom:10px; display:none;">
                        <img id="of-pm-img" src="" alt="Preview" style="max-width:100%; max-height:170px; border-radius:8px; border:1.5px solid var(--if-gold); object-fit:contain;">
                    </div>
                    <div class="if-ord-pbtns">
                        <button type="button" class="if-btn-gold" onclick="IF.ofTriggerPhotoInput('of-cam-picker')">📸 Camera se Click Karein</button>
                        <button type="button" class="if-btn" onclick="IF.ofTriggerPhotoInput('of-file-picker')">🖼️ Gallery / File se Upload Karein</button>
                        <button type="button" id="of-pm-del" class="if-btn-del" style="display:none;" onclick="IF.ofRemoveTargetPhoto()">🗑️ Photo Hatayein</button>
                        <button type="button" class="if-btn" style="background:#fff;" onclick="IF.ofClosePhotoChoice()">✕ Cancel [Esc]</button>
                    </div>
                </div>
            `;
            modal.addEventListener('click', (e) => { if (e.target === modal) IF.ofClosePhotoChoice(); });
            document.body.appendChild(modal);
        }
    }

    async function handlePhotoPicked(e) {
        const inp = e.target;
        const file = inp?.files?.[0];
        IF.ofClosePhotoChoice();
        if (!file) return;
        try {
            const dataUrl = await compressImageFile(file);
            if (s.photoUploadTarget === 'entry') {
                s.pendingEntryPhoto = dataUrl;
                const nm = normImgKey(document.getElementById('of-cur-name')?.value || '');
                if (nm) await saveDesignImage(nm, dataUrl);
                syncEntryPhotoBtn();
                IF.toast('📷 Photo ready!');
            } else if (typeof s.photoUploadTarget === 'number' && s.batch[s.photoUploadTarget]) {
                const item = s.batch[s.photoUploadTarget];
                await saveDesignImage(item.name, dataUrl);
                renderBatchTable();
                IF.toast(`📷 [${item.name}] par photo lag gayi!`);
            }
        } catch (err) {
            console.error('[order:photo]', err);
            IF.toast(`⚠️ ${err?.message || 'Photo error'}`);
        } finally {
            if (inp) inp.value = '';
        }
    }

    IF.ofOpenPhotoChoice = (target) => {
        ensurePhotoModalAndPickers();
        s.photoUploadTarget = target;
        const modal = document.getElementById('of-photo-modal');
        const title = document.getElementById('of-pm-title');
        const prevWrap = document.getElementById('of-pm-prev');
        const prevImg = document.getElementById('of-pm-img');
        const delBtn = document.getElementById('of-pm-del');
        if (!modal) return;

        let curImg = '';
        if (target === 'entry') {
            const nm = (document.getElementById('of-cur-name')?.value || '').trim();
            title.textContent = nm ? `Photo: ${nm}` : 'Saree Photo (Entry)';
            curImg = s.pendingEntryPhoto || (nm ? (s.designImages[normImgKey(nm)] || '') : '');
        } else if (typeof target === 'number' && s.batch[target]) {
            title.textContent = `Photo: ${s.batch[target].name}`;
            curImg = getItemPhoto(s.batch[target]);
        }

        if (curImg) {
            prevImg.src = curImg;
            prevWrap.style.display = '';
            delBtn.style.display = '';
        } else {
            prevImg.src = '';
            prevWrap.style.display = 'none';
            delBtn.style.display = 'none';
        }
        modal.style.display = 'flex';
    };

    IF.ofClosePhotoChoice = () => {
        const modal = document.getElementById('of-photo-modal');
        if (modal) modal.style.display = 'none';
    };

    IF.ofTriggerPhotoInput = (id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.value = '';
        el.click();
    };

    IF.ofRemoveTargetPhoto = async () => {
        if (s.photoUploadTarget === 'entry') {
            s.pendingEntryPhoto = '';
            const nm = normImgKey(document.getElementById('of-cur-name')?.value || '');
            if (nm && s.designImages[nm]) await saveDesignImage(nm, '');
            syncEntryPhotoBtn();
        } else if (typeof s.photoUploadTarget === 'number' && s.batch[s.photoUploadTarget]) {
            const item = s.batch[s.photoUploadTarget];
            delete item.photo;
            await saveDesignImage(item.name, '');
            renderBatchTable();
        }
        IF.ofClosePhotoChoice();
        IF.toast('🗑️ Photo hata di gayi');
    };

    function getEffectiveBillingQty(it) {
        const q = IF.num(it?.qty);
        const u = String(it?.unit || 'Pcs').trim() || 'Pcs';
        const ppu = Math.round(IF.num(it?.pcsPerUnit));
        return ((u === 'Set' || u === 'Bale') && ppu > 0) ? (q * ppu) : q;
    }

    function parseDiscAmt(raw, baseAmt, qty = 1, perUnit = false) {
        const str = String(raw ?? '').trim();
        if (!str || baseAmt <= 0) return 0;
        const n = IF.num(str.replace(/[%₹rs]/gi, ''));
        if (n <= 0) return 0;
        if (str.includes('%')) return Math.min(baseAmt, (baseAmt * n) / 100);
        const flat = perUnit ? (n * Math.max(1, IF.num(qty))) : n;
        return Math.min(baseAmt, flat);
    }

    function formatItemQtyHTML(r) {
        const u = String(r.unit || 'Pcs').trim() || 'Pcs';
        const q = IF.num(r.qty);
        const ppu = Math.round(IF.num(r.pcsPerUnit));
        if ((u === 'Set' || u === 'Bale') && ppu > 0) {
            return `<strong>${q} ${IF.esc(u)}</strong><br><small style="color:var(--if-muted);">1×${ppu} = ${q * ppu} Pcs</small>`;
        }
        return `<strong>${q} ${IF.esc(u)}</strong>`;
    }

    function formatItemQtyText(r) {
        const u = String(r.unit || 'Pcs').trim() || 'Pcs';
        const q = IF.num(r.qty);
        const ppu = Math.round(IF.num(r.pcsPerUnit));
        if ((u === 'Set' || u === 'Bale') && ppu > 0) {
            return `${q} ${u} (${ppu} Pc/${u} = ${q * ppu} Pcs)`;
        }
        return `${q} ${u}`;
    }

    function calcOrderTotals(items = [], billDiscRaw = '', manualTotalRate = '') {
        let gross = 0;
        let itemDiscTotal = 0;
        let extraPcsFromSets = 0;
        let hasSetBalePcs = false;
        const unitMap = new Map();

        (items || []).forEach((it) => {
            const q = IF.num(it.qty);
            const r = IF.num(it.rate);
            const u = String(it.unit || 'Pcs').trim() || 'Pcs';
            const ppu = Math.round(IF.num(it.pcsPerUnit));
            unitMap.set(u, (unitMap.get(u) || 0) + q);

            if ((u === 'Set' || u === 'Bale') && ppu > 0) {
                extraPcsFromSets += q * ppu;
                hasSetBalePcs = true;
            } else if (u === 'Pcs') {
                extraPcsFromSets += q;
            }

            const effQ = getEffectiveBillingQty(it);
            const lineGross = effQ * r;
            const lineDisc = parseDiscAmt(it.disc, lineGross, effQ, true);
            gross += lineGross;
            itemDiscTotal += lineDisc;
        });

        const subTotal = Math.max(0, gross - itemDiscTotal);
        const billDiscAmt = parseDiscAmt(billDiscRaw, subTotal, 1, false);
        const calcNet = Math.max(0, subTotal - billDiscAmt);
        const manualNum = IF.num(manualTotalRate);
        const netTotal = manualNum > 0 ? manualNum : calcNet;
        const unitBase = Array.from(unitMap.entries()).map(([u, q]) => `${q} ${u}`).join(' · ') || '0 Pcs';
        const unitSummary = hasSetBalePcs ? `${unitBase} (Total ${extraPcsFromSets} Pcs)` : unitBase;

        return { gross, itemDiscTotal, subTotal, billDiscAmt, netTotal, manualNum, unitSummary };
    }

    function setWideMode(on) {
        const main = document.getElementById('if-main');
        if (main) main.classList.toggle('if-ord-wide', Boolean(on));
    }

    function ensureOrderStyles() {
        const existing = document.getElementById('if-ord-styles');
        const cssText = `
            #if-main.if-ord-wide { max-width: 99vw; padding: 12px 10px; }
            #if-main.if-ord-wide .if-card { max-width: 1480px; }
            #if-main.if-ord-wide .if-body { grid-template-columns: 1fr 245px; gap: 12px; padding: 12px 14px; }
            .if-ord-book { border: 2px solid var(--if-primary); border-radius: 10px; background: #fff; overflow: hidden; }
            .if-ord-hdr { background: var(--if-cream); border-bottom: 2px solid var(--if-primary); padding: 10px 14px; display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
            .if-ord-grid { display: grid; grid-template-columns: 1fr 205px; }
            .if-ord-main { border-right: 1.5px solid var(--if-primary); display: flex; flex-direction: column; min-width: 0; }
            .if-ord-ms { padding: 7px 10px; border-bottom: 1.5px solid var(--if-primary); display: flex; align-items: center; gap: 8px; background: #fffdfb; }
            .if-ord-ms input { flex: 1; border: none; border-bottom: 1.5px dashed var(--if-primary); border-radius: 0; font-size: 13.5px; font-weight: 800; background: transparent; padding: 4px; }
            .if-ord-entry { padding: 8px; background: var(--if-cream); border-bottom: 1.5px solid var(--if-primary); display: grid; grid-template-columns: 1.15fr 66px 0.58fr 0.54fr 0.58fr 0.85fr 1.18fr auto; gap: 6px; align-items: end; }
            .if-ord-entry.has-pcs { grid-template-columns: 1.05fr 64px 0.54fr 0.6fr 0.5fr 0.54fr 0.8fr 1.1fr auto; }
            .if-ord-entry label { display: block; font-size: 10px; font-weight: 800; color: var(--if-primary); margin-bottom: 2px; white-space: nowrap; }
            .if-ord-entry input, .if-ord-entry select { width: 100%; padding: 6px 7px; font-size: 12px; }
            .if-ord-entry input[type=number]::-webkit-inner-spin-button,
            .if-ord-entry input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
            .if-ord-entry input[type=number] { -moz-appearance: textfield; }
            .if-ord-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
            .if-ord-tbl th { background: var(--if-cream); color: var(--if-primary); border-bottom: 1.5px solid var(--if-primary); border-right: 1px solid rgba(176,138,93,0.4); padding: 6px; font-weight: 800; text-align: left; }
            .if-ord-tbl td { border-bottom: 1px solid var(--if-border); border-right: 1px solid var(--if-border); padding: 5px 6px; vertical-align: middle; }
            .if-ord-tbl tr.editing { background: var(--if-gold-bg); }
            .if-ord-thumb { width: 34px; height: 34px; object-fit: cover; border-radius: 5px; border: 1px solid var(--if-gold); cursor: pointer; display: block; }
            .if-ord-pbtn { padding: 6px 8px; font-size: 12px; border: 1px solid var(--if-gold); background: #fff; border-radius: 7px; cursor: pointer; font-weight: 800; }
            .if-ord-pbtn.has-img { background: #dcfce7; border-color: #16a34a; color: #166534; }
            .if-ord-side { background: #fffdfb; display: flex; flex-direction: column; }
            .if-ord-box { border-bottom: 1px solid rgba(176,138,93,0.45); padding: 5px 8px; }
            .if-ord-box label { display: block; font-size: 10.5px; font-weight: 800; color: var(--if-primary); margin-bottom: 2px; }
            .if-ord-box input { width: 100%; padding: 5px 7px; font-size: 12px; border-radius: 5px; }
            .if-ord-2 { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 1px solid rgba(176,138,93,0.45); }
            .if-ord-2 > div { padding: 5px 8px; }
            .if-ord-2 > div:first-child { border-right: 1px solid rgba(176,138,93,0.45); }
            .if-ord-2 label { display: block; font-size: 10.5px; font-weight: 800; color: var(--if-primary); margin-bottom: 2px; }
            .if-ord-2 input { width: 100%; padding: 5px 6px; font-size: 12px; border-radius: 5px; }
            .if-ord-pmodal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.55); z-index: 9999; align-items: center; justify-content: center; padding: 16px; }
            .if-ord-pcard { background: #fff; border: 2px solid var(--if-primary); border-radius: 14px; padding: 18px; max-width: 340px; width: 100%; box-shadow: 0 14px 36px rgba(0,0,0,0.28); text-align: center; }
            .if-ord-pcard h3 { margin: 0 0 4px; color: var(--if-primary); font-size: 16px; }
            .if-ord-pcard small { display: block; color: var(--if-muted); margin-bottom: 12px; }
            .if-ord-pbtns { display: flex; flex-direction: column; gap: 8px; }
            .if-ord-pbtns button { width: 100%; padding: 10px 12px; font-size: 13px; }
            @media (max-width: 960px) {
                .if-ord-grid { grid-template-columns: 1fr; }
                .if-ord-main { border-right: none; border-bottom: 1.5px solid var(--if-primary); }
                .if-ord-entry, .if-ord-entry.has-pcs { grid-template-columns: repeat(2, 1fr); }
            }
        `;
        if (existing) { existing.textContent = cssText; return; }
        const st = document.createElement('style');
        st.id = 'if-ord-styles';
        st.textContent = cssText;
        document.head.appendChild(st);
    }

    function getNextOrderNo() {
        const orders = DK().getSync(DK().KEYS.ORDERS);
        if (!orders.length) return '1';
        const last = orders[orders.length - 1];
        const m = String(last?.no || '').match(/^(.*?)(\d+)$/);
        return m ? `${m[1]}${parseInt(m[2], 10) + 1}` : '';
    }

    function bindEsc() {
        IF.onEsc = () => {
            const pm = document.getElementById('of-photo-modal');
            if (pm && pm.style.display === 'flex') {
                IF.ofClosePhotoChoice();
                return;
            }
            if (s.view === 'form') {
                if (s.editItemIdx >= 0) {
                    IF.ofCancelItemEdit();
                    return;
                }
                setWideMode(false);
                if (typeof s.externalBack === 'function') {
                    const cb = s.externalBack;
                    s.externalBack = null;
                    s.editOrderId = '';
                    cb();
                    return;
                }
                s.view = s.fromRegister ? 'register' : 'choice';
                s.editOrderId = '';
                s.fromRegister = false;
                render();
            } else if (s.view === 'register') {
                setWideMode(false);
                s.view = 'choice';
                render();
            } else {
                setWideMode(false);
                IF.openGateway();
            }
        };
    }

    IF.openOrderForm = async (ordId = '', opts = {}) => {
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
                s.view = 'form';
                s.fromRegister = Boolean(opts.fromReg);
                s.editOrderId = ord.id;
                s.selFirmId = ord.firmId || '';
                s.selPartyId = ord.partyId || '';
                s.batch = (ord.items || []).map((x) => ({ unit: 'Pcs', pcsPerUnit: '', disc: '', ...x }));
                render('of-cur-name', ord);
                return;
            }
        }

        s.view = 'choice';
        s.choiceIdx = 0;
        s.fromRegister = false;
        s.editOrderId = '';
        s.selFirmId = '';
        s.selPartyId = '';
        s.batch = [];
        s.regSearch = '';
        s.regPage = 1;
        s.regNav = 0;
        render();
    };

    IF.openOrderEdit = (ordId, onBack = null) => IF.openOrderForm(ordId, { onBack });
    IF.ofEditFromReg = (ordId) => IF.openOrderForm(ordId, { fromReg: true });

    IF.ofOpenChoice = (idx) => {
        s.choiceIdx = idx;
        s.fromRegister = false;
        s.externalBack = null;
        s.editOrderId = '';
        s.editItemIdx = -1;
        s.pendingEntryPhoto = '';
        if (idx === 0) {
            s.view = 'form';
            s.selFirmId = '';
            s.selPartyId = '';
            s.batch = [];
            render('of-firm', null);
        } else {
            s.view = 'register';
            s.regPage = 1;
            s.regNav = 0;
            render();
        }
    };

    IF.ofBackToChoice = () => {
        s.view = 'choice';
        s.editOrderId = '';
        s.editItemIdx = -1;
        s.pendingEntryPhoto = '';
        s.fromRegister = false;
        s.externalBack = null;
        render();
    };

    window.dkOfRegPage = (p) => { s.regPage = p; s.regNav = 0; render(); };

    /* ========================================================================
       1. CHOICE MENU
    ======================================================================== */
    function renderChoiceScreen() {
        setWideMode(false);
        const orders = DK().getSync(DK().KEYS.ORDERS);
        const pendCnt = orders.filter((o) => o.status !== 'Complete').length;
        const compCnt = orders.filter((o) => o.status === 'Complete').length;

        const left = `
            <div style="background:var(--if-cream); border:1px solid var(--if-gold); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <strong style="font-size:15px; color:var(--if-primary);">📝 Order Form Menu</strong>
                <div style="font-size:12px; color:var(--if-muted); margin-top:2px;">
                    Fast Order lein (Sticky Unit + Saree Photos + Normal/Photo A4 Print) ya Order Register dekhein
                </div>
            </div>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 0 ? 'active' : ''}" onclick="IF.ofOpenChoice(0)">
                <span>📝 <span class="if-gw-key">O</span>rder Form (New Batch Entry)</span>
                <span class="if-cnt-pill">${pendCnt} Pend</span>
            </button>
            <button type="button" class="if-choice-btn ${s.choiceIdx === 1 ? 'active' : ''}" onclick="IF.ofOpenChoice(1)">
                <span>📋 Order <span class="if-gw-key">R</span>egister (All Saved Orders)</span>
                <span class="if-cnt-pill">${orders.length}</span>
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
                getIdx: () => s.choiceIdx,
                setIdx: (i) => { s.choiceIdx = i; },
                onEnter: (i) => IF.ofOpenChoice(i),
                onKey: (k) => {
                    if (k === 'o') { IF.ofOpenChoice(0); return true; }
                    if (k === 'r') { IF.ofOpenChoice(1); return true; }
                    return false;
                }
            }
        });
        setTimeout(() => document.querySelectorAll('#if-left .if-choice-btn')[s.choiceIdx]?.focus(), 20);
    }

    /* ========================================================================
       2. ORDER REGISTER
    ======================================================================== */
    function renderRegisterScreen() {
        setWideMode(false);
        const orders = DK().getSync(DK().KEYS.ORDERS).slice().reverse();

        const getFiltered = () => {
            const q = s.regSearch.trim().toLowerCase();
            if (!q) return orders;
            return orders.filter((o) => {
                const prog = DK().getOrderProgress(o);
                return `${prog.searchText} ${o.status || ''} ${o.firmName || ''} ${o.firmEmail || ''}`.toLowerCase().includes(q);
            });
        };

        const showRegSide = (ord) => {
            if (!ord) return IF.renderSide('Order Register', '0', [], false);
            const prog = DK().getOrderProgress(ord);
            const tot = calcOrderTotals(ord.items, ord.billDisc, ord.totalRate);
            IF.renderSide(`Order #${ord.no}`, `${IF.fmtDate(ord.date)} · ${ord.status || 'Pending'}`, [
                { label: `Party: ${ord.partyName}`, meta: `Marka: ${ord.marka || '-'}`, active: true },
                ...(ord.showTotalInPrint && tot.netTotal > 0 ? [{ label: `Total Rate${ord.billDisc ? ` (Disc ${ord.billDisc})` : ''}`, meta: `₹${tot.netTotal.toFixed(0)}` }] : []),
                ...prog.items.map((x, idx) => {
                    const it = ord.items?.[idx] || {};
                    const u = it.unit || 'Pcs';
                    const ppu = Math.round(IF.num(it.pcsPerUnit));
                    const pTxt = ((u === 'Set' || u === 'Bale') && ppu > 0) ? ` (1×${ppu})` : '';
                    const hasPic = getItemPhoto(it) ? '📷 ' : '';
                    return { label: `${hasPic}${x.name}`, meta: `Gaya ${x.sent}/${x.ordered} ${u}${pTxt} · Baki ${x.baki}` };
                }),
                ...prog.challans.map((c) => ({
                    label: `🚚 Ch #${c.no} (${IF.fmtDate(c.date)})`,
                    meta: (c.items || []).map((ci) => `${ci.name}:${ci.qty}`).join(', ')
                }))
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
                    const prog = DK().getOrderProgress(o);
                    const isDone = o.status === 'Complete';
                    const badge = isDone
                        ? `<span style="background:#dcfce7;color:#15803d;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:800;">Complete</span>`
                        : `<span style="background:#fef2f2;color:#b91c1c;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:800;">Pending</span>`;
                    const itemsHTML = prog.items.map((x, idx) => {
                        const it = o.items?.[idx] || {};
                        const u = it.unit || 'Pcs';
                        const ppu = Math.round(IF.num(it.pcsPerUnit));
                        const pTag = ((u === 'Set' || u === 'Bale') && ppu > 0) ? ` (${ppu}/u = ${x.ordered * ppu} Pc)` : '';
                        const d = it.disc ? ` · Disc ${IF.esc(it.disc)}` : '';
                        return `<div><strong>${IF.esc(x.name)}</strong>: Ord <b>${x.ordered} ${IF.esc(u)}</b><small>${IF.esc(pTag)}</small> | <span style="color:#15803d;">Gaya ${x.sent}</span> | <span style="color:#b91c1c;">Baki ${x.baki}</span><small>${d}</small></div>`;
                    }).join('');
                    const chHTML = prog.challans.map((c) => `<div style="font-size:11px;color:var(--if-muted);margin-top:2px;">🚚 Ch #${IF.esc(c.no)} (${IF.fmtDate(c.date)})</div>`).join('');
                    const escId = IF.esc(o.id);
                    const canChallan = !isDone && typeof IF.loadOrderInChallan === 'function';

                    return `
                        <tr class="if-nav-row ${i === s.regNav ? 'active' : ''}" onclick="IF.ofEditFromReg('${escId}')">
                            <td><strong>#${IF.esc(o.no)}</strong><br><small>${IF.fmtDate(o.date)}</small><br>${badge}</td>
                            <td><strong>${IF.esc(o.partyName)}</strong><br><small>Marka: ${IF.esc(o.marka || '-')} · ${IF.esc(o.agent || '-')}</small>${o.billDisc ? `<br><small>Bill Disc: <b>${IF.esc(o.billDisc)}</b></small>` : ''}</td>
                            <td>${itemsHTML}${chHTML}</td>
                            <td style="white-space:nowrap; text-align:right;">
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofEditFromReg('${escId}')">✏️ Edit</button>
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${escId}','normal')">🖨️ A4</button>
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${escId}','photo')">🖼️ Photo</button>
                                <button type="button" class="if-btn-del" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofDeleteOrder('${escId}')">🗑️ Del</button>
                                ${canChallan ? `<button type="button" class="if-btn-gold" style="padding:3px 8px;font-size:11px;" onclick="event.stopPropagation(); IF.loadOrderInChallan('${IF.esc(o.partyId)}','${escId}')">Challan →</button>` : ''}
                            </td>
                        </tr>`;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--if-muted);">Koi saved order nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('of-reg-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkOfRegPage');
            showRegSide(pg.rows[s.regNav]);
        };

        const headL = `
            <h2>Order Register (${orders.length})</h2>
            <button type="button" class="if-tab" onclick="IF.ofOpenChoice(0)">+ New Order Form</button>
            <button type="button" class="if-btn" onclick="IF.ofBackToChoice()">← Menu</button>
        `;

        const left = `
            <div class="if-row"><label>🔍 Universal Search :</label><input id="of-reg-q" value="${IF.esc(s.regSearch)}" placeholder="Order #, Party, Marka, Design, Agent, Date, Challan #..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Order # / Status</th><th>Party / Marka</th><th>Items Hisab</th><th style="text-align:right;">Action</th></tr></thead><tbody id="of-reg-tb"></tbody></table></div>
            <div id="of-reg-pg"></div>
            <div class="if-accept" id="if-accept-box"><strong id="if-accept-msg">Delete Order?</strong><div style="display:flex;gap:8px;"><button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button><button type="button" class="if-btn" id="if-accept-no">No (N)</button></div></div>
        `;

        IF.renderShell(headL, left, '[↑ ↓] Row Chunein · [Enter] Edit Kholein · [/] Search · [Esc] Menu');
        drawRows();

        const qEl = document.getElementById('of-reg-q');
        if (qEl) { qEl.addEventListener('input', () => { s.regSearch = qEl.value; s.regPage = 1; s.regNav = 0; drawRows(); }); qEl.focus(); }

        IF.bindFormControls({
            listNav: {
                selector: '#of-reg-tb .if-nav-row', searchId: 'of-reg-q',
                getIdx: () => s.regNav, setIdx: (i) => { s.regNav = i; },
                onHighlight: (i) => showRegSide(IF.paginate(getFiltered(), s.regPage, 25).rows[i]),
                onEnter: (i) => { const row = IF.paginate(getFiltered(), s.regPage, 25).rows[i]; if (row) IF.ofEditFromReg(row.id); }
            }
        });
    }

    /* ========================================================================
       3. WIDE ORDER FORM (STICKY UNIT + CAMERA/GALLERY + PHOTO PRINT)
    ======================================================================== */
    function applyFirmToHeader(f) {
        const nameEl = document.getElementById('of-firm');
        const infoEl = document.getElementById('of-firm-info');
        const phEl = document.getElementById('of-firm-ph');
        const emEl = document.getElementById('of-firm-email');
        const forEl = document.getElementById('of-firm-for');
        if (nameEl) nameEl.value = f?.name || '';
        if (infoEl) infoEl.textContent = f ? `GSTIN: ${f.gst || '-'} · ${[f.address, f.city].filter(Boolean).join(', ')}` : 'Side List se Apni Firm chunein';
        if (phEl) phEl.textContent = f?.mob ? `Mob: ${f.mob}` : '';
        if (emEl) emEl.value = getFirmEmail(f);
        if (forEl) forEl.textContent = `For: ${f?.name || '-'}`;
    }

    function syncUnitPcsBox(clearPcsIfNormal = false) {
        const entryBar = document.getElementById('of-entry-bar');
        const unEl = document.getElementById('of-cur-unit');
        const pcsWrap = document.getElementById('of-cur-pcs-wrap');
        const pcsEl = document.getElementById('of-cur-pcs');
        const pcsLbl = document.getElementById('of-cur-pcs-lbl');
        if (!unEl || !pcsWrap || !pcsEl) return;

        const u = unEl.value;
        const isSetOrBale = (u === 'Set' || u === 'Bale');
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
        const btn = document.getElementById('of-cur-photo-btn');
        if (!btn) return;
        const nm = normImgKey(document.getElementById('of-cur-name')?.value || '');
        const has = Boolean(s.pendingEntryPhoto || (nm && s.designImages[nm]));
        btn.classList.toggle('has-img', has);
        btn.textContent = has ? '📷 ✓' : '📷';
    }

    function syncItemEditBtn() {
        const btn = document.getElementById('of-add-btn');
        const cBtn = document.getElementById('of-cancel-item-btn');
        if (btn) btn.textContent = s.editItemIdx >= 0 ? '✓ Update' : '+ Add';
        if (cBtn) cBtn.style.display = s.editItemIdx >= 0 ? '' : 'none';
    }

    function clearItemInputs(keepStickyUnit = true) {
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal('of-cur-name', '');
        setVal('of-cur-qty', '');
        if (!keepStickyUnit) {
            setVal('of-cur-unit', 'Pcs');
            setVal('of-cur-pcs', '');
        }
        setVal('of-cur-rate', '');
        setVal('of-cur-disc', '');
        setVal('of-cur-fold', '');
        setVal('of-cur-cancel', '');
        s.pendingEntryPhoto = '';
        syncUnitPcsBox(!keepStickyUnit);
        syncItemEditBtn();
        syncEntryPhotoBtn();
    }

    function renderBatchTable() {
        const tb = document.getElementById('of-items-tb');
        const totEl = document.getElementById('of-batch-tot');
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
            const rateNum = IF.num(r.rate);
            const effQ = getEffectiveBillingQty(r);
            const lineGross = effQ * rateNum;
            const lineNet = Math.max(0, lineGross - parseDiscAmt(r.disc, lineGross, effQ, true));
            const isEd = i === s.editItemIdx;
            const pic = getItemPhoto(r);
            const photoCell = pic
                ? `<img class="if-ord-thumb" src="${pic}" alt="" onclick="event.stopPropagation(); IF.ofOpenPhotoChoice(${i})" title="Camera/Gallery se photo badlein">`
                : `<button type="button" class="if-btn" style="padding:2px 7px;" onclick="event.stopPropagation(); IF.ofOpenPhotoChoice(${i})" title="Camera ya Gallery se photo lagayein">📷</button>`;
            return `
                <tr class="${isEd ? 'editing' : ''}" onclick="IF.ofEditRow(${i})" style="cursor:pointer;" title="Click to Edit Item">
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
        }).join('') : `<tr><td colspan="9" style="text-align:center; padding:12px; color:var(--if-muted);">Item → Unit (Sticky) → Qnty → Rate (Opt) → Disc → Fold → Cancel Colors (Photo baad me 📷 se bhi laga sakte hain)</td></tr>`;
    }

    IF.ofEditRow = (i) => {
        const r = s.batch[i];
        if (!r) return;
        s.editItemIdx = i;
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal('of-cur-name', r.name || '');
        setVal('of-cur-unit', r.unit || 'Pcs');
        setVal('of-cur-qty', r.qty || '');
        setVal('of-cur-pcs', r.pcsPerUnit || '');
        setVal('of-cur-rate', IF.num(r.rate) > 0 ? r.rate : '');
        setVal('of-cur-disc', r.disc || '');
        setVal('of-cur-fold', (r.fold && r.fold !== '-') ? r.fold : '');
        setVal('of-cur-cancel', (r.cancel && r.cancel !== '-') ? r.cancel : '');
        s.pendingEntryPhoto = getItemPhoto(r);
        syncUnitPcsBox(false);
        syncItemEditBtn();
        syncEntryPhotoBtn();
        renderBatchTable();
        IF.focusField('of-cur-name');
    };

    IF.ofCancelItemEdit = () => {
        s.editItemIdx = -1;
        clearItemInputs(true);
        renderBatchTable();
        IF.focusField('of-cur-name');
    };

    IF.ofAddBatchItem = async () => {
        const nmEl = document.getElementById('of-cur-name');
        const unEl = document.getElementById('of-cur-unit');
        const qtEl = document.getElementById('of-cur-qty');
        const pcEl = document.getElementById('of-cur-pcs');
        const rtEl = document.getElementById('of-cur-rate');
        const dsEl = document.getElementById('of-cur-disc');
        const flEl = document.getElementById('of-cur-fold');
        const cnEl = document.getElementById('of-cur-cancel');

        const name = DK().norm(nmEl?.value || '');
        const unit = String(unEl?.value || 'Pcs').trim() || 'Pcs';
        const qty = Math.round(IF.num(qtEl?.value));
        const pcsPerUnit = (unit === 'Set' || unit === 'Bale') && Math.round(IF.num(pcEl?.value)) > 0
            ? Math.round(IF.num(pcEl?.value))
            : '';
        if (!name) { IF.toast('⚠️ Item / Design naam bharein!'); return IF.focusField('of-cur-name'); }
        if (qty <= 0) { IF.toast('⚠️ Qnty (> 0) bharein!'); return IF.focusField('of-cur-qty'); }

        if (s.pendingEntryPhoto) {
            await saveDesignImage(name, s.pendingEntryPhoto);
        }

        const rateVal = Math.max(0, IF.num(rtEl?.value));
        const discVal = (dsEl?.value || '').trim();
        const sideFold = (document.getElementById('of-fold')?.value || '').trim();
        const foldVal = (flEl?.value || sideFold || '-').trim() || '-';
        const cancelVal = (cnEl?.value || '-').trim() || '-';
        const itemObj = { name, qty, unit, pcsPerUnit, rate: rateVal, disc: discVal, fold: foldVal, cancel: cancelVal };

        if (s.editItemIdx >= 0 && s.batch[s.editItemIdx]) {
            s.batch[s.editItemIdx] = itemObj;
            s.editItemIdx = -1;
            clearItemInputs(true);
            renderBatchTable();
            IF.toast(`✅ Updated: ${name} (${formatItemQtyText(itemObj)})`);
            return IF.focusField('of-cur-name');
        }

        const existing = s.batch.findIndex((b) =>
            b.name === name &&
            (b.unit || 'Pcs') === unit &&
            String(b.pcsPerUnit || '') === String(pcsPerUnit) &&
            b.fold === foldVal &&
            b.cancel === cancelVal &&
            (b.disc || '') === discVal
        );
        if (existing >= 0) {
            s.batch[existing].qty = IF.num(s.batch[existing].qty) + qty;
            if (rateVal > 0) s.batch[existing].rate = rateVal;
        } else {
            s.batch.push(itemObj);
        }

        clearItemInputs(true);
        renderBatchTable();
        IF.toast(`✅ Added: ${name} (${formatItemQtyText(itemObj)})`);
        IF.focusField('of-cur-name');
    };

    IF.ofDelRow = (i) => {
        if (s.editItemIdx === i) { s.editItemIdx = -1; clearItemInputs(true); }
        else if (s.editItemIdx > i) { s.editItemIdx -= 1; }
        s.batch.splice(i, 1);
        renderBatchTable();
        IF.focusField('of-cur-name');
    };

    function renderForm(focusId = 'of-firm', ord = null) {
        const firms = DK().getSync(DK().KEYS.FIRMS);
        const parties = DK().getSync(DK().KEYS.PARTIES);
        const orders = DK().getSync(DK().KEYS.ORDERS);
        const designOpts = DK().getSellableDesignOptions();
        const fObj = s.selFirmId ? (firms.find((x) => x.id === s.selFirmId) || {}) : {};
        const firmEmailVal = ord ? (ord.firmEmail ?? getFirmEmail(fObj)) : getFirmEmail(fObj);
        const nextNo = ord ? ord.no : getNextOrderNo();
        const showTotChecked = Boolean(ord?.showTotalInPrint);
        const firstUnit = ord?.items?.[0]?.unit || 'Pcs';
        const firstPcs = ord?.items?.[0]?.pcsPerUnit || '';

        const headL = `
            <h2>Order Form (${ord ? `Edit #${IF.esc(ord.no)}` : 'Wide Batch Mode'})</h2>
            <button type="button" class="if-tab" onclick="IF.ofOpenChoice(1)">📋 Order Register (${orders.length})</button>
            <button type="button" class="if-btn" onclick="IF.ofBackToChoice()">← Menu</button>
        `;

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
                        <div class="if-ord-ms">
                            <strong style="color:var(--if-primary);font-size:13px;">M/s.</strong>
                            <input id="of-party" value="${IF.esc(ord?.partyName || '')}" placeholder="Party naam likhein ya Side List se chunein..." autocomplete="off">
                        </div>
                        <div style="padding:5px 10px;border-bottom:1.5px solid var(--if-primary);display:grid;grid-template-columns:1.5fr 0.8fr;gap:8px;background:#fffdfb;">
                            <div style="display:flex;align-items:center;gap:5px;font-size:11.5px;">
                                <strong style="color:var(--if-primary);">Add:</strong>
                                <input id="of-party-addr" value="${IF.esc(ord?.partyAddress || '')}" placeholder="Party Address &amp; City" style="flex:1;border:none;border-bottom:1px dashed var(--if-gold);border-radius:0;font-size:11.5px;background:transparent;padding:3px;">
                            </div>
                            <div style="display:flex;align-items:center;gap:5px;font-size:11.5px;">
                                <strong style="color:var(--if-primary);">Mob:</strong>
                                <input id="of-party-mob" value="${IF.esc(ord?.partyMob || '')}" placeholder="Mobile No." style="flex:1;border:none;border-bottom:1px dashed var(--if-gold);border-radius:0;font-size:11.5px;background:transparent;padding:3px;">
                            </div>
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

                        <div style="max-height:240px;overflow-y:auto;">
                            <table class="if-ord-tbl">
                                <thead><tr><th style="width:32px;">S.No</th><th style="width:46px;">Photo</th><th>Particulars</th><th style="width:115px;">Qnty / Pcs</th><th style="width:64px;">Rate</th><th style="width:54px;">Disc</th><th style="width:88px;">Fold</th><th style="width:130px;">Cancel</th><th style="width:64px;">Edit/Del</th></tr></thead>
                                <tbody id="of-items-tb"></tbody>
                            </table>
                        </div>

                        <div style="margin-top:auto;padding:7px 10px;border-top:1.5px solid var(--if-primary);background:var(--if-cream);display:flex;justify-content:space-between;font-size:11.5px;color:var(--if-primary);flex-wrap:wrap;gap:6px;">
                            <strong id="of-batch-tot">Total: 0 Designs · 0 Pcs</strong>
                            <strong id="of-firm-for">For: ${IF.esc(ord?.firmName || fObj.name || '-')}</strong>
                        </div>
                    </div>

                    <div class="if-ord-side">
                        <div class="if-ord-2">
                            <div><label>No.</label><input id="of-no" value="${IF.esc(nextNo)}" placeholder="Order No."></div>
                            <div><label>Date</label><input id="of-date" type="date" value="${ord?.date || IF.today()}"></div>
                        </div>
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
            const val = IF.num(document.getElementById('of-tot-rate')?.value);
            const chk = document.getElementById('of-show-total');
            if (chk && val > 0) chk.checked = true;
            renderBatchTable();
        };

        IF.renderShell(headL, left, '[Enter] Agla Box · [Shift+Enter] Pichhla · [Ctrl+Enter] Save · [Esc] Back');
        setWideMode(true);
        syncUnitPcsBox(true);
        syncItemEditBtn();
        syncEntryPhotoBtn();
        renderBatchTable();

        document.getElementById('of-cur-unit')?.addEventListener('change', () => syncUnitPcsBox(true));
        document.getElementById('of-cur-name')?.addEventListener('input', syncEntryPhotoBtn);

        const batchIds = ['of-cur-name', 'of-cur-unit', 'of-cur-qty', 'of-cur-pcs', 'of-cur-rate', 'of-cur-disc', 'of-cur-fold', 'of-cur-cancel'];
        const focusOrder = [
            'of-firm', 'of-firm-email', 'of-party', 'of-party-addr', 'of-party-mob',
            ...batchIds,
            'of-no', 'of-date', 'of-tin', 'of-marka', 'of-tr', 'of-agent', 'of-pack', 'of-fold', 'of-disc', 'of-tot-rate', 'of-rem'
        ];

        IF.onCustomFieldEnter = (id) => {
            if (id === 'of-cur-qty') {
                const u = document.getElementById('of-cur-unit')?.value || 'Pcs';
                IF.focusField((u === 'Set' || u === 'Bale') ? 'of-cur-pcs' : 'of-cur-rate');
                return true;
            }
            if (id === 'of-cur-cancel') { IF.ofAddBatchItem(); return true; }
            return false;
        };

        IF.bindFormControls({
            focusOrder,
            sideBindings: {
                'of-firm': {
                    title: `List of Firms (${firms.length})`,
                    noAutoHighlight: firms.length === 0,
                    getItems: (q) => firms.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase()))
                        .map((f) => ({ id: f.id, label: f.name, meta: f.city || f.gst || getFirmEmail(f) || 'Firm', f })),
                    onPick: (it) => { s.selFirmId = it.id; applyFirmToHeader(it.f); IF.focusField('of-party'); }
                },
                'of-party': {
                    title: `List of Parties (${parties.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => parties.filter((x) => !q || `${x.name} ${x.city} ${x.marka} ${x.mob}`.toLowerCase().includes(q.toLowerCase()))
                        .slice(0, 60).map((x) => ({ id: x.id, label: x.name, meta: `${x.city || ''} · ${x.marka || ''}` })),
                    onPick: (it) => {
                        s.selPartyId = it.id;
                        const pr = parties.find((x) => x.id === it.id) || {};
                        document.getElementById('of-party').value = pr.name || '';
                        document.getElementById('of-party-addr').value = [pr.address, pr.city].filter(Boolean).join(', ');
                        document.getElementById('of-party-mob').value = pr.mob || '';
                        document.getElementById('of-tin').value = pr.gst || '';
                        document.getElementById('of-marka').value = pr.marka || '';
                        document.getElementById('of-tr').value = pr.transport || '';
                        document.getElementById('of-agent').value = pr.agent || '';
                        IF.focusField('of-cur-name');
                    }
                },
                'of-cur-name': {
                    title: `Designs List (${designOpts.length})`,
                    noAutoHighlight: true,
                    getItems: (q) => designOpts.filter((d) => !q || `${d.design} ${d.kariger}`.toLowerCase().includes(q.toLowerCase()))
                        .slice(0, 60).map((d) => ({
                            label: d.design,
                            meta: `${s.designImages[normImgKey(d.design)] ? '📷 · ' : ''}${d.finishedQty} Pc Fin${d.kariger ? ` · ${d.kariger}` : ''}`
                        })),
                    onPick: (it) => {
                        document.getElementById('of-cur-name').value = it.label;
                        syncEntryPhotoBtn();
                        IF.focusField('of-cur-unit');
                    },
                    onEmptyEnter: () => { if (s.batch.length) IF.focusField('of-no'); }
                },
                'of-pack': {
                    title: 'Packing Type',
                    getItems: (q) => ['Box', 'Paper', 'No Box'].filter((x) => !q || x.toLowerCase().includes(q.toLowerCase())).map((x) => ({ label: x, meta: 'Pack' })),
                    onPick: (it) => { document.getElementById('of-pack').value = it.label; IF.focusField('of-fold'); }
                },
                'of-fold': {
                    title: 'Fold Type',
                    noAutoHighlight: true,
                    getItems: (q) => ['Box Fold', 'Book Fold', 'Patti Fold', 'Roll Fold'].filter((x) => !q || x.toLowerCase().includes(q.toLowerCase())).map((x) => ({ label: x, meta: 'Fold' })),
                    onPick: (it) => { document.getElementById('of-fold').value = it.label; IF.focusField('of-disc'); }
                }
            },
            defaultSide: () => IF.renderSide('Batch Summary', `${s.batch.length} Items`, s.batch.map((r) => ({
                label: `${getItemPhoto(r) ? '📷 ' : ''}${r.name}`,
                meta: `${formatItemQtyText(r)}${IF.num(r.rate) > 0 ? ` · ₹${r.rate}` : ''}${r.disc ? ` (-${r.disc})` : ''}`
            })), false),
            onFinishForm: () => {
                const curId = document.activeElement?.id || '';
                if (batchIds.includes(curId)) {
                    if (!s.batch.length) { IF.toast('⚠️ Kam se kam 1 item +Add karein!'); return IF.focusField('of-cur-name'); }
                    const noEl = document.getElementById('of-no');
                    if (noEl && !noEl.value.trim()) { IF.toast('➡️ Order No. bharein'); return IF.focusField('of-no'); }
                    IF.focusField('of-tin');
                    IF.toast('➡️ GST / Marka / Disc check karke [Ctrl+Enter] se Save karein');
                } else {
                    IF.ofAskSave();
                }
            }
        });

        IF.focusField(focusId);
    }

    function render(focusId = 'of-firm', ord = null) {
        if (s.view === 'choice') return renderChoiceScreen();
        if (s.view === 'register') return renderRegisterScreen();
        return renderForm(focusId, ord);
    }

    /* ========================================================================
       4. SAVE, DELETE & DUAL A4 ORDER PRINT (NORMAL TABLE + 3/ROW PHOTO CARDS)
    ======================================================================== */
    IF.ofAskSave = () => {
        const partyTxt = (document.getElementById('of-party')?.value || '').trim();
        const ordNo = (document.getElementById('of-no')?.value || '').trim();
        if (!partyTxt) { IF.toast('⚠️ Party Name bharein!'); return IF.focusField('of-party'); }
        if (!ordNo) { IF.toast('⚠️ Order No. bharein!'); return IF.focusField('of-no'); }
        if (!s.batch.length) { IF.toast('⚠️ Kam se kam 1 item add karein!'); return IF.focusField('of-cur-name'); }
        if (s.isSaving) return IF.toast('⏳ Save chal raha hai...');

        IF.askAccept(
            () => IF.ofSaveOrder(),
            () => IF.focusField('of-rem'),
            s.editOrderId ? `Update Order #${ordNo}?` : `Save Order #${ordNo}?`
        );
    };

    IF.ofSaveOrder = async () => {
        if (s.isSaving) return;
        const now = Date.now();
        if (now - s.lastSaveTime < 1000) return IF.toast('⏳ 1 second baad try karein');

        const partyTxt = DK().norm(document.getElementById('of-party')?.value || '');
        const ordNo = (document.getElementById('of-no')?.value || '').trim();
        const ordDate = document.getElementById('of-date')?.value || IF.today();
        if (!partyTxt) { IF.toast('⚠️ Party Name bharein!'); return IF.focusField('of-party'); }
        if (!ordNo) { IF.toast('⚠️ Order No. bharein!'); return IF.focusField('of-no'); }
        if (!s.batch.length) { IF.toast('⚠️ 1 item add karein!'); return IF.focusField('of-cur-name'); }

        s.isSaving = true;
        s.lastSaveTime = now;
        try {
            const orders = DK().getSync(DK().KEYS.ORDERS).slice();
            const parties = DK().getSync(DK().KEYS.PARTIES);
            const matchedParty = parties.find((p) => (s.selPartyId && p.id === s.selPartyId) || DK().norm(p.name) === partyTxt);
            const finalPartyId = matchedParty ? matchedParty.id : partyTxt;

            const prevOrd = s.editOrderId ? orders.find((o) => o.id === s.editOrderId) : null;
            const isActualEdit = Boolean(prevOrd);
            const ordId = isActualEdit ? s.editOrderId : IF.genId('ord');

            if (!isActualEdit) {
                const dup = orders.find((o) => o.no === ordNo && o.partyId === finalPartyId && o.date === ordDate);
                if (dup) return IF.toast(`⚠️ Order #${ordNo} (${IF.fmtDate(ordDate)}) pehle se saved hai!`);
            }

            let finalStatus = 'Pending';
            if (isActualEdit && prevOrd) {
                const hasCh = DK().getSync(DK().KEYS.CHALLANS).some((c) => c.orderId === s.editOrderId);
                if (prevOrd.status === 'Complete' && !hasCh) finalStatus = 'Complete';
            }

            const rec = {
                id: ordId, no: ordNo, date: ordDate,
                firmId: s.selFirmId,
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
            if (typeof s.externalBack === 'function') {
                setWideMode(false);
                const cb = s.externalBack; s.externalBack = null; cb();
            } else if (s.fromRegister) {
                s.fromRegister = false; s.view = 'register'; render();
            } else {
                s.view = 'form'; render('of-firm', null);
            }
        } catch (err) {
            console.error('[order:save]', err);
            IF.toast(`❌ Save fail: ${err?.message || 'Error'}`);
        } finally { s.isSaving = false; }
    };

    IF.ofDeleteOrder = (ordId) => {
        if (!ordId || s.isDeleting) return;
        const orders = DK().getSync(DK().KEYS.ORDERS);
        const target = orders.find((o) => o.id === ordId);
        if (!target) return IF.toast('⚠️ Order nahi mila!');
        const linkedCh = DK().getSync(DK().KEYS.CHALLANS).filter((c) => c.orderId === ordId).length;
        const msg = linkedCh
            ? `⚠️ Order #${target.no} par ${linkedCh} Challan linked hain! Phir bhi Order delete karein?`
            : `🗑️ Order #${target.no} delete karein?`;

        IF.askAccept(async () => {
            if (s.isDeleting) return;
            s.isDeleting = true;
            try {
                await DK().setAsync(DK().KEYS.ORDERS, DK().getSync(DK().KEYS.ORDERS).filter((o) => o.id !== ordId));
                if (s.editOrderId === ordId) s.editOrderId = '';
                s.editItemIdx = -1;
                s.pendingEntryPhoto = '';
                s.batch = [];
                IF.toast(`🗑️ Order #${target.no} Delete Ho Gaya!`);
                if (typeof s.externalBack === 'function') {
                    setWideMode(false);
                    const cb = s.externalBack; s.externalBack = null; cb();
                } else {
                    s.view = 'register'; s.fromRegister = false; render();
                }
            } catch (err) { IF.toast(`❌ Delete fail: ${err?.message || 'Error'}`); }
            finally { s.isDeleting = false; }
        }, null, msg);
    };

    function buildOrderA4HTML(data, mode = 'normal') {
        const fObj = DK().getSync(DK().KEYS.FIRMS).find((x) => x.id === data.firmId || DK().norm(x.name) === DK().norm(data.firmName)) || {};
        const emailVal = data.firmEmail || getFirmEmail(fObj);
        const tot = calcOrderTotals(data.items || [], data.billDisc, data.totalRate);
        const showAmt = Boolean(data.showTotalInPrint) && (tot.netTotal > 0 || tot.gross > 0);
        const firmTitle = data.firmName || fObj.name || 'INDIAN FABRICS';
        const isPhoto = mode === 'photo';
        const items = data.items || [];

        const bodySection = isPhoto ? `
            <div class="sec-hdr">Order Details &amp; Saree Photos</div>
            <div class="photo-grid">
                ${items.map((r, i) => {
                    const rt = IF.num(r.rate);
                    const effQ = getEffectiveBillingQty(r);
                    const lg = effQ * rt;
                    const ln = Math.max(0, lg - parseDiscAmt(r.disc, lg, effQ, true));
                    const pic = getItemPhoto(r);
                    return `
                        <div class="pcard">
                            <div class="pcard-img">
                                <span class="psr">#${i + 1}</span>
                                ${pic ? `<img src="${pic}" alt="${IF.esc(r.name)}">` : 'No Photo'}
                            </div>
                            <div class="pcard-body">
                                <div class="pcard-name">${IF.esc(r.name)}</div>
                                <div class="prow"><span>Qty:</span><strong>${formatItemQtyText(r)}</strong></div>
                                ${rt > 0 ? `<div class="prow"><span>Rate:</span><strong>₹${rt}${r.disc ? ` (-${IF.esc(r.disc)})` : ''}</strong></div>` : ''}
                                <div class="prow"><span>Fold:</span><strong>${IF.esc(r.fold || '-')}</strong></div>
                                <div class="prow"><span>Cancel:</span><strong>${IF.esc(r.cancel)}</strong></div>
                                ${showAmt && ln > 0 ? `<div class="prow" style="border-top:1px dashed #ddd; margin-top:3px; padding-top:2px;"><span>Amt:</span><strong>₹${Math.round(ln).toLocaleString('en-IN')}</strong></div>` : ''}
                            </div>
                        </div>`;
                }).join('')}
            </div>
            <div class="sum-bar">
                <span>TOTAL (${items.length} Items): ${IF.esc(tot.unitSummary)}</span>
                ${showAmt ? `<span>TOTAL RATE${data.billDisc ? ` (Disc ${IF.esc(data.billDisc)})` : ''}: ₹${tot.netTotal.toFixed(0)}</span>` : ''}
            </div>
        ` : `
            <table class="ord-items-tbl">
                <thead>
                    <tr>
                        <th style="width:40px; text-align:center;">S.No</th>
                        <th>Particulars / Design</th>
                        <th style="width:125px;">Qnty / Pcs</th>
                        <th style="width:68px;">Rate</th>
                        <th style="width:62px;">Disc</th>
                        <th style="width:95px;">Fold</th>
                        <th style="width:140px;">Cancel</th>
                        ${showAmt ? '<th style="width:82px; text-align:right;">Amt</th>' : ''}
                    </tr>
                </thead>
                <tbody>
                    ${items.map((r, i) => {
                        const rt = IF.num(r.rate);
                        const effQ = getEffectiveBillingQty(r);
                        const lg = effQ * rt;
                        const ln = Math.max(0, lg - parseDiscAmt(r.disc, lg, effQ, true));
                        return `<tr>
                            <td style="text-align:center;">${i + 1}</td>
                            <td><b>${IF.esc(r.name)}</b></td>
                            <td>${formatItemQtyHTML(r)}</td>
                            <td>${rt > 0 ? rt : '-'}</td>
                            <td>${IF.esc(r.disc || '-')}</td>
                            <td>${IF.esc(r.fold || '-')}</td>
                            <td><b>${IF.esc(r.cancel)}</b></td>
                            ${showAmt ? `<td style="text-align:right;">${ln > 0 ? `₹${ln.toFixed(0)}` : '-'}</td>` : ''}
                        </tr>`;
                    }).join('')}
                </tbody>
                <tfoot>
                    <tr>
                        <th colspan="2">TOTAL (${items.length} Items)</th>
                        <th colspan="5">${IF.esc(tot.unitSummary)}</th>
                        ${showAmt ? `<th style="text-align:right;">${tot.subTotal > 0 ? `₹${tot.subTotal.toFixed(0)}` : '-'}</th>` : ''}
                    </tr>
                    ${showAmt && data.billDisc ? `<tr><th colspan="7" style="text-align:right;">Less Bill Discount (${IF.esc(data.billDisc)}):</th><th style="text-align:right;">- ₹${tot.billDiscAmt.toFixed(0)}</th></tr>` : ''}
                    ${showAmt ? `<tr><th colspan="7" style="text-align:right;">TOTAL RATE / NET AMOUNT:</th><th style="text-align:right;">₹${tot.netTotal.toFixed(0)}</th></tr>` : ''}
                </tfoot>
            </table>
        `;

        return `<html><head><title>Order #${IF.esc(data.no || '-')}</title><style>
            @page { size: A4 portrait; margin: 0; }
            * { box-sizing: border-box; }
            body { font-family: Inter, Arial, sans-serif; margin: 0; padding: 0; color: #111; }
            .print-shell { width: 100%; border-collapse: collapse; }
            .print-shell > thead td, .print-shell > tfoot td { height: 10mm; border: none; padding: 0; }
            .print-shell > tbody > tr > td { border: none; padding: 0 10mm; }
            .bk { border: 2px solid #5A2E3C; min-height: 274mm; display: flex; flex-direction: column; }
            .hd { background: #FAF6F0; border-bottom: 2px solid #5A2E3C; padding: 12px 16px; display: flex; justify-content: space-between; align-items: flex-start; }
            .meta-band { display: grid; grid-template-columns: 1.15fr 0.85fr; border-bottom: 2px solid #5A2E3C; background: #fff; }
            .meta-party { padding: 10px 14px; border-right: 1.5px solid #5A2E3C; font-size: 12px; line-height: 1.55; }
            .meta-info { display: grid; grid-template-columns: 1fr 1fr; font-size: 11.5px; }
            .meta-cell { padding: 6px 10px; border-bottom: 1px solid #d9b86c; border-right: 1px solid #d9b86c; line-height: 1.4; }
            .meta-cell:nth-child(2n) { border-right: none; }
            .meta-cell.no-bb { border-bottom: none; }
            .ord-items-tbl { width: 100%; border-collapse: collapse; }
            .ord-items-tbl th, .ord-items-tbl td { border: 1px solid #d9b86c; padding: 7px 8px; font-size: 12px; text-align: left; vertical-align: top; }
            .ord-items-tbl th { background: #FAF6F0; color: #5A2E3C; font-weight: 800; border-top: none; }
            .sec-hdr { background: #FAF6F0; color: #5A2E3C; font-size: 11.5px; font-weight: 900; letter-spacing: 0.6px; padding: 6px 12px; border-bottom: 1.5px solid #5A2E3C; text-transform: uppercase; }
            .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 10px 12px; }
            .pcard { border: 1.5px solid #5A2E3C; border-radius: 6px; overflow: hidden; display: flex; flex-direction: column; break-inside: avoid; page-break-inside: avoid; background: #fff; }
            .pcard-img { height: 170px; background: #FAF6F0; border-bottom: 1.5px solid #d9b86c; display: flex; align-items: center; justify-content: center; overflow: hidden; position: relative; font-size: 11px; color: #7A6B6E; font-weight: 700; }
            .pcard-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
            .psr { position: absolute; top: 5px; left: 5px; background: rgba(90, 46, 60, 0.9); color: #fff; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; }
            .pcard-body { padding: 7px 9px; font-size: 11px; line-height: 1.45; }
            .pcard-name { font-size: 12.5px; font-weight: 900; color: #5A2E3C; border-bottom: 1px dashed #d9b86c; padding-bottom: 3px; margin-bottom: 4px; }
            .prow { display: flex; justify-content: space-between; gap: 6px; }
            .sum-bar { border-top: 2px solid #5A2E3C; background: #FAF6F0; padding: 9px 14px; display: flex; justify-content: space-between; font-size: 12.5px; font-weight: 900; color: #5A2E3C; }
            .bk-spacer { flex: 1; min-height: 16px; }
            .bk-foot { border-top: 1.5px solid #5A2E3C; background: #FAF6F0; padding: 10px 14px; font-size: 12px; }
            .bk-signs { display: flex; justify-content: space-between; margin-top: 30px; font-size: 11.5px; font-weight: 700; color: #5A2E3C; }
        </style></head><body>
            <table class="print-shell">
                <thead><tr><td></td></tr></thead>
                <tfoot><tr><td></td></tr></tfoot>
                <tbody><tr><td>
                    <div class="bk">
                        <div class="hd">
                            <div>
                                <strong style="font-size:21px; color:#5A2E3C; letter-spacing:0.4px;">${IF.esc(firmTitle)}</strong>
                                <div style="font-size:11.5px; margin-top:3px;">GSTIN: ${IF.esc(fObj.gst || '-')} &nbsp;|&nbsp; ${IF.esc([fObj.address, fObj.city].filter(Boolean).join(', ') || '-')}</div>
                            </div>
                            <div style="text-align:right;">
                                <strong style="color:#5A2E3C; font-size:16px; letter-spacing:0.8px;">${isPhoto ? 'PHOTO ORDER FORM' : 'ORDER FORM'}</strong>
                                <div style="font-size:11.5px; margin-top:3px;">Mob: ${IF.esc(fObj.mob || '-')}</div>
                                ${emailVal ? `<div style="font-size:11px; margin-top:2px;">Email: ${IF.esc(emailVal)}</div>` : ''}
                            </div>
                        </div>

                        <div class="meta-band">
                            <div class="meta-party">
                                <div style="font-size:10.5px; font-weight:800; color:#5A2E3C; text-transform:uppercase;">Party / Buyer Details</div>
                                <div style="font-size:14px; font-weight:800; margin-top:2px;">M/s. ${IF.esc(data.partyName || '-')}</div>
                                <div>${IF.esc(data.partyAddress || '-')}</div>
                                <div><b>Mob:</b> ${IF.esc(data.partyMob || '-')} &nbsp;|&nbsp; <b>GSTIN:</b> ${IF.esc(data.gst || '-')}</div>
                            </div>
                            <div class="meta-info">
                                <div class="meta-cell"><b>Order No.:</b><br>${IF.esc(data.no || '-')}</div>
                                <div class="meta-cell"><b>Date:</b><br>${IF.esc(IF.fmtDate(data.date))}</div>
                                <div class="meta-cell"><b>Marka:</b><br>${IF.esc(data.marka || '-')}</div>
                                <div class="meta-cell"><b>Transport:</b><br>${IF.esc(data.transport || '-')}</div>
                                <div class="meta-cell ${!data.billDisc ? 'no-bb' : ''}"><b>Agent:</b><br>${IF.esc(data.agent || '-')}</div>
                                <div class="meta-cell ${!data.billDisc ? 'no-bb' : ''}"><b>Pack / Fold:</b><br>${IF.esc(data.pack || '-')}${data.fold ? ` · ${IF.esc(data.fold)}` : ''}</div>
                                ${data.billDisc ? `<div class="meta-cell no-bb" style="grid-column:span 2; border-right:none;"><b>Bill Disc:</b> ${IF.esc(data.billDisc)}</div>` : ''}
                            </div>
                        </div>

                        ${bodySection}

                        <div class="bk-spacer"></div>

                        <div class="bk-foot">
                            <div><b>Remarks:</b> ${IF.esc(data.remarks || '-')}</div>
                            <div class="bk-signs">
                                <span>Party / Agent Signature: ____________________</span>
                                <span>For ${IF.esc(firmTitle)}: ____________________</span>
                            </div>
                        </div>
                    </div>
                </td></tr></tbody>
            </table>
            <script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script>
        </body></html>`;
    }

    function openOrderPrintWin(html) {
        try {
            const w = window.open('', '_blank', 'width=850,height=780');
            if (!w) return IF.toast('⚠️ Popup block hai! Popups allow karein.');
            w.document.open();
            w.document.write(html);
            w.document.close();
        } catch (err) { IF.toast(`⚠️ Print error: ${err?.message || 'Blocked'}`); }
    }

    IF.ofPrintBook = (mode = 'normal') => {
        if (!s.batch.length) return IF.toast('⚠️ Print karne ke liye kam se kam 1 item add karein!');
        const html = buildOrderA4HTML({
            firmId: s.selFirmId,
            firmName: document.getElementById('of-firm')?.value,
            firmEmail: (document.getElementById('of-firm-email')?.value || '').trim(),
            partyName: document.getElementById('of-party')?.value,
            partyAddress: document.getElementById('of-party-addr')?.value,
            partyMob: document.getElementById('of-party-mob')?.value,
            no: document.getElementById('of-no')?.value,
            date: document.getElementById('of-date')?.value,
            gst: document.getElementById('of-tin')?.value,
            marka: document.getElementById('of-marka')?.value,
            transport: document.getElementById('of-tr')?.value,
            agent: document.getElementById('of-agent')?.value,
            pack: document.getElementById('of-pack')?.value,
            fold: (document.getElementById('of-fold')?.value || '').trim(),
            billDisc: (document.getElementById('of-disc')?.value || '').trim(),
            totalRate: (document.getElementById('of-tot-rate')?.value || '').trim(),
            showTotalInPrint: Boolean(document.getElementById('of-show-total')?.checked),
            remarks: document.getElementById('of-rem')?.value,
            items: s.batch
        }, mode);
        openOrderPrintWin(html);
    };

    IF.ofPrintSaved = (ordId, mode = 'normal') => {
        const ord = DK().getSync(DK().KEYS.ORDERS).find((o) => o.id === ordId);
        if (!ord) return IF.toast('⚠️ Order nahi mila!');
        openOrderPrintWin(buildOrderA4HTML(ord, mode));
    };

    /* ========================================================================
       5. PENDING / COMPLETE ALL ORDERS REPORT (FOR REPORTS MODULE)
    ======================================================================== */
    IF.openAllOrders = async (status = 'Pending', onBack = null) => {
        ensureOrderStyles();
        setWideMode(false);
        try { await Promise.all([DK().preloadDukan(), loadDesignImages()]); }
        catch (err) { IF.toast(`⚠️ Data load error: ${err?.message || 'Error'}`); }
        s.repStatus = status;
        s.repStep = 'parties';
        s.repPartyId = '';
        s.repSearch = '';
        s.repOrdSearch = '';
        s.repPage = 1;
        s.repNav = 0;
        s.externalBack = onBack;
        renderReport();
    };

    window.dkRepPage = (p) => { s.repPage = p; s.repNav = 0; renderReport(); };

    function renderReport() {
        setWideMode(false);
        IF.screen = 'dk-all-orders';
        IF.onCustomFieldEnter = null;
        IF.onEsc = () => {
            if (s.repStep === 'orders') { s.repStep = 'parties'; s.repPage = 1; s.repNav = 0; renderReport(); }
            else if (typeof s.externalBack === 'function') { const cb = s.externalBack; s.externalBack = null; cb(); }
            else IF.openGateway();
        };

        const orders = DK().getSync(DK().KEYS.ORDERS);
        const parties = DK().getSync(DK().KEYS.PARTIES);
        const matchSt = (o) => s.repStatus === 'Pending' ? o.status !== 'Complete' : o.status === 'Complete';

        if (s.repStep === 'parties') {
            const getPList = () => {
                const map = new Map();
                orders.filter(matchSt).forEach((o) => {
                    const pid = o.partyId || o.partyName;
                    if (!map.has(pid)) {
                        const pObj = parties.find((x) => x.id === pid) || {};
                        map.set(pid, { id: pid, name: o.partyName || pObj.name || pid, city: pObj.city || '', count: 0, blob: '' });
                    }
                    const e = map.get(pid);
                    e.count++;
                    e.blob += ' ' + DK().getOrderProgress(o).searchText;
                });
                const q = s.repSearch.trim().toLowerCase();
                return Array.from(map.values()).filter((x) => !q || `${x.name} ${x.city} ${x.blob}`.toLowerCase().includes(q));
            };

            const drawRows = () => {
                const flt = getPList();
                const pg = IF.paginate(flt, s.repPage, 25);
                if (s.repNav >= pg.rows.length) s.repNav = Math.max(0, pg.rows.length - 1);
                const tb = document.getElementById('rep-ptb');
                if (tb) {
                    tb.innerHTML = pg.rows.length ? pg.rows.map((p, i) => `
                        <tr class="if-nav-row ${i === s.repNav ? 'active' : ''}" onclick="IF.repOpenParty('${IF.esc(p.id)}')">
                            <td><strong>${IF.esc(p.name)}</strong></td>
                            <td>${IF.esc(p.city || '-')}</td>
                            <td style="text-align:right;"><strong>${p.count} ${s.repStatus}</strong></td>
                        </tr>`).join('') : `<tr><td colspan="3" style="text-align:center; padding:16px; color:var(--if-muted);">Koi ${s.repStatus} party nahi</td></tr>`;
                }
                const pgBox = document.getElementById('rep-pg');
                if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkRepPage');
                IF.renderSide(`${s.repStatus} Parties`, `${flt.length} Parties`, pg.rows.map((p, i) => ({
                    label: p.name, meta: `${p.count} Orders`, active: i === s.repNav
                })), false);
            };

            IF.repOpenParty = (pid) => { s.repPartyId = pid; s.repStep = 'orders'; s.repOrdSearch = ''; s.repPage = 1; s.repNav = 0; renderReport(); };
            IF.renderShell(`<h2>${s.repStatus} Orders — Party List</h2>`, `
                <div class="if-row"><label>🔍 Search Party :</label><input id="rep-q" value="${IF.esc(s.repSearch)}" placeholder="Party, Marka, Design, Date..." autocomplete="off"></div>
                <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Party Name</th><th>City</th><th style="text-align:right;">Orders</th></tr></thead><tbody id="rep-ptb"></tbody></table></div>
                <div id="rep-pg"></div>
            `, '[↑ ↓] Party Chunein · [Enter] Orders Dekhein · [Esc] Back');
            drawRows();

            const qEl = document.getElementById('rep-q');
            if (qEl) { qEl.addEventListener('input', () => { s.repSearch = qEl.value; s.repPage = 1; s.repNav = 0; drawRows(); }); qEl.focus(); }
            IF.bindFormControls({
                listNav: { selector: '#rep-ptb .if-nav-row', searchId: 'rep-q', getIdx: () => s.repNav, setIdx: (i) => { s.repNav = i; }, onEnter: (i) => { const row = IF.paginate(getPList(), s.repPage, 25).rows[i]; if (row) IF.repOpenParty(row.id); } }
            });
            return;
        }

        const pBase = orders.filter((o) => matchSt(o) && (o.partyId === s.repPartyId || o.partyName === s.repPartyId));
        const pName = pBase[0]?.partyName || s.repPartyId;
        const getFltOrd = () => {
            const q = s.repOrdSearch.trim().toLowerCase();
            return pBase.filter((o) => !q || DK().getOrderProgress(o).searchText.includes(q));
        };

        const showSide = (ord) => {
            if (!ord) return IF.renderSide(pName, '0', [], false);
            const prog = DK().getOrderProgress(ord);
            IF.renderSide(`Order #${ord.no}`, `Marka: ${ord.marka || '-'}`, [
                ...prog.items.map((x, idx) => ({ label: x.name, meta: `Gaya ${x.sent}/${x.ordered} ${ord.items?.[idx]?.unit || 'Pcs'} · Baki ${x.baki}` })),
                ...prog.challans.map((c) => ({ label: `🚚 Ch #${c.no} (${IF.fmtDate(c.date)})`, meta: (c.items || []).map((ci) => `${ci.name}:${ci.qty}`).join(', ') }))
            ], false);
        };

        const drawOrdRows = () => {
            const flt = getFltOrd();
            const pg = IF.paginate(flt, s.repPage, 25);
            if (s.repNav >= pg.rows.length) s.repNav = Math.max(0, pg.rows.length - 1);
            const tb = document.getElementById('rep-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((o, i) => {
                    const prog = DK().getOrderProgress(o);
                    const detail = prog.items.map((x, idx) => {
                        const it = o.items?.[idx] || {};
                        const u = it.unit || 'Pcs';
                        const ppu = Math.round(IF.num(it.pcsPerUnit));
                        const pTag = ((u === 'Set' || u === 'Bale') && ppu > 0) ? ` (${ppu}/u)` : '';
                        return `<div><strong>${IF.esc(x.name)}</strong>: Ord <b>${x.ordered} ${IF.esc(u)}</b><small>${IF.esc(pTag)}</small> | <span style="color:#15803d;">Gaya ${x.sent}</span> | <span style="color:#b91c1c;">Baki ${x.baki}</span></div>`;
                    }).join('');
                    const chHTML = prog.challans.map((c) => `<div style="font-size:11px;color:var(--if-muted);">🚚 Ch #${IF.esc(c.no)} (${IF.fmtDate(c.date)})</div>`).join('');
                    const canCh = s.repStatus === 'Pending' && typeof IF.loadOrderInChallan === 'function';
                    return `
                        <tr class="if-nav-row ${i === s.repNav ? 'active' : ''}" onclick="IF.repPick(${i})">
                            <td><strong>#${IF.esc(o.no)}</strong><br><small>${IF.fmtDate(o.date)}</small></td>
                            <td>${detail}${chHTML}</td>
                            <td>${IF.esc(o.marka || '-')}</td>
                            <td style="white-space:nowrap; text-align:right;">
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.openOrderEdit('${o.id}', () => IF.openAllOrders('${s.repStatus}'))">✏️ Edit</button>
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${o.id}','normal')">🖨️</button>
                                <button type="button" class="if-btn" style="padding:3px 7px;font-size:11px;" onclick="event.stopPropagation(); IF.ofPrintSaved('${o.id}','photo')">🖼️</button>
                                ${canCh ? `<button type="button" class="if-btn-gold" style="padding:3px 8px;font-size:11px;" onclick="event.stopPropagation(); IF.loadOrderInChallan('${IF.esc(o.partyId)}','${o.id}')">Challan →</button>` : ''}
                            </td>
                        </tr>`;
                }).join('') : `<tr><td colspan="4" style="text-align:center; padding:16px; color:var(--if-muted);">Koi order nahi mila</td></tr>`;
            }
            const pgBox = document.getElementById('rep-ord-pg');
            if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkRepPage');
            showSide(pg.rows[s.repNav]);
        };

        IF.repBackParties = () => { s.repStep = 'parties'; s.repPage = 1; s.repNav = 0; renderReport(); };
        IF.repPick = (i) => {
            s.repNav = i;
            const o = IF.paginate(getFltOrd(), s.repPage, 25).rows[i];
            if (o) IF.openOrderEdit(o.id, () => renderReport());
        };

        IF.renderShell(`<h2>${IF.esc(pName)} → ${s.repStatus} Orders</h2><button type="button" class="if-btn" onclick="IF.repBackParties()">← Party List</button>`, `
            <div class="if-row"><label>🔍 Universal Search :</label><input id="rep-ord-q" value="${IF.esc(s.repOrdSearch)}" placeholder="Marka, Design, Date, Order # ya Challan #..." autocomplete="off"></div>
            <div class="table-responsive"><table class="if-tbl"><thead><tr><th>Order #</th><th>Item Hisab</th><th>Marka</th><th style="text-align:right;">Action</th></tr></thead><tbody id="rep-tb"></tbody></table></div>
            <div id="rep-ord-pg"></div>
        `, '[↑ ↓] Row · [Enter] Order Edit · [Esc] Party List');
        drawOrdRows();

        const oq = document.getElementById('rep-ord-q');
        if (oq) { oq.addEventListener('input', () => { s.repOrdSearch = oq.value; s.repPage = 1; s.repNav = 0; drawOrdRows(); }); oq.focus(); }
        IF.bindFormControls({
            listNav: { selector: '#rep-tb .if-nav-row', searchId: 'rep-ord-q', getIdx: () => s.repNav, setIdx: (i) => { s.repNav = i; }, onHighlight: (i) => showSide(IF.paginate(getFltOrd(), s.repPage, 25).rows[i]), onEnter: (i) => IF.repPick(i) }
        });
    }
})();
