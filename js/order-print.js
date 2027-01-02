(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const DK = () => IF._DK;
    const O = () => IF._ORD;

    function buildOrderA4HTML(data, mode = 'normal') {
        const {
            getFirmEmail, getItemPhoto, getEffectiveBillingQty, parseDiscAmt,
            formatItemQtyHTML, formatItemQtyText, calcOrderTotals
        } = O();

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
        const s = O().s;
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
       PENDING / COMPLETE ALL ORDERS REPORT (FOR REPORTS MODULE)
    ======================================================================== */
    IF.openAllOrders = async (status = 'Pending', onBack = null) => {
        const { s, ensureOrderStyles, setWideMode, loadDesignImages } = O();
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

    window.dkRepPage = (p) => { const s = O().s; s.repPage = p; s.repNav = 0; renderReport(); };

    function renderReport() {
        const { s, setWideMode } = O();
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
                    const e = map.get(pid); e.count++; e.blob += ' ' + DK().getOrderProgress(o).searchText;
                });
                const q = s.repSearch.trim().toLowerCase();
                return Array.from(map.values()).filter((x) => !q || `${x.name} ${x.city} ${x.blob}`.toLowerCase().includes(q));
            };

            const drawRows = () => {
                const flt = getPList(), pg = IF.paginate(flt, s.repPage, 25);
                if (s.repNav >= pg.rows.length) s.repNav = Math.max(0, pg.rows.length - 1);
                const tb = document.getElementById('rep-ptb');
                if (tb) {
                    tb.innerHTML = pg.rows.length ? pg.rows.map((p, i) => `
                        <tr class="if-nav-row ${i === s.repNav ? 'active' : ''}" onclick="IF.repOpenParty('${IF.esc(p.id)}')">
                            <td><strong>${IF.esc(p.name)}</strong></td><td>${IF.esc(p.city || '-')}</td>
                            <td style="text-align:right;"><strong>${p.count} ${s.repStatus}</strong></td>
                        </tr>`).join('') : `<tr><td colspan="3" style="text-align:center; padding:16px; color:var(--if-muted);">Koi ${s.repStatus} party nahi</td></tr>`;
                }
                const pgBox = document.getElementById('rep-pg');
                if (pgBox) pgBox.innerHTML = IF.pagerHTML(pg, 'dkRepPage');
                IF.renderSide(`${s.repStatus} Parties`, `${flt.length} Parties`, pg.rows.map((p, i) => ({ label: p.name, meta: `${p.count} Orders`, active: i === s.repNav })), false);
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
        const getFltOrd = () => { const q = s.repOrdSearch.trim().toLowerCase(); return pBase.filter((o) => !q || DK().getOrderProgress(o).searchText.includes(q)); };
        const showSide = (ord) => {
            if (!ord) return IF.renderSide(pName, '0', [], false);
            const prog = DK().getOrderProgress(ord);
            IF.renderSide(`Order #${ord.no}`, `Marka: ${ord.marka || '-'}`, [
                ...prog.items.map((x, idx) => ({ label: x.name, meta: `Gaya ${x.sent}/${x.ordered} ${ord.items?.[idx]?.unit || 'Pcs'} · Baki ${x.baki}` })),
                ...prog.challans.map((c) => ({ label: `🚚 Ch #${c.no} (${IF.fmtDate(c.date)})`, meta: (c.items || []).map((ci) => `${ci.name}:${ci.qty}`).join(', ') }))
            ], false);
        };

        const drawOrdRows = () => {
            const flt = getFltOrd(), pg = IF.paginate(flt, s.repPage, 25);
            if (s.repNav >= pg.rows.length) s.repNav = Math.max(0, pg.rows.length - 1);
            const tb = document.getElementById('rep-tb');
            if (tb) {
                tb.innerHTML = pg.rows.length ? pg.rows.map((o, i) => {
                    const prog = DK().getOrderProgress(o);
                    const detail = prog.items.map((x, idx) => {
                        const it = o.items?.[idx] || {}, u = it.unit || 'Pcs', ppu = Math.round(IF.num(it.pcsPerUnit));
                        return `<div><strong>${IF.esc(x.name)}</strong>: Ord <b>${x.ordered} ${IF.esc(u)}</b>${(u === 'Set' || u === 'Bale') && ppu > 0 ? `<small> (${ppu}/u)</small>` : ''} | <span style="color:#15803d;">Gaya ${x.sent}</span> | <span style="color:#b91c1c;">Baki ${x.baki}</span></div>`;
                    }).join('');
                    const chHTML = prog.challans.map((c) => `<div style="font-size:11px;color:var(--if-muted);">🚚 Ch #${IF.esc(c.no)} (${IF.fmtDate(c.date)})</div>`).join('');
                    const canCh = s.repStatus === 'Pending' && typeof IF.loadOrderInChallan === 'function';
                    return `<tr class="if-nav-row ${i === s.repNav ? 'active' : ''}" onclick="IF.repPick(${i})">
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
        IF.repPick = (i) => { s.repNav = i; const o = IF.paginate(getFltOrd(), s.repPage, 25).rows[i]; if (o) IF.openOrderEdit(o.id, () => renderReport()); };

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
