(() => {
    'use strict';

    const IF = window.IF = window.IF || {};
    const AUTH_DB_KEY = 'if_auth_cfg';
    const SESSION_KEY = 'if_auth_session_v1';

    const DEFAULT_USER = 'admin';
    const DEFAULT_PASS = 'admin123';
    const DEFAULT_PIN = '998877';

    async function hashText(text) {
        const val = String(text || '');
        if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
            const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(val));
            return 's256:' + Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
        }
        let h1 = 0x811c9dc5;
        let h2 = 0x9e3779b9;
        for (let i = 0; i < val.length; i++) {
            const c = val.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 0x01000193);
            h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
        }
        return 'fb:' + (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
    }

    async function getAuthConfig() {
        let cfg = await IFDB.get(AUTH_DB_KEY);
        if (!cfg || typeof cfg !== 'object' || !cfg.passHash) {
            cfg = {
                username: DEFAULT_USER,
                passHash: await hashText(DEFAULT_PASS),
                pinHash: await hashText(DEFAULT_PIN),
                updatedAt: new Date().toISOString()
            };
            await IFDB.set(AUTH_DB_KEY, cfg);
        }
        return cfg;
    }

    IF.initAuth = async () => {
        await getAuthConfig();
    };

    IF.getAuthUsername = () => {
        const cfg = window.__IFDB_CACHE?.[AUTH_DB_KEY];
        return (cfg && cfg.username) ? cfg.username : DEFAULT_USER;
    };

    IF.isLoggedIn = () => {
        try {
            const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            return Boolean(parsed && parsed.ok === true);
        } catch {
            return false;
        }
    };

    function saveSession(username, keepSignedIn) {
        const payload = JSON.stringify({
            ok: true,
            user: username,
            at: new Date().toISOString()
        });
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        if (keepSignedIn) localStorage.setItem(SESSION_KEY, payload);
        else sessionStorage.setItem(SESSION_KEY, payload);
    }

    IF.setAuthUI = (loggedIn) => {
        const header = document.querySelector('.if-header');
        const main = document.getElementById('if-main');
        const loginWrap = document.getElementById('if-login-screen');
        const logoutBtn = document.getElementById('if-logout-btn');

        if (header) header.style.display = loggedIn ? '' : 'none';
        if (main) main.style.display = loggedIn ? '' : 'none';
        if (logoutBtn) logoutBtn.style.display = loggedIn ? '' : 'none';
        if (loginWrap) loginWrap.style.display = loggedIn ? 'none' : '';
    };

    IF.verifyAdminPassword = async (password) => {
        const cfg = await getAuthConfig();
        const enteredHash = await hashText(password);
        return enteredHash === cfg.passHash;
    };

    IF.updateAdminAuth = async ({ username, newPassword, recoveryPin }) => {
        const cfg = await getAuthConfig();
        const nextCfg = {
            username: String(username || cfg.username || DEFAULT_USER).trim() || DEFAULT_USER,
            passHash: newPassword ? await hashText(newPassword) : cfg.passHash,
            pinHash: recoveryPin ? await hashText(recoveryPin) : cfg.pinHash,
            updatedAt: new Date().toISOString()
        };
        await IFDB.set(AUTH_DB_KEY, nextCfg);
        if (IF.isLoggedIn()) {
            const useLocal = Boolean(localStorage.getItem(SESSION_KEY));
            saveSession(nextCfg.username, useLocal);
        }
        return nextCfg;
    };

    IF.logout = () => {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        const main = document.getElementById('if-main');
        if (main) main.innerHTML = '';
        IF.toast && IF.toast('Logged out successfully');
        IF.openLogin();
    };

    IF.openLogin = (mode = 'signin') => {
        IF.screen = 'login';
        IF.focusOrder = [];
        IF.sideBindings = {};
        IF.listNav = null;
        IF.onCustomFieldEnter = null;
        IF.onFinishForm = null;
        IF.onEsc = () => {};

        IF.setAuthUI(false);

        const wrap = document.getElementById('if-login-screen');
        if (!wrap) return;

        const isReset = mode === 'reset';

        wrap.innerHTML = `
            <div class="if-auth-shell">
                <section class="if-auth-left">
                    <div class="if-auth-left-top">
                        <div class="if-auth-badge">IF</div>
                        <div>
                            <div class="if-auth-brand-name">INDIAN FABRICS</div>
                            <div class="if-auth-brand-sub">A PRODUCT OF SIMPLICITY</div>
                        </div>
                    </div>

                    <div class="if-auth-left-bottom">
                        <div class="if-auth-eyebrow"><span></span> A SMARTER WAY TO MANAGE</div>
                        <h2 class="if-auth-hero-title">Every thread.<br><em>In its place.</em></h2>
                        <p class="if-auth-hero-desc">
                            Bring your saree business together — from inventory and orders to jobwork and sales — in one beautifully organised workspace.
                        </p>
                        <div class="if-auth-hero-foot">
                            <span></span> Clarity in every detail. Control in every step.
                        </div>
                    </div>
                </section>

                <section class="if-auth-right">
                    <div class="if-auth-box">
                        <div class="if-auth-mini-brand">
                            <span class="if-auth-mini-badge">IF</span>
                            <span>INDIAN FABRICS</span>
                        </div>

                        ${isReset ? `
                            <div class="if-auth-kicker">ACCOUNT RECOVERY</div>
                            <h1 class="if-auth-title">Reset Admin Password</h1>
                            <p class="if-auth-sub">Apna Recovery PIN daalkar naya password set karein.</p>

                            <form id="if-reset-form" class="if-auth-form" autocomplete="off">
                                <div class="if-auth-field">
                                    <label for="if-rst-pin">Recovery PIN</label>
                                    <input id="if-rst-pin" type="password" placeholder="Enter your Recovery PIN" required>
                                </div>

                                <div class="if-auth-field">
                                    <label for="if-rst-pass">New Password</label>
                                    <input id="if-rst-pass" type="password" placeholder="Enter new password" minlength="4" required>
                                </div>

                                <div class="if-auth-field">
                                    <label for="if-rst-cfm">Confirm Password</label>
                                    <input id="if-rst-cfm" type="password" placeholder="Re-enter new password" minlength="4" required>
                                </div>

                                <div id="if-auth-err" class="if-auth-err" style="display:none;"></div>

                                <button type="submit" class="if-auth-submit">Reset Password &amp; Sign in →</button>

                                <div class="if-auth-options" style="justify-content:center; margin-top:14px;">
                                    <button type="button" class="if-auth-link" onclick="IF.openLogin('signin')">← Back to Sign in</button>
                                </div>
                            </form>
                        ` : `
                            <div class="if-auth-kicker">WELCOME BACK</div>
                            <h1 class="if-auth-title">Sign in to Indian Fabrics</h1>
                            <p class="if-auth-sub">Enter your account details to access your workspace.</p>

                            <form id="if-login-form" class="if-auth-form">
                                <div class="if-auth-field">
                                    <label for="if-login-user">Username</label>
                                    <input id="if-login-user" type="text" placeholder="Enter your username" autocomplete="username" required>
                                </div>

                                <div class="if-auth-field">
                                    <label for="if-login-pass">Password</label>
                                    <div class="if-auth-pw-wrap">
                                        <input id="if-login-pass" type="password" placeholder="Enter your password" autocomplete="current-password" required>
                                        <button type="button" id="if-login-toggle" class="if-auth-show-btn">Show</button>
                                    </div>
                                </div>

                                <div class="if-auth-options">
                                    <label class="if-auth-remember">
                                        <input id="if-login-remember" type="checkbox" checked>
                                        <span>Keep me signed in</span>
                                    </label>
                                    <button type="button" class="if-auth-link" onclick="IF.openLogin('reset')">Forgot password?</button>
                                </div>

                                <div id="if-auth-err" class="if-auth-err" style="display:none;"></div>

                                <button type="submit" class="if-auth-submit">Sign in →</button>
                            </form>
                        `}

                        <div class="if-auth-foot-note">Secure offline access to your business workspace</div>
                    </div>
                </section>
            </div>
        `;

        const showErr = (msg) => {
            const el = document.getElementById('if-auth-err');
            if (!el) return;
            el.textContent = msg;
            el.style.display = 'block';
        };

        if (!isReset) {
            const userEl = document.getElementById('if-login-user');
            const passEl = document.getElementById('if-login-pass');
            const toggleBtn = document.getElementById('if-login-toggle');
            const form = document.getElementById('if-login-form');

            if (toggleBtn && passEl) {
                toggleBtn.addEventListener('click', () => {
                    const show = passEl.type === 'password';
                    passEl.type = show ? 'text' : 'password';
                    toggleBtn.textContent = show ? 'Hide' : 'Show';
                    passEl.focus();
                });
            }

            if (form) {
                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const u = (userEl?.value || '').trim();
                    const p = passEl?.value || '';
                    const keep = Boolean(document.getElementById('if-login-remember')?.checked);

                    const cfg = await getAuthConfig();
                    const pHash = await hashText(p);

                    if (u.toLowerCase() !== String(cfg.username || '').toLowerCase() || pHash !== cfg.passHash) {
                        showErr('❌ Username ya Password galat hai');
                        passEl?.focus();
                        passEl?.select();
                        return;
                    }

                    saveSession(cfg.username, keep);
                    IF.setAuthUI(true);
                    IF.toast && IF.toast(`✅ Welcome, ${cfg.username}!`);
                    IF.openGateway();
                });
            }

            setTimeout(() => userEl?.focus(), 30);
        } else {
            const form = document.getElementById('if-reset-form');
            const pinEl = document.getElementById('if-rst-pin');
            if (form) {
                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const pin = (pinEl?.value || '').trim();
                    const np = document.getElementById('if-rst-pass')?.value || '';
                    const cp = document.getElementById('if-rst-cfm')?.value || '';

                    const cfg = await getAuthConfig();
                    if (await hashText(pin) !== cfg.pinHash) {
                        showErr('❌ Recovery PIN galat hai');
                        pinEl?.focus();
                        return;
                    }
                    if (np.length < 4) {
                        showErr('❌ Password kam se kam 4 characters ka rakhein');
                        return;
                    }
                    if (np !== cp) {
                        showErr('❌ Dono naye password match nahi ho rahe');
                        return;
                    }

                    await IF.updateAdminAuth({ newPassword: np });
                    saveSession(cfg.username, true);
                    IF.setAuthUI(true);
                    IF.toast && IF.toast('✅ Password reset ho gaya!');
                    IF.openGateway();
                });
            }
            setTimeout(() => pinEl?.focus(), 30);
        }
    };
})();
