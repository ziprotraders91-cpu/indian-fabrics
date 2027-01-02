(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;
    const IMG_STORE_KEY = 'if_design_images';

    const s = {
        view: 'choice',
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
        photoUploadTarget: 'entry',
        isSaving: false,
        lastSaveTime: 0,
        isDeleting: false,
        regSearch: '',
        regPage: 1,
        regNav: 0,
        regDetailOrderId: '',
        repStatus: 'Pending',
        repStep: 'parties',
        repPartyId: '',
        repSearch: '',
        repOrdSearch: '',
        repPage: 1,
        repNav: 0
    };

    const getFirmEmail = (f) => (f && typeof f === 'object') ? String(f.email || f.emailId || f.mail || '').trim() : '';
    const normImgKey = (name) => DK().norm(name || '');

    async function loadDesignImages() {
        try {
            const raw = await IFDB.get(IMG_STORE_KEY);
            s.designImages = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? { ...raw } : {};
        } catch (err) {
            console.error('[order-core:loadDesignImages]', err);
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
            console.error('[order-core:saveDesignImage]', err);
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
                </div>`;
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
                IF._ORD.refreshEntryPhoto?.();
                IF.toast('📷 Photo ready!');
            } else if (typeof s.photoUploadTarget === 'number' && s.batch[s.photoUploadTarget]) {
                const item = s.batch[s.photoUploadTarget];
                await saveDesignImage(item.name, dataUrl);
                IF._ORD.refreshBatchTable?.();
                IF.toast(`📷 [${item.name}] par photo lag gayi!`);
            }
        } catch (err) {
            console.error('[order-core:photo]', err);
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

        if (curImg) { prevImg.src = curImg; prevWrap.style.display = ''; delBtn.style.display = ''; }
        else { prevImg.src = ''; prevWrap.style.display = 'none'; delBtn.style.display = 'none'; }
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
            IF._ORD.refreshEntryPhoto?.();
        } else if (typeof s.photoUploadTarget === 'number' && s.batch[s.photoUploadTarget]) {
            const item = s.batch[s.photoUploadTarget];
            delete item.photo;
            await saveDesignImage(item.name, '');
            IF._ORD.refreshBatchTable?.();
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
        return ((u === 'Set' || u === 'Bale') && ppu > 0) ? `${q} ${u} (${ppu} Pc/${u} = ${q * ppu} Pcs)` : `${q} ${u}`;
    }

    function calcOrderTotals(items = [], billDiscRaw = '', manualTotalRate = '') {
        let gross = 0, itemDiscTotal = 0, extraPcs = 0, hasSet = false;
        const unitMap = new Map();

        (items || []).forEach((it) => {
            const q = IF.num(it.qty), r = IF.num(it.rate), u = String(it.unit || 'Pcs').trim() || 'Pcs';
            const ppu = Math.round(IF.num(it.pcsPerUnit));
            unitMap.set(u, (unitMap.get(u) || 0) + q);
            if ((u === 'Set' || u === 'Bale') && ppu > 0) { extraPcs += q * ppu; hasSet = true; }
            else if (u === 'Pcs') extraPcs += q;

            const effQ = getEffectiveBillingQty(it);
            const lg = effQ * r;
            gross += lg;
            itemDiscTotal += parseDiscAmt(it.disc, lg, effQ, true);
        });

        const subTotal = Math.max(0, gross - itemDiscTotal);
        const billDiscAmt = parseDiscAmt(billDiscRaw, subTotal, 1, false);
        const manualNum = IF.num(manualTotalRate);
        const netTotal = manualNum > 0 ? manualNum : Math.max(0, subTotal - billDiscAmt);
        const unitBase = Array.from(unitMap.entries()).map(([u, q]) => `${q} ${u}`).join(' · ') || '0 Pcs';
        return { gross, itemDiscTotal, subTotal, billDiscAmt, netTotal, manualNum, unitSummary: hasSet ? `${unitBase} (Total ${extraPcs} Pcs)` : unitBase };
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

    IF._ORD = {
        s, getFirmEmail, normImgKey, loadDesignImages, saveDesignImage, getItemPhoto,
        ensurePhotoModalAndPickers, getEffectiveBillingQty, parseDiscAmt,
        formatItemQtyHTML, formatItemQtyText, calcOrderTotals, setWideMode,
        ensureOrderStyles, getNextOrderNo
    };
})();
