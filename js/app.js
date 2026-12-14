(() => {
    'use strict';

    const IF = window.IF = window.IF || {};

    const GW_ITEMS = [
        { k: 'm', label: '🧵 <span class="if-gw-key">M</span>asters', meta: 'Create / Alter Master', fn: () => IF.openMasters() },
        { k: 's', label: '📦 <span class="if-gw-key">S</span>tock In', meta: 'Stock Inward', fn: () => IF.openStockIn() },
        { k: 'j', label: '⚙️ <span class="if-gw-key">J</span>obWork', meta: 'Job Work Trail', fn: () => IF.openJobWork() },
        { k: 'f', label: '✨ <span class="if-gw-key">F</span>inished Stock', meta: 'Finished Stock', fn: () => IF.openFinishedStock() },
        { k: 'o', label: '📝 <span class="if-gw-key">O</span>rder', meta: 'Order Form', fn: () => IF.openOrderForm() },
        { k: 'c', label: '🚚 <span class="if-gw-key">C</span>hallan', meta: 'Challan & Packing', fn: () => IF.openChallan() },
        { k: 'p', label: '👥 <span class="if-gw-key">P</span>arty Register', meta: 'Party Register', fn: () => IF.openPartyRegister() },
        { k: 'b', label: '🏷️ <span class="if-gw-key">B</span>arcode', meta: 'Naming & Barcoding', fn: () => IF.openBarcode() },
        { k: 'd', label: '📖 <span class="if-gw-key">D</span>aybook', meta: 'Day Book', fn: () => IF.openDayBook() },
        { k: 'r', label: '📊 <span class="if-gw-key">R</span>eports', meta: 'Reports & Analysis', fn: () => IF.openReports() },
        { k: 'k', label: '💾 Bac<span class="if-gw-key">k</span>up', meta: 'Backup / Export', fn: () => IFDB.exportAll() },
        { k: 'e', label: '📅 S<span class="if-gw-key">e</span>ssion', meta: 'Session / Import', fn: () => document.getElementById('if-import-file')?.click() },
        { k: 't', label: '⚙️ Se<span class="if-gw-key">t</span>tings', meta: 'System Settings', fn: () => IF.openSettings() }
    ];

    IF.GW_ITEMS = GW_ITEMS;

    IF.openGateway = () => {
        if (typeof IF.isLoggedIn === 'function' && !IF.isLoggedIn()) {
            IF.openLogin && IF.openLogin();
            return;
        }
        IF.setAuthUI && IF.setAuthUI(true);

        IF.screen = 'gateway';
        IF.focusOrder = [];
        IF.sideBindings = {};
        IF.listNav = null;
        IF.onCustomFieldEnter = null;
        IF.onFinishForm = null;
        IF.onEsc = null;

        const main = document.getElementById('if-main');
        if (!main) return;

        main.innerHTML = `
            <div class="if-gw-card">
                <div class="if-gw-head">
                    <span>Main Gateway — Indian Fabrics</span>
                    <span style="font-size:11px; color:var(--if-muted);">↑↓ Arrow · Enter Kholein · Esc Back</span>
                </div>
                <div class="if-gw-sec">Modules</div>
                ${GW_ITEMS.map((it, i) => `
                    <button type="button" class="if-gw-row ${i === IF.gwIdx ? 'active' : ''}" onclick="IF.runGw(${i})">
                        <span>${it.label}</span><small>${IF.esc(it.meta)}</small>
                    </button>
                `).join('')}
                <div class="if-gw-head" style="border-top:1px solid var(--if-border); border-bottom:none; font-size:11px; color:var(--if-muted); font-weight:700;">
                    <span id="if-gw-status">↑ ↓ Arrow · [Enter] Kholein · [Esc] Back</span>
                    <span>a product of simplicity</span>
                </div>
            </div>
        `;
    };

    IF.runGw = (i) => {
        if (!GW_ITEMS[i]) return;
        IF.gwIdx = i;
        GW_ITEMS[i].fn();
    };

    // PWA Install Prompt Handling
    let deferredInstallPrompt = null;

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        const btn = document.getElementById('if-install-btn');
        if (btn) btn.style.display = '';
    });

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        const btn = document.getElementById('if-install-btn');
        if (btn) btn.style.display = 'none';
        if (typeof IF.toast === 'function') {
            IF.toast('Indian Fabrics app install ho gaya!');
        }
    });

    IF.installApp = async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
            deferredInstallPrompt = null;
            const btn = document.getElementById('if-install-btn');
            if (btn) btn.style.display = 'none';
        }
    };

    // Bootstrap
    (async () => {
        await IFDB.init();
        if (typeof IF.initAuth === 'function') {
            await IF.initAuth();
        }
        if (typeof IF.isLoggedIn === 'function' && !IF.isLoggedIn()) {
            IF.openLogin();
        } else {
            IF.setAuthUI && IF.setAuthUI(true);
            IF.openGateway();
        }
    })();
})();
