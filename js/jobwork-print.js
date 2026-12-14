(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const E = () => IF._JWE;

    function openPrintWin(title, css, bodyHtml, w = 850, h = 780) {
        try {
            const pw = window.open('', '_blank', `width=${w},height=${h}`);
            if (!pw) { IF.toast('⚠️ Popup block hai! Browser me popups allow karein.'); return; }
            pw.document.open();
            pw.document.write(`<html><head><title>${IF.esc(title)}</title><style>${css}</style></head><body>${bodyHtml}<script>window.onload=function(){window.focus();window.print();setTimeout(()=>window.close(),600);};<\/script></body></html>`);
            pw.document.close();
        } catch (err) {
            console.error('[jw-print:openPrintWin]', err);
            IF.toast(`⚠️ Print window error: ${err?.message || 'Blocked'}`);
        }
    }

    function openA4Window(title, bodyHtml) {
        const css = `
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: Inter, Arial, sans-serif; font-size: 12.5px; margin: 0; padding: 0; color: #111; }
            .box { border: 2px solid #5A2E3C; padding: 16px; width: 100%; box-sizing: border-box; }
            .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 12px; }
            .hdr h3 { margin: 0; font-size: 20px; color: #5A2E3C; }
            .meta { background: #FAF6F0; border: 1px solid #d1c7bd; padding: 8px 12px; margin-bottom: 12px; font-size: 12.5px; line-height: 1.55; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 10px 0; }
            th, td { padding: 7px 8px; border: 1px solid #333; text-align: left; vertical-align: top; }
            th { background: #FAF6F0; color: #5A2E3C; font-weight: 800; }
            .tot { background: #FAF6F0; border: 2px solid #5A2E3C; color: #5A2E3C; text-align: center; font-size: 14.5px; font-weight: 900; padding: 8px; margin: 14px 0; }
            .sign { display: flex; justify-content: space-between; margin-top: 38px; font-size: 12px; font-weight: 700; }
        `;
        openPrintWin(title, css, `<div class="box">${bodyHtml}</div>`, 850, 780);
    }

    function buildOutstationPayloadFromRow(worker, row) {
        const { safeArr, safeInt, normText, grpLabel, getFirmProfile, getNextChallanNo, formatTrail } = E();
        const items = safeArr(row.gayiItems);
        const karigerMap = new Map();
        items.forEach((it) => {
            const kName = normText(it.karigar || it.maker || it.saree, 'KARKHANA');
            karigerMap.set(kName, (karigerMap.get(kName) || 0) + safeInt(it.qty));
        });
        return {
            isOutstation: true,
            title: 'JOB WORK CHALLAN',
            groupLabel: grpLabel(worker.group),
            firm: getFirmProfile(row.firmId, row.firmName),
            worker: {
                name: worker.name,
                address: worker.address || '',
                mobile: worker.mobile || '',
                gst: worker.gst || ''
            },
            jwNo: row.jwNo || getNextChallanNo(worker.group),
            date: row.date,
            transport: row.transport || '-',
            lrNo: row.lrNo || '-',
            designNote: row.designNote || '-',
            sareeRows: Array.from(karigerMap.entries()).map(([kariger, pcs]) => ({ kariger, saree: kariger, pcs })),
            totalPcs: safeInt(row.gayiQty),
            items: items.map((x) => ({
                jwNo: x.jwNo || row.jwNo || '',
                maker: x.karigar || '-',
                saree: x.saree || 'Saree',
                trail: formatTrail(x.doneStages || [], 'unfinished'),
                qty: safeInt(x.qty)
            }))
        };
    }

    function buildOutstationChallanParts(c) {
        const rowsHtml = c.sareeRows.map((r, i) => `
            <tr>
                <td style="width:46px;">${i + 1}</td>
                <td><strong>${IF.esc(r.kariger || r.saree)}</strong></td>
                <td style="text-align:right; font-weight:800; width:110px;">${r.pcs} Pcs</td>
            </tr>`).join('');

        const css = `
            * { box-sizing: border-box; font-family: Inter, 'Segoe UI', Arial, sans-serif; }
            .wrap { border: 2px solid #5A2E3C; padding: 18px; color: #111; }
            .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 14px; }
            .head h2 { margin: 0; font-size: 20px; font-weight: 900; color: #5A2E3C; }
            .pgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 12px; }
            .pbox { border: 1.5px solid #333; padding: 10px 12px; font-size: 12.5px; line-height: 1.5; }
            .pbox small { display: block; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #5A2E3C; border-bottom: 1px dashed #888; margin-bottom: 5px; padding-bottom: 3px; }
            .tr { border: 1.5px solid #333; background: #FAF6F0; padding: 7px 12px; font-size: 12.5px; margin-bottom: 12px; display: flex; justify-content: space-between; }
            .ch-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 14px; }
            .ch-tbl th, .ch-tbl td { border: 1px solid #333; padding: 7px 9px; text-align: left; }
            .ch-tbl th { background: #FAF6F0; color: #5A2E3C; font-size: 11.5px; text-transform: uppercase; font-weight: 800; }
            .tot td { background: #F2ECE4; font-weight: 900; font-size: 13.5px; border-top: 2px solid #333; }
            .dbox { border: 1.5px dashed #333; padding: 10px 12px; font-size: 13px; margin-bottom: 24px; font-weight: 700; }
            .sign { display: flex; justify-content: space-between; margin-top: 42px; font-size: 12px; font-weight: 700; }
        `;
        const html = `
            <div class="wrap">
                <div class="head">
                    <div><h2>JOB WORK CHALLAN</h2><small style="font-size:12px;">${IF.esc(c.groupLabel)} Dispatch</small></div>
                    <div style="text-align:right; font-size:12.5px; line-height:1.5;">
                        <div><strong>JobWork No.:</strong> ${IF.esc(c.jwNo)}</div>
                        <div><strong>Date:</strong> ${IF.esc(IF.fmtDate(c.date))}</div>
                    </div>
                </div>
                <div class="pgrid">
                    <div class="pbox">
                        <small>From (Sender)</small>
                        <strong style="font-size:14px;">${IF.esc(c.firm.name)}</strong><br>
                        ${c.firm.address ? `${IF.esc(c.firm.address)}<br>` : ''}
                        ${c.firm.mobile ? `Mob: ${IF.esc(c.firm.mobile)}<br>` : ''}
                        ${c.firm.gst ? `<strong>GSTIN:</strong> ${IF.esc(c.firm.gst)}` : ''}
                    </div>
                    <div class="pbox">
                        <small>To (Job Worker)</small>
                        <strong style="font-size:14px;">${IF.esc(c.worker.name)}</strong><br>
                        ${c.worker.address ? `${IF.esc(c.worker.address)}<br>` : ''}
                        ${c.worker.mobile ? `Mob: ${IF.esc(c.worker.mobile)}<br>` : ''}
                        ${c.worker.gst ? `<strong>GSTIN:</strong> ${IF.esc(c.worker.gst)}` : ''}
                    </div>
                </div>
                <div class="tr">
                    <span><strong>Transport:</strong> ${IF.esc(c.transport)}</span>
                    <span><strong>L.R. / Bale:</strong> ${IF.esc(c.lrNo)}</span>
                </div>
                <table class="ch-tbl">
                    <thead><tr><th>Sr.</th><th>Description of Goods (Kariger)</th><th style="text-align:right; width:110px;">Quantity</th></tr></thead>
                    <tbody>
                        ${rowsHtml}
                        <tr class="tot"><td colspan="2" style="text-align:right;">TOTAL SAREE :</td><td style="text-align:right;">${c.totalPcs} Pcs</td></tr>
                    </tbody>
                </table>
                <div class="dbox"><strong>Design / Work Detail:</strong><br>${IF.esc(c.designNote)}</div>
                <div class="sign"><span>Checked By: ___________________</span><span>Receiver Sign: ___________________</span></div>
            </div>
        `;
        return { css, html };
    }

    function buildOutstationSlipParts(c) {
        const css = `
            .slip { font-family: Inter, Arial, sans-serif; font-size: 13px; color: #000; border: 2.5px solid #5A2E3C; padding: 20px; width: 100%; box-sizing: border-box; }
            .shdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #5A2E3C; padding-bottom: 10px; margin-bottom: 14px; }
            .shdr h3 { margin: 0; font-size: 22px; color: #5A2E3C; }
            .tobox { border: 2px solid #111; padding: 12px 14px; margin-bottom: 12px; font-size: 13.5px; line-height: 1.5; background: #FAF6F0; }
            .frombox { border: 1px solid #333; padding: 10px 14px; margin-bottom: 12px; font-size: 12.5px; line-height: 1.5; }
            .info { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; border: 1px solid #333; padding: 10px 14px; font-size: 13px; line-height: 1.6; margin-bottom: 14px; }
            .stot { background: #FAF6F0; border: 2px solid #5A2E3C; color: #5A2E3C; text-align: center; font-size: 22px; font-weight: 900; padding: 10px; margin: 14px 0; }
            .sdbox { border: 1.5px dashed #333; padding: 10px 14px; font-size: 13px; font-weight: 700; }
        `;
        const html = `
            <div class="slip">
                <div class="shdr"><h3>PACKING SLIP</h3><div style="font-weight:800; color:#5A2E3C;">${IF.esc(c.groupLabel.toUpperCase())} PARCEL</div></div>
                <div class="tobox">
                    <div style="font-size:11px; font-weight:800; color:#5A2E3C;">TO (DELIVERY):</div>
                    <strong style="font-size:18px;">${IF.esc(c.worker.name)}</strong><br>
                    ${c.worker.address ? `${IF.esc(c.worker.address)}<br>` : ''}
                    ${c.worker.mobile ? `Mob: ${IF.esc(c.worker.mobile)}<br>` : ''}
                    ${c.worker.gst ? `GSTIN: ${IF.esc(c.worker.gst)}` : ''}
                </div>
                <div class="frombox">
                    <strong>FROM:</strong> ${IF.esc(c.firm.name)}${c.firm.address ? `, ${IF.esc(c.firm.address)}` : ''}<br>
                    ${c.firm.mobile ? `Mob: ${IF.esc(c.firm.mobile)}` : ''} ${c.firm.gst ? `| GST: ${IF.esc(c.firm.gst)}` : ''}
                </div>
                <div class="info">
                    <div><strong>JobWork No.:</strong> ${IF.esc(c.jwNo)}</div>
                    <div><strong>Date:</strong> ${IF.esc(IF.fmtDate(c.date))}</div>
                    <div><strong>Transport:</strong> ${IF.esc(c.transport)}</div>
                    <div><strong>L.R. / Bale:</strong> ${IF.esc(c.lrNo)}</div>
                </div>
                <div class="stot">TOTAL: ${c.totalPcs} PCS</div>
                <div class="sdbox">DESIGN / WORK: ${IF.esc(c.designNote)}</div>
            </div>
        `;
        return { css, html };
    }

    function printBatchChallan(c) {
        const { safeInt } = E();
        if (!c || !c.items || !c.items.length) return IF.toast('Print karne ke liye data nahi hai.');
        let tot = 0;
        const rowsHtml = c.items.map((it, i) => {
            tot += safeInt(it.qty);
            const jwTag = it.jwNo ? `<small style="color:#5A2E3C;">[${IF.esc(it.jwNo)}]</small> ` : '';
            return `<tr><td style="width:42px;">${i + 1}</td><td>${jwTag}<strong>${IF.esc(it.maker)}</strong></td><td>${IF.esc(it.saree)}<br><small>${IF.esc(it.trail)}</small></td><td style="text-align:right; font-weight:bold; width:90px;">${it.qty} Pcs</td></tr>`;
        }).join('');
        openA4Window(`Slip-${c.jwNo || 'JobWork'}`, `
            <div class="hdr">
                <div><h3>INDIAN FABRICS</h3><div style="font-weight:700; margin-top:3px;">${IF.esc(c.title)}</div></div>
                <div style="text-align:right;">
                    ${c.jwNo ? `<div><strong>JobWork No.:</strong> ${IF.esc(c.jwNo)}</div>` : ''}
                    <div><strong>Tarikh:</strong> ${IF.esc(IF.fmtDate(c.date))}</div>
                </div>
            </div>
            <div class="meta"><strong>Party / Worker:</strong> ${IF.esc(c.party)}</div>
            <table><thead><tr><th>#</th><th>KARIGER</th><th>SAREE &amp; TRAIL</th><th style="text-align:right;">PCS</th></tr></thead><tbody>${rowsHtml}</tbody></table>
            <div class="tot">KUL SAREE: ${tot} Pcs</div>
            <div class="sign"><div>हस्ताक्षर मुंशी<br><br>________________</div><div>हस्ताक्षर पाने वाला<br><br>________________</div></div>
        `);
    }

    function printOutstationChallan(c) {
        if (!c || !c.sareeRows?.length) return IF.toast('Print karne ke liye data nahi hai.');
        const p = buildOutstationChallanParts(c);
        openPrintWin(`Challan-${c.jwNo}`, `@page { size: A4 portrait; margin: 10mm; } body { margin: 0; padding: 0; } ${p.css}`, p.html, 850, 780);
    }

    function printPackingSlip(c) {
        if (!c) return IF.toast('Packing slip ke liye data nahi hai.');
        const p = buildOutstationSlipParts(c);
        openPrintWin(`PackingSlip-${c.jwNo}`, `@page { size: A4 portrait; margin: 10mm; } body { margin: 0; padding: 0; } ${p.css}`, p.html, 850, 780);
    }

    function printOutstationBoth(c) {
        if (!c || !c.sareeRows?.length) return IF.toast('Print karne ke liye data nahi hai.');
        const ch = buildOutstationChallanParts(c), sl = buildOutstationSlipParts(c);
        openPrintWin(`Challan+Slip-${c.jwNo}`, `@page challanPage{size:A4 portrait;margin:10mm;} @page slipPage{size:A4 portrait;margin:10mm;} body{margin:0;padding:0;} .pg-challan{page:challanPage;page-break-after:always;} .pg-slip{page:slipPage;} ${ch.css} ${sl.css}`, `<div class="pg-challan">${ch.html}</div><div class="pg-slip">${sl.html}</div>`, 850, 780);
    }

    function printWorkerStatement(w, rows, regFrom, regTo) {
        const { safeArr, safeInt, grpLabel, getFirmProfile } = E();
        const firm = getFirmProfile();
        let fOut = 0, fIn = 0;
        const rHtml = rows.length ? rows.map((r) => {
            const gQ = safeInt(r.gayiQty), aQ = safeInt(r.aayiQty) + safeInt(r.damagePcs);
            fOut += gQ; fIn += aQ;
            const isOut = gQ > 0;
            const items = isOut ? safeArr(r.gayiItems) : safeArr(r.aayiItems);
            const det = items.length ? items.map((it) => `${IF.esc(it.karigar || '-')} · ${IF.esc(it.saree || 'Saree')} (${it.qty} Pc)`).join('<br>') : '-';
            return `<tr>
                <td style="width:88px;">${IF.esc(IF.fmtDate(r.date))}</td>
                <td style="width:95px;"><b>${isOut ? 'OUT' : 'IN'}</b>${r.jwNo ? `<br><small>${IF.esc(r.jwNo)}</small>` : ''}</td>
                <td>${det}</td>
                <td style="text-align:right; width:65px;">${gQ || '-'}</td>
                <td style="text-align:right; width:65px;">${aQ || '-'}</td>
            </tr>`;
        }).join('') : '<tr><td colspan="5" style="text-align:center;">Koi entry nahi mili</td></tr>';

        const rangeTxt = (regFrom || regTo) ? `${IF.fmtDate(regFrom) || '...'} to ${IF.fmtDate(regTo) || '...'}` : 'All Dates';
        openA4Window(`Statement-${w.name}`, `
            <div class="hdr">
                <div><h3>${IF.esc(firm.name || 'INDIAN FABRICS')}</h3><div style="font-size:12px; font-weight:700; margin-top:3px;">${IF.esc(grpLabel(w.group).toUpperCase())} KHATA STATEMENT</div></div>
                <div style="text-align:right; font-size:12px;"><div><strong>Period:</strong> ${IF.esc(rangeTxt)}</div><div><strong>Print Date:</strong> ${IF.esc(IF.fmtDate(IF.today()))}</div></div>
            </div>
            <div class="meta"><strong>Worker:</strong> ${IF.esc(w.name)} (${IF.esc(grpLabel(w.group))})${w.mobile ? ` &nbsp;|&nbsp; <strong>Mob:</strong> ${IF.esc(w.mobile)}` : ''}</div>
            <table>
                <thead><tr><th>TARIKH</th><th>TYPE / JW#</th><th>SAREE &amp; KARIGER DETAIL</th><th style="text-align:right;">OUT</th><th style="text-align:right;">IN/LOTT</th></tr></thead>
                <tbody>${rHtml}</tbody>
                <tfoot><tr><th colspan="3">FILTERED TOTAL (${rows.length} Entries)</th><th style="text-align:right;">${fOut} Pc</th><th style="text-align:right;">${fIn} Pc</th></tr></tfoot>
            </table>
            <div class="tot">OVERALL KHATA — DIYA: ${w.diya} Pcs &nbsp;|&nbsp; AAI: ${w.aai} Pcs &nbsp;|&nbsp; PENDING: ${w.pending} Pcs</div>
            <div class="sign"><div>Worker Signature<br><br>________________</div><div style="text-align:right;">For ${IF.esc(firm.name || 'INDIAN FABRICS')}<br><br>________________</div></div>
        `);
    }

    function printBillReceipt(b, pays, workerObj = {}) {
        const { safeInt, safeNum, safeArr, grpLabel, getFirmProfile } = E();
        const firm = getFirmProfile();
        const baki = Math.max(0, safeNum(b.billAmt) - safeNum(b.paidAmt));
        const jwList = safeArr(b.linkedJwNos).join(', ');
        const payRows = pays.length ? pays.map((p, idx) => `
            <tr>
                <td style="width:42px;">${idx + 1}</td>
                <td>${IF.esc(IF.fmtDate(p.date))}</td>
                <td>${IF.esc(p.mode || 'Cash')}${p.isAdj ? ' (On-Acc Adj)' : ''}</td>
                <td>${IF.esc(p.note || '-')}</td>
                <td style="text-align:right; font-weight:700;">₹ ${safeNum(p.amount).toFixed(2)}</td>
            </tr>`).join('') : `<tr><td colspan="5" style="text-align:center; color:#666;">Abhi koi payment entry nahi hai</td></tr>`;

        openA4Window(`Bill-${b.billNo || 'Receipt'}`, `
            <div class="hdr">
                <div><h3>${IF.esc(firm.name || 'INDIAN FABRICS')}</h3><div style="font-size:11.5px; margin-top:2px;">${IF.esc(firm.address || '')}${firm.mobile ? ` · Mob: ${IF.esc(firm.mobile)}` : ''}${firm.gst ? ` · GSTIN: ${IF.esc(firm.gst)}` : ''}</div></div>
                <div style="text-align:right;"><strong style="font-size:15px; color:#5A2E3C;">JOB WORK BILL RECEIPT</strong><div style="font-size:12px; margin-top:2px;">Bill No: <b>#${IF.esc(b.billNo || '-')}</b><br>Date: <b>${IF.esc(IF.fmtDate(b.date))}</b></div></div>
            </div>
            <div class="meta">
                <div><strong>Job Worker:</strong> ${IF.esc(b.workerName)} (${IF.esc(grpLabel(b.workType || 'cutting'))})${workerObj.mobile ? ` &nbsp;|&nbsp; <strong>Mob:</strong> ${IF.esc(workerObj.mobile)}` : ''}</div>
                <div><strong>Work Detail:</strong> ${IF.esc(b.note || '-')} &nbsp;|&nbsp; <strong>Total Pcs:</strong> ${safeInt(b.pcs)} Pcs${jwList ? `<br><strong>Linked JobWork Nos:</strong> ${IF.esc(jwList)}` : ''}</div>
            </div>
            <table>
                <thead><tr><th>Particulars</th><th style="text-align:right; width:160px;">Amount / Qty</th></tr></thead>
                <tbody>
                    <tr><td>Saree Quantity</td><td style="text-align:right;">${safeInt(b.pcs)} Pcs</td></tr>
                    <tr><td><strong>Total Bill Amount</strong></td><td style="text-align:right;"><strong>₹ ${safeNum(b.billAmt).toFixed(2)}</strong></td></tr>
                    <tr><td>Total Paid / Adjusted</td><td style="text-align:right; color:#15803d;"><strong>₹ ${safeNum(b.paidAmt).toFixed(2)}</strong></td></tr>
                    <tr><td><strong>Balance / Dena Baki</strong></td><td style="text-align:right; color:${baki > 0 ? '#b91c1c' : '#15803d'};"><strong>₹ ${baki.toFixed(2)}</strong></td></tr>
                </tbody>
            </table>
            <div style="font-weight:800; color:#5A2E3C; margin-top:14px; font-size:12.5px;">PAYMENT &amp; ADJUSTMENT HISTORY</div>
            <table><thead><tr><th>#</th><th>Tarikh</th><th>Mode</th><th>Note</th><th style="text-align:right;">Paid (₹)</th></tr></thead><tbody>${payRows}</tbody></table>
            <div class="tot">${baki > 0 ? `BAKI HAI: ₹ ${baki.toFixed(2)}` : 'STATUS: FULL PAID'}</div>
            <div class="sign"><div>Worker Signature<br><br>________________</div><div style="text-align:right;">For ${IF.esc(firm.name || 'INDIAN FABRICS')}<br><br>________________</div></div>
        `);
    }

    function shareWorkerWhatsApp(worker) {
        const { grpLabel, formatTrail } = E();
        if (!worker) return;
        let m = String(worker.mobile || '').replace(/[^0-9]/g, '');
        if (m.length === 11 && m.startsWith('0')) m = m.slice(1);
        if (m.length === 10) m = '91' + m;
        if (!m || m.length < 10) return IF.toast(`⚠️ ${worker.name} ka Mobile No. saved nahi hai!`);

        const details = worker.pendingItems.length
            ? worker.pendingItems.map((p) => `• [${p.jwNo || '-'}] ${p.saree} (${p.maker}): *${p.pcs} Pcs* [${formatTrail(p.doneStages, 'unfinished')}]`).join('\n')
            : '• Koi saree pending nahi';

        const msg = `*INDIAN FABRICS — ${grpLabel(worker.group).toUpperCase()}*\n━━━━━━━━━━━━━━━━━━━\n` +
            `Worker: *${worker.name}*\nTarikh: ${IF.fmtDate(IF.today())}\n━━━━━━━━━━━━━━━━━━━\n` +
            `Diya: ${worker.diya} Pcs | Aai: ${worker.aai} Pcs\n*ABHI BAKI SAREE: ${worker.pending} Pcs*\n\n` +
            `*Pending Detail:*\n${details}\n━━━━━━━━━━━━━━━━━━━`;
        window.open(`https://wa.me/${m}?text=${encodeURIComponent(msg)}`, '_blank');
    }

    Object.assign(IF._JWE, {
        buildOutstationPayloadFromRow,
        openA6Window: openA4Window,
        openA4Window,
        printBatchChallan,
        printOutstationChallan,
        printPackingSlip,
        printOutstationBoth,
        printWorkerStatement,
        printBillReceipt,
        shareWorkerWhatsApp
    });
})();
