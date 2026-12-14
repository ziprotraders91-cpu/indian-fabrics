(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    IF.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));

    IF.num = (v) => {
        const n = parseFloat(String(v ?? '').replace(/,/g, '').trim());
        return isNaN(n) || !isFinite(n) ? 0 : n;
    };

    IF.today = () => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    };

    IF.fmtDate = (iso) => {
        const s = String(iso || '').trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
    };

    IF.genId = (prefix = 'id') => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    IF.toast = (msg) => {
        const el = document.getElementById('if-toast-msg');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(el._t);
        el._t = setTimeout(() => el.classList.remove('show'), 2600);
    };

    IF.paginate = (arr, page = 1, size = 25) => {
        const total = arr.length;
        const pages = Math.max(1, Math.ceil(total / size));
        const p = Math.max(1, Math.min(page, pages));
        const start = (p - 1) * size;
        return { rows: arr.slice(start, start + size), page: p, pages, total, start };
    };

    IF.pagerHTML = (pg, fnName) => `
        <div class="if-pager">
            <span>Showing ${pg.total ? pg.start + 1 : 0}-${Math.min(pg.start + 25, pg.total)} of ${pg.total} (25/Page)</span>
            <div style="display:flex; gap:6px; align-items:center;">
                <button type="button" class="if-btn" ${pg.page <= 1 ? 'disabled' : ''} onclick="${fnName}(${pg.page - 1})">◀ Prev</button>
                <span>Page ${pg.page}/${pg.pages}</span>
                <button type="button" class="if-btn" ${pg.page >= pg.pages ? 'disabled' : ''} onclick="${fnName}(${pg.page + 1})">Next ▶</button>
            </div>
        </div>
    `;
})();
