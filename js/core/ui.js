(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    IF.screen = 'gateway';
    IF.gwIdx = 0;
    IF.pageSize = 25;
    IF.focusOrder = [];
    IF.sideBindings = {};
    IF.sideItems = [];
    IF.sideIdx = -1;
    IF.sideNavigated = false;
    IF.activeSideId = null;
    IF.listNav = null;
    IF.onCustomFieldEnter = null;
    IF.onFinishForm = null;
    IF.onEsc = null;
    IF.lastToast = '';

    function safeCall(fn, label = 'Action', fallback = undefined) {
        if (typeof fn !== 'function') return fallback;
        try {
            const res = fn();
            if (res && typeof res.then === 'function') {
                return res.catch((err) => {
                    console.error(`[IF:${label}]`, err);
                    IF.toast && IF.toast(`⚠️ ${err?.message || 'Kuch error aaya'}`);
                    return fallback;
                });
            }
            return res;
        } catch (err) {
            console.error(`[IF:${label}]`, err);
            IF.toast && IF.toast(`⚠️ ${err?.message || 'Kuch error aaya'}`);
            return fallback;
        }
    }

    IF.renderSide = (title, sub, items, highlightFirst = true) => {
        try {
            IF.sideItems = Array.isArray(items) ? items : [];
            const pre = IF.sideItems.findIndex((x) => x && x.active);
            IF.sideIdx = pre >= 0 ? pre : (highlightFirst && IF.sideItems.length ? 0 : -1);

            const tEl = document.getElementById('if-side-title');
            const sEl = document.getElementById('if-side-sub');
            const lEl = document.getElementById('if-side-items');
            if (!tEl || !lEl) return;

            tEl.textContent = title || 'List';
            if (sEl) sEl.textContent = sub || '';

            if (!IF.sideItems.length) {
                lEl.innerHTML = `<div style="padding:16px; text-align:center; color:#9ca3af; font-size:12px;">Koi list item nahi</div>`;
                return;
            }

            lEl.innerHTML = IF.sideItems.map((it, i) => `
                <div class="if-side-opt ${i === IF.sideIdx ? 'selected' : ''}" data-sidx="${i}" onmousedown="event.preventDefault(); IF.pickSide(${i})">
                    <span>${IF.esc(it?.label ?? '')}</span>
                    <small>${IF.esc(it?.meta || '')}</small>
                </div>
            `).join('');

            lEl.querySelector('.if-side-opt.selected')?.scrollIntoView({ block: 'nearest' });
        } catch (err) {
            console.error('[IF:renderSide]', err);
        }
    };

    IF.pickSide = (idx) => {
        const b = IF.activeSideId ? IF.sideBindings[IF.activeSideId] : null;
        if (!b || !IF.sideItems[idx]) return;
        IF.sideIdx = idx;
        safeCall(() => b.onPick?.(IF.sideItems[idx], idx), 'side.onPick');
    };

    IF.bindFormControls = (cfg = {}) => {
        IF.focusOrder = Array.isArray(cfg.focusOrder) ? cfg.focusOrder : [];
        IF.sideBindings = (cfg.sideBindings && typeof cfg.sideBindings === 'object') ? cfg.sideBindings : {};
        IF.listNav = cfg.listNav || null;
        IF.onFinishForm = typeof cfg.onFinishForm === 'function' ? cfg.onFinishForm : null;
        IF.activeSideId = null;
        IF.sideNavigated = false;

        Object.keys(IF.sideBindings).forEach((fid) => {
            const el = document.getElementById(fid);
            if (!el) return;
            const b = IF.sideBindings[fid];
            if (!b || typeof b.getItems !== 'function') return;

            const refreshSide = (isTyping) => {
                IF.activeSideId = fid;
                const val = el.value || '';
                const items = safeCall(() => b.getItems(val), 'side.getItems', []) || [];
                const trimmed = val.trim();
                const hl = isTyping
                    ? (b.noAutoHighlight ? false : Boolean(trimmed))
                    : !b.noAutoHighlight;
                IF.sideNavigated = isTyping ? Boolean(trimmed) : false;
                IF.renderSide(b.title, `${items.length} Found`, items, hl);
            };
            el.addEventListener('focus', () => refreshSide(false));
            el.addEventListener('click', () => refreshSide(false));
            el.addEventListener('input', () => refreshSide(true));
        });

        IF.focusOrder.forEach((fid) => {
            if (IF.sideBindings[fid]) return;
            const el = document.getElementById(fid);
            if (!el) return;
            el.addEventListener('focus', () => {
                IF.activeSideId = null;
                IF.sideNavigated = false;
                if (typeof cfg.defaultSide === 'function') {
                    safeCall(() => cfg.defaultSide(), 'defaultSide');
                }
            });
        });
    };

    IF.focusField = (id) => {
        if (!id) return;
        setTimeout(() => {
            try {
                const el = document.getElementById(id);
                if (el) {
                    el.focus();
                    if (typeof el.select === 'function' && el.type !== 'date' && el.type !== 'checkbox') {
                        el.select();
                    }
                }
            } catch (_) {}
        }, 15);
    };

    IF.moveFocus = (curId, dir = 1) => {
        const idx = IF.focusOrder.indexOf(curId);
        if (idx < 0) return;
        const nextIdx = idx + dir;
        if (nextIdx >= 0 && nextIdx < IF.focusOrder.length) {
            IF.focusField(IF.focusOrder[nextIdx]);
        } else if (dir > 0 && typeof IF.onFinishForm === 'function') {
            safeCall(() => IF.onFinishForm(), 'onFinishForm');
        }
    };

    IF.askAccept = (yesFn, noFn, msgText = 'Save Record?') => {
        let box = document.getElementById('if-accept-box');
        if (!box) {
            const host = document.getElementById('if-left') || document.querySelector('#if-main .if-card') || document.getElementById('if-main');
            if (!host) return safeCall(yesFn, 'accept.yes');
            box = document.createElement('div');
            box.className = 'if-accept';
            box.id = 'if-accept-box';
            box.innerHTML = `
                <strong id="if-accept-msg">${IF.esc(msgText)}</strong>
                <div style="display:flex; gap:8px;">
                    <button type="button" class="if-btn-gold" id="if-accept-yes">Yes (Y)</button>
                    <button type="button" class="if-btn" id="if-accept-no">No (N)</button>
                </div>
            `;
            host.appendChild(box);
        } else {
            const mEl = document.getElementById('if-accept-msg');
            if (mEl && msgText) mEl.textContent = msgText;
        }

        box.style.display = 'flex';
        IF._acceptYes = yesFn;
        IF._acceptNo = noFn || (() => { box.style.display = 'none'; });

        const yesBtn = document.getElementById('if-accept-yes');
        const noBtn = document.getElementById('if-accept-no');
        if (yesBtn) {
            yesBtn.onclick = () => {
                box.style.display = 'none';
                safeCall(IF._acceptYes, 'accept.yes');
            };
        }
        if (noBtn) {
            noBtn.onclick = () => {
                box.style.display = 'none';
                safeCall(IF._acceptNo, 'accept.no');
            };
        }
        setTimeout(() => yesBtn?.focus(), 15);
    };

    IF.renderShell = (headLeftHTML, leftBodyHTML, footLeft = '[Enter] Agla Box · [Shift+Enter] Pichhla Box · [Ctrl+Enter] Save · [Esc] Back', hideSidePanel = false) => {
        const sec = document.getElementById('if-main');
        if (!sec) return;

        // Reset previous screen form/list handlers cleanly
        IF.focusOrder = [];
        IF.sideBindings = {};
        IF.sideItems = [];
        IF.sideIdx = -1;
        IF.sideNavigated = false;
        IF.activeSideId = null;
        IF.listNav = null;
        IF.onFinishForm = null;
        IF._acceptYes = null;
        IF._acceptNo = null;

        const msg = IF.lastToast || footLeft;
        IF.lastToast = '';

        sec.innerHTML = `
            <div class="if-card">
                <div class="if-head">
                    <div class="if-head-l">${headLeftHTML}</div>
                    <button type="button" class="if-btn" onclick="IF.handleEsc()">← [Esc] Back</button>
                </div>
                ${hideSidePanel
                    ? `<div class="if-body no-side"><div id="if-left">${leftBodyHTML}</div></div>`
                    : `<div class="if-body">
                            <div id="if-left">${leftBodyHTML}</div>
                            <div class="if-side-box">
                                <div class="if-side-head"><span id="if-side-title">List</span><small id="if-side-sub">Select</small></div>
                                <div class="if-side-list" id="if-side-items"></div>
                            </div>
                       </div>`
                }
                <div class="if-foot">
                    <span id="if-foot-msg">${IF.esc(msg)}</span>
                    <span>Indian Fabrics · Tally Mode</span>
                </div>
            </div>
        `;
    };

    IF.handleEsc = () => {
        const acc = document.getElementById('if-accept-box');
        if (acc && acc.style.display === 'flex') {
            acc.style.display = 'none';
            safeCall(IF._acceptNo, 'accept.esc');
            return;
        }
        if (typeof IF.onEsc === 'function') safeCall(IF.onEsc, 'onEsc');
        else if (typeof IF.openGateway === 'function') IF.openGateway();
    };

    if (!window._ifKeydownBound) {
        window._ifKeydownBound = true;
        document.addEventListener('keydown', (e) => {
            if (!e || !e.key) return;

            const main = document.getElementById('if-main');
            if (!main) return;

            if (IF.screen === 'login') return;

            // 1. GATEWAY NAVIGATION
            if (IF.screen === 'gateway') {
                const items = IF.GW_ITEMS || [];
                if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return; }
                if (e.key === 'ArrowDown' && items.length) {
                    e.preventDefault(); e.stopImmediatePropagation();
                    IF.gwIdx = (IF.gwIdx + 1) % items.length;
                    IF.openGateway();
                    return;
                }
                if (e.key === 'ArrowUp' && items.length) {
                    e.preventDefault(); e.stopImmediatePropagation();
                    IF.gwIdx = (IF.gwIdx - 1 + items.length) % items.length;
                    IF.openGateway();
                    return;
                }
                if (e.key === 'Enter' && items.length) {
                    e.preventDefault(); e.stopImmediatePropagation();
                    safeCall(() => IF.runGw(IF.gwIdx), 'gateway.enter');
                    return;
                }
                if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1) {
                    const idx = items.findIndex((x) => x.k === e.key.toLowerCase());
                    if (idx >= 0) {
                        e.preventDefault(); e.stopImmediatePropagation();
                        safeCall(() => IF.runGw(idx), 'gateway.key');
                    }
                }
                return;
            }

            // 2. ESCAPE (ALWAYS HIERARCHICAL)
            if (e.key === 'Escape') {
                e.preventDefault(); e.stopImmediatePropagation();
                IF.handleEsc();
                return;
            }

            const activeEl = document.activeElement;
            const activeId = activeEl?.id || '';

            // 3. ACCEPT? CONFIRMATION BAR [Y / Enter / N / ArrowLeft-Right]
            const acc = document.getElementById('if-accept-box');
            if (acc && acc.style.display === 'flex') {
                const keyLow = e.key.toLowerCase();
                if (!e.ctrlKey && !e.altKey && !e.metaKey && keyLow === 'y') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    acc.style.display = 'none';
                    safeCall(IF._acceptYes, 'accept.y');
                    return;
                }
                if (!e.ctrlKey && !e.altKey && !e.metaKey && keyLow === 'n') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    acc.style.display = 'none';
                    safeCall(IF._acceptNo, 'accept.n');
                    return;
                }
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    const btns = Array.from(acc.querySelectorAll('button')).filter((b) => b.style.display !== 'none');
                    if (btns.length > 1) {
                        e.preventDefault(); e.stopImmediatePropagation();
                        const cur = btns.indexOf(activeEl);
                        const nxt = e.key === 'ArrowRight'
                            ? (cur + 1) % btns.length
                            : (cur - 1 + btns.length) % btns.length;
                        btns[nxt]?.focus();
                        return;
                    }
                }
                if (e.key === 'Enter') {
                    const insideAccBtn = activeEl?.tagName === 'BUTTON' && acc.contains(activeEl);
                    if (insideAccBtn && activeId !== 'if-accept-yes') {
                        e.preventDefault(); e.stopImmediatePropagation();
                        activeEl.click();
                        return;
                    }
                    e.preventDefault(); e.stopImmediatePropagation();
                    acc.style.display = 'none';
                    safeCall(IF._acceptYes, 'accept.enter');
                    return;
                }
            }

            // 4. CTRL + ENTER / CTRL + A -> SAVE
            if (e.ctrlKey && (e.key === 'Enter' || e.key.toLowerCase() === 'a')) {
                if (typeof IF.onFinishForm === 'function') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    safeCall(IF.onFinishForm, 'onFinishForm');
                    return;
                }
            }

            // 5. SHIFT + ENTER -> PREVIOUS FIELD
            if (e.key === 'Enter' && e.shiftKey && activeId && IF.focusOrder.includes(activeId)) {
                e.preventDefault(); e.stopImmediatePropagation();
                IF.moveFocus(activeId, -1);
                return;
            }

            // 6. REGULAR BUTTON ENTER / SPACE
            if (activeEl?.tagName === 'BUTTON' && !activeEl.classList.contains('if-choice-btn') && !activeEl.classList.contains('if-gw-row')) {
                if (e.key === 'Enter') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    activeEl.click();
                    return;
                }
            }

            // 7. RIGHT-SIDE TALLY LIST PICKER (ArrowUp/Down + Enter)
            if (activeId && IF.sideBindings[activeId]) {
                IF.activeSideId = activeId;
                const b = IF.sideBindings[activeId];
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    if (!IF.sideItems.length) return;
                    e.preventDefault(); e.stopImmediatePropagation();
                    IF.sideNavigated = true;
                    if (IF.sideIdx < 0) IF.sideIdx = (e.key === 'ArrowDown') ? 0 : (IF.sideItems.length - 1);
                    else IF.sideIdx = e.key === 'ArrowDown'
                        ? (IF.sideIdx + 1) % IF.sideItems.length
                        : (IF.sideIdx - 1 + IF.sideItems.length) % IF.sideItems.length;

                    const opts = Array.from(document.querySelectorAll('#if-side-items .if-side-opt'));
                    opts.forEach((o, i) => o.classList.toggle('selected', i === IF.sideIdx));
                    opts[IF.sideIdx]?.scrollIntoView({ block: 'nearest' });
                    return;
                }
                if (e.key === 'Enter') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    const valTrim = String(activeEl.value || '').trim();
                    if (typeof b.onEmptyEnter === 'function' && !valTrim && !IF.sideNavigated) {
                        safeCall(b.onEmptyEnter, 'side.onEmptyEnter');
                        return;
                    }
                    if (IF.sideIdx >= 0 && IF.sideItems[IF.sideIdx]) {
                        IF.pickSide(IF.sideIdx);
                    } else {
                        IF.moveFocus(activeId, 1);
                    }
                    return;
                }
            }

            // 8. MENU / TABLE LIST NAVIGATION + SINGLE-KEY CHOICE SHORTCUTS
            if (IF.listNav) {
                const rows = Array.from(document.querySelectorAll(IF.listNav.selector));
                const inSearch = Boolean(IF.listNav.searchId && activeId === IF.listNav.searchId);
                const onChoice = Boolean(activeEl?.classList.contains('if-choice-btn'));
                const typing = Boolean(activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA'));
                const inAccept = Boolean(acc && acc.style.display === 'flex');

                if (!typing && !inAccept && e.key === '/' && IF.listNav.searchId) {
                    const sEl = document.getElementById(IF.listNav.searchId);
                    if (sEl) { e.preventDefault(); e.stopImmediatePropagation(); sEl.focus(); sEl.select(); return; }
                }

                const canNav = !inAccept && (inSearch || onChoice || !typing);
                if (rows.length && canNav) {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault(); e.stopImmediatePropagation();
                        if (activeEl?.tagName === 'BUTTON' && !onChoice) activeEl.blur();
                        let cur = Number(IF.listNav.getIdx?.() ?? 0);
                        if (!Number.isFinite(cur) || cur < 0) cur = 0;
                        cur = e.key === 'ArrowDown' ? (cur + 1) % rows.length : (cur - 1 + rows.length) % rows.length;
                        IF.listNav.setIdx?.(cur);
                        rows.forEach((r, i) => r.classList.toggle('active', i === cur));
                        rows[cur]?.scrollIntoView({ block: 'nearest' });
                        if (typeof IF.listNav.onHighlight === 'function') {
                            safeCall(() => IF.listNav.onHighlight(cur), 'listNav.onHighlight');
                        }
                        return;
                    }
                    if (e.key === 'Enter' && (inSearch || onChoice || activeEl === document.body || !activeEl || activeEl.tagName === 'TR')) {
                        e.preventDefault(); e.stopImmediatePropagation();
                        const idx = Number(IF.listNav.getIdx?.() ?? 0);
                        safeCall(() => IF.listNav.onEnter?.(idx), 'listNav.onEnter');
                        return;
                    }
                }

                if (!typing && !inAccept && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1 && typeof IF.listNav.onKey === 'function') {
                    const handled = safeCall(() => IF.listNav.onKey(e.key.toLowerCase()), 'listNav.onKey', false);
                    if (handled) {
                        e.preventDefault(); e.stopImmediatePropagation();
                        return;
                    }
                }
            }

            // 9. STANDARD FOCUS ORDER (Enter / ArrowUp / ArrowDown)
            if (activeId && IF.focusOrder.includes(activeId)) {
                if (e.key === 'Enter') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    if (typeof IF.onCustomFieldEnter === 'function') {
                        const handled = safeCall(() => IF.onCustomFieldEnter(activeId), 'onCustomFieldEnter', false);
                        if (handled) return;
                    }
                    IF.moveFocus(activeId, 1);
                    return;
                }
                if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && activeEl.tagName !== 'SELECT') {
                    e.preventDefault(); e.stopImmediatePropagation();
                    IF.moveFocus(activeId, e.key === 'ArrowDown' ? 1 : -1);
                }
            }
        }, true);
    }
})();
