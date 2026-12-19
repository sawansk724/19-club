(() => {
  const DEFAULT_WINNERS = [
    { user: 'Mem***YRT', game: 'Aviator', amount: 48250.0, mult: '19.30x', avatar: '✈️' },
    { user: 'Ri***20', game: 'Mines', amount: 18400.0, mult: '9.20x', avatar: '💎' },
    { user: 'Mem***LG7', game: 'Aviator Turbo', amount: 34540.0, mult: '17.27x', avatar: '🚀' },
    { user: 'Mem***FKK', game: 'Aviator', amount: 16930.0, mult: '8.46x', avatar: '✈️' },
    { user: 'Ani***dav', game: 'Mines', amount: 12070.0, mult: '6.03x', avatar: '💎' },
    { user: 'Mem***YHW', game: 'Aviator Turbo', amount: 9155.0, mult: '4.57x', avatar: '🔥' }
  ];

  const NOTIFICATIONS_DATA = [
    {
      title: 'Protect yourself from Scams!!',
      body: 'Only deposit funds through the official 19° CLUB website and check our verified channels inside the app. We urge our valued members to stay vigilant and protect their assets by verifying official links. Contact 24/7 customer service immediately if you encounter suspicious activity.',
      time: '2026-09-04 11:38:40',
      icon: '📢'
    },
    {
      title: 'Kind Reminder',
      body: 'All players registered on 19° CLUB must bind their bank data or UPI ID. A personal bank account ensures smooth withdrawals. Do not disclose personal login passwords or OTPs to anyone.',
      time: '2026-09-04 16:07:42',
      icon: '📢'
    },
    {
      title: 'Important Notice of Withdrawal Delay',
      body: 'If you have not received your withdrawal within 3 days, please contact our self-service center with your bank statement or UTR so our specialists can assist immediately.',
      time: '2026-09-04 11:42:42',
      icon: '📢'
    },
    {
      title: 'Tips for a Smooth Experience',
      body: 'If you experience slow performance, please ensure a stable internet connection, refresh your wallet balance, or contact our 24/7 support team for assistance.',
      time: '2026-09-04 10:15:00',
      icon: '📢'
    }
  ];

  const INFORMATION_DATA = [
    {
      title: 'Aviator Turbo +500% Live',
      body: 'Experience 10-second rapid rounds on 19° CLUB Aviator Turbo with dual independent Bet/Auto panels and instant INR cashouts.',
      time: '2026-12-17 09:00:00',
      icon: '✈️'
    },
    {
      title: 'Mines 25X Grid Settlement Upgrade',
      body: 'Customize between 1 and 24 mines across the 5×5 board with instant multiplier calculation and zero-delay payouts.',
      time: '2026-12-16 14:20:00',
      icon: '💎'
    }
  ];

  const DEFAULT_API_BASE = 'https://one9-club.onrender.com';

  function resolveApiBase() {
    const override = window.CLUB19_API_BASE || localStorage.getItem('club19_api_base') || '';
    if (override) return String(override).replace(/\/+$/, '');
    const host = window.location?.hostname || '';
    if (host === 'localhost' || host === '127.0.0.1') return '';
    return DEFAULT_API_BASE;
  }

  const Club19 = {
    apiBase: resolveApiBase(),
    state: {
      user: null,
      currentView: 'login',
      toastTimer: null,
      pendingGame: null,
      language: 'EN',
      soundEnabled: true,
      musicEnabled: true,
      animEnabled: true,
      notifTab: 'notification'
    },

    formatINR(val) {
      const n = Number(val || 0);
      return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },

    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },

    showToast(message, type = 'success') {
      const banner = document.getElementById('toastBanner');
      const icon = document.getElementById('toastIcon');
      const text = document.getElementById('toastText');
      if (!banner || !text) return;

      banner.classList.remove('hidden', 'toast-success', 'toast-error');
      banner.classList.add(type === 'error' ? 'toast-error' : 'toast-success');
      if (icon) icon.textContent = type === 'error' ? '!' : '✓';
      text.textContent = message;

      clearTimeout(this.state.toastTimer);
      this.state.toastTimer = setTimeout(() => {
        banner.classList.add('hidden');
      }, 2800);
    },

    normalizeEndpoint(url) {
      if (url === '/api/login') return '/api/auth/login';
      if (url === '/api/register') return '/api/auth/register';
      if (url === '/api/deposit') return '/api/deposits';
      if (url && url.startsWith('/api/user/')) return '/api/me';
      return url;
    },

    buildUrl(url) {
      const normalized = this.normalizeEndpoint(url);
      if (/^https?:\/\//i.test(normalized)) return normalized;
      const base = resolveApiBase();
      return `${base}${normalized.startsWith('/') ? '' : '/'}${normalized}`;
    },

    getToken() {
      return window.ClubAPI?.getToken?.() || localStorage.getItem('club_token') || '';
    },

    setToken(token) {
      if (window.ClubAPI?.setToken) window.ClubAPI.setToken(token || '');
      else if (token) localStorage.setItem('club_token', token);
      else localStorage.removeItem('club_token');
    },

    async api(url, options = {}) {
      const targetUrl = this.buildUrl(url);
      try {
        const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
        const token = this.getToken();
        if (token && !headers.Authorization) {
          headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch(targetUrl, {
          ...options,
          headers
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }
        return data;
      } catch (err) {
        console.error('[Club19] API error:', targetUrl, err.message);
        throw err;
      }
    },

    async submitDeposit(payload) {
      return this.api('/api/deposits', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    normalizeUser(raw) {
      if (!raw) return null;
      const phone = String(raw.phone || '').trim();
      const uid = String(raw.uid || (raw.id ? String(raw.id).replace(/-/g, '').slice(-7) : '5006779'));
      return {
        ...raw,
        id: raw.id || uid,
        uid,
        role: raw.role || 'user',
        username: raw.username || (phone ? `MEMBER_${phone.slice(-4)}` : 'MEMBERNNGLLZZCC'),
        balance: Number(raw.balance ?? 0),
        vipLevel: Number(raw.vipLevel ?? raw.vip_level ?? 1),
        vipExp: Number(raw.vipExp ?? raw.vip_exp ?? 14586),
        lastLogin: raw.lastLogin || raw.last_login || raw.created_at || new Date().toISOString(),
        myInviteCode: raw.myInviteCode || `19C${uid}`,
        bets: Array.isArray(raw.bets) ? raw.bets : [],
        transactions: Array.isArray(raw.transactions) ? raw.transactions : []
      };
    },

    setUser(user) {
      const normalized = this.normalizeUser(user);
      this.state.user = normalized;
      if (normalized) {
        localStorage.setItem('club19_user_id', String(normalized.id));
        localStorage.setItem('club19_user', JSON.stringify(normalized));
      } else {
        localStorage.removeItem('club19_user_id');
        localStorage.removeItem('club19_user');
      }
      this.syncUI();
    },

    async refreshUser(silent = false) {
      if (!this.getToken() && !this.state.user?.id) return null;
      try {
        const data = await this.api('/api/me');
        const merged = { ...(this.state.user || {}), ...(data.user || data || {}) };
        this.setUser(merged);
        if (!silent) this.showToast('Balance synced', 'success');
        return this.state.user;
      } catch (err) {
        if (!silent) this.showToast(err.message, 'error');
        return null;
      }
    },

    syncUI() {
      const u = this.state.user;
      const balStr = this.formatINR(u?.balance || 0);
      ['homeBalance', 'accBalance', 'depBalance', 'wdBalance', 'wdWithdrawableBal', 'connBalancePill', 'aviatorPlatformBalance'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = balStr;
      });

      const rawBal = Number(u?.balance || 0);
      const plainBal = rawBal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const avBalEl = document.getElementById('aviatorBalance');
      if (avBalEl) {
        avBalEl.innerHTML = `<span class="av-bal-num">${plainBal}</span> <span class="av-bal-inr">INR</span>`;
      }
      const minesBalEl = document.getElementById('minesBalance');
      if (minesBalEl) minesBalEl.textContent = rawBal === 0 ? '0 INR' : `${plainBal} INR`;

      const adminRow = document.getElementById('menuAdminRow');
      if (adminRow) {
        adminRow.classList.toggle('hidden', u?.role !== 'admin');
      }

      if (u) {
        const vipLvl = u.vipLevel || 1;
        const accUsername = document.getElementById('accUsername');
        const accUid = document.getElementById('accUid');
        const accVipText = document.getElementById('accVipText');
        const accLastLogin = document.getElementById('accLastLogin');
        const promoCode = document.getElementById('promoInviteCode');
        const promoBets = document.getElementById('promoTotalBets');
        const promoVip = document.getElementById('promoVipBadge');
        const drawerId = document.getElementById('drawerMemberId');
        const minesDrawerId = document.getElementById('minesDrawerId');

        if (accUsername) accUsername.textContent = u.username;
        if (accUid) accUid.textContent = u.uid;
        if (accVipText) accVipText.textContent = `VIP${vipLvl}`;
        if (accLastLogin) {
          const d = new Date(u.lastLogin || Date.now());
          accLastLogin.textContent = Number.isNaN(d.getTime())
            ? String(u.lastLogin || '')
            : d.toISOString().replace('T', ' ').slice(0, 19);
        }
        if (promoCode) promoCode.textContent = u.myInviteCode || `19C${u.uid}`;
        if (promoBets) promoBets.textContent = String((u.bets || []).length);
        if (promoVip) promoVip.textContent = `VIP ${vipLvl}`;
        if (drawerId) drawerId.textContent = `1048900${String(u.uid || '509879').slice(-6)}`;
        if (minesDrawerId) minesDrawerId.textContent = `1048000${String(u.uid || '5006779').slice(-7)}`;

        this.syncArWalletUI(u);
        this.syncVipUI(u);
        this.syncSettingsUI(u);
        this.syncGiftsUI(u);
      }
      this.renderWinningInfo();
    },

    syncArWalletUI(u) {
      const balEl = document.getElementById('arWalletBalVal');
      const statusEl = document.getElementById('arWalletStatusText');
      const btnEl = document.getElementById('activateArWalletBtn');
      const activated = Boolean(u.arWalletActivated);
      if (balEl) {
        const val = activated ? Number(u.balance || 0).toFixed(2) : '0.00';
        balEl.innerHTML = `${val}<span>INR</span>`;
      }
      if (statusEl) {
        statusEl.textContent = activated ? 'Wallet Activated ✓' : 'Wallet is not activated';
        statusEl.classList.toggle('activated', activated);
      }
      if (btnEl) {
        btnEl.textContent = activated ? 'AR Wallet Active ✓' : 'Activate AR Wallet';
        btnEl.disabled = activated;
        btnEl.style.opacity = activated ? '0.72' : '1';
      }
    },

    syncVipUI(u) {
      const lvl = u.vipLevel || 1;
      const exp = u.vipExp ?? 14586;
      const levelAmt = lvl * 60;
      const monthlyAmt = lvl * 3;
      const mapText = {
        vipBadgeHero: `VIP${lvl}`,
        vipUsernameHero: u.username,
        vipExpValue: `${exp} EXP`,
        vipCardTier: `VIP${lvl}`,
        vipDearTier: `VIP${lvl}`,
        vipBenefitsHeading: `VIP${lvl}`,
        vipLevelUpVal: String(levelAmt),
        vipMonthlyVal: String(monthlyAmt),
        btLevelAmt: String(levelAmt),
        btMonthlyAmt: String(monthlyAmt)
      };
      Object.entries(mapText).forEach(([id, txt]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
      });

      const lvlBtn = document.getElementById('claimLevelUpBtn');
      if (lvlBtn) {
        lvlBtn.textContent = u.vipClaimedLevelUp ? 'Received' : `Claim ₹${levelAmt}`;
        lvlBtn.classList.toggle('claimed', Boolean(u.vipClaimedLevelUp));
        lvlBtn.disabled = Boolean(u.vipClaimedLevelUp);
      }
      const monBtn = document.getElementById('claimMonthlyBtn');
      if (monBtn) {
        monBtn.textContent = u.vipClaimedMonthly ? 'Received' : `Claim ₹${monthlyAmt}`;
        monBtn.classList.toggle('claimed', Boolean(u.vipClaimedMonthly));
        monBtn.disabled = Boolean(u.vipClaimedMonthly);
      }

      const histEl = document.getElementById('vipHistoryList');
      if (histEl) {
        const vipRows = (u.transactions || [])
          .filter((t) => String(t.channel || '').includes('VIP'))
          .map((t) => ({
            title: 'Successfully received',
            sub: t.channel,
            time: new Date(t.createdAt).toISOString().replace('T', ' ').slice(0, 19),
            val: `🪙 ${Number(t.amount).toFixed(0)}`,
            ok: true
          }));

        const defaults = [
          { title: 'Successfully received', sub: 'Completion of level maintenance conditions [Monthly bonus]', time: '2026-12-01 01:50:03', val: '🪙 3', ok: true },
          { title: 'Level maintenance', sub: 'Completion of level maintenance conditions [100% Completed]', time: '2026-12-01 00:35:15', val: '0 EXP', ok: false },
          { title: 'Successfully received', sub: 'Completion of level maintenance conditions [Monthly bonus]', time: '2026-11-04 01:24:23', val: '🪙 3', ok: true }
        ];
        histEl.innerHTML = [...vipRows, ...defaults]
          .slice(0, 5)
          .map(
            (r) => `
            <div class="vip-hist-row">
              <div>
                <div style="font-weight:700;color:${r.ok ? '#16a34a' : '#2563eb'};">${this.escapeHtml(r.title)}</div>
                <div style="font-size:11px;color:#6b7280;margin:2px 0;">${this.escapeHtml(r.sub)}</div>
                <div style="font-size:10.5px;color:#9ca3af;">${this.escapeHtml(r.time)}</div>
              </div>
              <strong style="color:#f59e0b;white-space:nowrap;">${this.escapeHtml(r.val)}</strong>
            </div>`
          )
          .join('');
      }
    },

    syncSettingsUI(u) {
      const nickEl = document.getElementById('setNicknameVal');
      const uidEl = document.getElementById('setUidVal');
      const emailEl = document.getElementById('setEmailVal');
      if (nickEl) nickEl.textContent = u.username;
      if (uidEl) uidEl.textContent = u.uid;
      if (emailEl) emailEl.textContent = u.email ? `${u.email} ›` : 'to bind ›';
    },

    syncGiftsUI(u) {
      const list = document.getElementById('giftPageHistoryList');
      if (!list) return;
      const giftTxs = (u.transactions || []).filter((t) => String(t.channel || '').startsWith('Gift Code'));
      if (!giftTxs.length) {
        list.innerHTML = `
          <div class="empty-no-data">
            <div style="font-size:36px;opacity:0.55;">🗒️</div>
            <div>No data</div>
          </div>`;
      } else {
        list.innerHTML = `<div class="history-list">${giftTxs
          .map(
            (t) => `
            <div class="history-item">
              <div>
                <div style="font-weight:700;">${this.escapeHtml(t.channel)}</div>
                <div style="font-size:11px;color:#6b7280;">${new Date(t.createdAt).toLocaleString()}</div>
              </div>
              <strong style="color:#16a34a;">+${this.formatINR(t.amount)}</strong>
            </div>`
          )
          .join('')}</div>`;
      }
    },

    renderNotifications() {
      const container = document.getElementById('notifCardsContainer');
      if (!container) return;
      const items = this.state.notifTab === 'information' ? INFORMATION_DATA : NOTIFICATIONS_DATA;
      container.innerHTML = items
        .map(
          (item) => `
          <div class="notif-card">
            <div class="notif-card-head">
              <span>${item.icon}</span>
              <span>${this.escapeHtml(item.title)}</span>
            </div>
            <div class="notif-card-body">${this.escapeHtml(item.body)}</div>
            <div class="notif-card-time">${this.escapeHtml(item.time)}</div>
          </div>`
        )
        .join('');
    },

    renderWinningInfo() {
      const container = document.getElementById('winningInfoList');
      if (!container) return;

      const userWins = (this.state.user?.bets || [])
        .filter((b) => b.status === 'won' && b.winAmount > 0)
        .slice(0, 3)
        .map((b) => ({
          user: `${(this.state.user.username || 'MEM').slice(0, 4)}***${(this.state.user.uid || '19').slice(-2)}`,
          game: b.game === 'mines' ? 'Mines' : b.mode === 'turbo' ? 'Aviator Turbo' : 'Aviator',
          amount: b.winAmount,
          mult: `${Number(b.multiplier || 1).toFixed(2)}x`,
          avatar: b.game === 'mines' ? '💎' : '✈️'
        }));

      const rows = [...userWins, ...DEFAULT_WINNERS].slice(0, 6);
      container.innerHTML = rows
        .map(
          (item) => `
          <div class="win-row-card">
            <div class="win-row-left">
              <div class="win-avatar">${item.avatar}</div>
              <div>
                <div class="win-user">${this.escapeHtml(item.user)}</div>
                <div class="win-game">Playing <strong>${this.escapeHtml(item.game)}</strong> • ${this.escapeHtml(item.mult)}</div>
              </div>
            </div>
            <div class="win-amount-pill">
              <strong>Receive ${this.formatINR(item.amount)}</strong>
              <span>Winning amount</span>
            </div>
          </div>`
        )
        .join('');
    },

    navigateWithTransition(view) {
      if (view === 'arwallet') {
        const splash = document.getElementById('arSplashOverlay');
        splash?.classList.remove('hidden');
        setTimeout(() => {
          splash?.classList.add('hidden');
          this.navigate('arwallet');
        }, 420);
        return;
      }
      if (['withdraw', 'vip', 'withdraw-history', 'deposit-history'].includes(view)) {
        const loader = document.getElementById('routeSpinnerOverlay');
        loader?.classList.remove('hidden');
        setTimeout(() => {
          loader?.classList.add('hidden');
          this.navigate(view);
        }, 280);
        return;
      }
      this.navigate(view);
    },

    navigate(view) {
      const protectedViews = [
        'home', 'activity', 'promotion', 'account', 'admin',
        'deposit', 'withdraw', 'aviator', 'mines',
        'arwallet', 'vip', 'settings', 'notifications', 'gifts',
        'deposit-history', 'withdraw-history', 'game-history', 'transactions'
      ];
      if (protectedViews.includes(view) && !this.state.user) {
        view = 'login';
      }
      if (view === 'admin' && this.state.user?.role !== 'admin') {
        view = 'account';
      }

      const splash = document.getElementById('arSplashOverlay');
      splash?.classList.add('hidden');
      const loader = document.getElementById('routeSpinnerOverlay');
      loader?.classList.add('hidden');

      if (this.state.currentView === 'aviator' && view !== 'aviator' && window.AviatorGame) {
        window.AviatorGame.onLeave();
      }
      if (this.state.currentView === 'mines' && view !== 'mines' && window.MinesGame) {
        window.MinesGame.onLeave();
      }

      this.state.currentView = view;
      const shell = document.getElementById('appShell');
      shell?.classList.toggle('aviator-active', view === 'aviator');
      shell?.classList.toggle('mines-active', view === 'mines');
      document.querySelectorAll('.view').forEach((el) => el.classList.add('hidden'));
      const target = document.getElementById(`view-${view}`);
      if (target) target.classList.remove('hidden');

      const bottomNav = document.getElementById('bottomNav');
      const showBottomNav = ['home', 'activity', 'promotion', 'account'].includes(view);
      if (bottomNav) {
        bottomNav.classList.toggle('hidden', !showBottomNav);
        document.querySelectorAll('.nav-item[data-nav]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.nav === view);
        });
      }

      const supportOrb = document.getElementById('floatingSupportBtn');
      if (supportOrb) {
        const hideOrb = view === 'aviator' || view === 'mines';
        supportOrb.classList.toggle('hidden', hideOrb);
        supportOrb.style.bottom = showBottomNav
          ? 'calc(84px + env(safe-area-inset-bottom))'
          : 'calc(24px + env(safe-area-inset-bottom))';
      }

      if (['deposit', 'withdraw', 'deposit-history', 'withdraw-history'].includes(view)) {
        window.WalletModule?.syncWalletView();
      }
      if (view === 'game-history') {
        window.WalletModule?.renderGameHistoryView();
      }
      if (view === 'transactions') {
        window.WalletModule?.renderTransactionHistoryView();
      }
      if (view === 'notifications') {
        this.renderNotifications();
      }
      if (view === 'admin') {
        this.loadAdminPanel();
      }
      if (view === 'aviator') {
        window.AviatorGame?.onEnter();
      }
      if (view === 'mines') {
        window.MinesGame?.onEnter();
      }

      window.scrollTo(0, 0);
    },

    async loadAdminPanel() {
      if (this.state.user?.role !== 'admin') return;
      try {
        const [settings, depRes, wdRes] = await Promise.all([
          this.api('/api/settings'),
          this.api('/api/admin/deposits?status=pending'),
          this.api('/api/admin/withdrawals?status=pending')
        ]);

        const upiInp = document.getElementById('adminUpiInput');
        const noteInp = document.getElementById('adminQrNoteInput');
        if (upiInp) upiInp.value = settings.upi_id || '';
        if (noteInp) noteInp.value = settings.qr_note || '';

        const depList = document.getElementById('adminDepositsList');
        const deposits = depRes.deposits || depRes || [];
        if (depList) {
          depList.innerHTML = deposits.length
            ? deposits.map((d) => `
              <div class="history-item">
                <div>
                  <strong>${this.formatINR(d.amount)}</strong> • ${this.escapeHtml(d.utr || 'NO-UTR')}
                  <div style="font-size:11px;color:#6b7280;">User: ${this.escapeHtml(d.user_id || '')}</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn-coral-sm" data-approve-dep="${this.escapeHtml(d.id)}">Approve</button>
                  <button type="button" class="btn-outline-xs" data-reject-dep="${this.escapeHtml(d.id)}">Reject</button>
                </div>
              </div>`).join('')
            : '<div style="font-size:12px;color:#6b7280;">No pending deposits</div>';
        }

        const wdList = document.getElementById('adminWithdrawalsList');
        const withdrawals = wdRes.withdrawals || wdRes || [];
        if (wdList) {
          wdList.innerHTML = withdrawals.length
            ? withdrawals.map((w) => `
              <div class="history-item">
                <div>
                  <strong>${this.formatINR(w.amount)}</strong> • ${this.escapeHtml(w.payout_upi || '')}
                  <div style="font-size:11px;color:#6b7280;">User: ${this.escapeHtml(w.user_id || '')}</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn-coral-sm" data-paid-wd="${this.escapeHtml(w.id)}">Paid</button>
                  <button type="button" class="btn-outline-xs" data-reject-wd="${this.escapeHtml(w.id)}">Reject</button>
                </div>
              </div>`).join('')
            : '<div style="font-size:12px;color:#6b7280;">No pending withdrawals</div>';
        }
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    },

    openModal(title, htmlContent) {
      const overlay = document.getElementById('genericModal');
      const titleEl = document.getElementById('genericModalTitle');
      const bodyEl = document.getElementById('genericModalBody');
      if (!overlay || !titleEl || !bodyEl) return;
      titleEl.textContent = title;
      bodyEl.innerHTML = htmlContent;
      overlay.classList.remove('hidden');
    },

    closeModal() {
      document.getElementById('genericModal')?.classList.add('hidden');
    },

    showPostLoginPopups() {
      const steps = [
        {
          title: 'GIFT CODE',
          body: `
            <div style="font-size:48px;margin-bottom:8px;">🎁</div>
            <p><strong>Your JOY is our PRIORITY ❤️</strong></p>
            <p style="margin-top:8px;">Daily gift codes are waiting for you in the <strong>19° CLUB</strong> Gift Center!</p>
            <p style="margin-top:8px;color:#f95959;font-weight:700;">Use code: 19CLUB500 or WELCOME19</p>
          `
        },
        {
          title: '⚠️ Update for a better experience',
          body: `
            <div style="font-size:42px;margin-bottom:8px;">🚀</div>
            <p><strong>19° CLUB</strong> engine is ready for a faster and smoother experience!</p>
            <p style="margin-top:8px;">Your account, balance, VIP tier, and Aviator & Mines records stay synced across every session.</p>
          `
        },
        {
          title: 'Welcome to 19° CLUB',
          body: `
            <div style="display:inline-flex;align-items:center;gap:8px;background:#fff1f2;color:#f95959;padding:8px 16px;border-radius:999px;font-weight:900;font-size:18px;margin-bottom:10px;">
              <span>19°</span><span>19° CLUB</span>
            </div>
            <p>Welcome to <strong>19° CLUB</strong>! Your entertainment journey starts here.</p>
            <p style="margin-top:8px;">Play <strong>Aviator Classic</strong>, <strong>Aviator Turbo (+500%)</strong>, and <strong>Mines (25X Grid)</strong> with instant INR payouts.</p>
          `
        }
      ];

      let idx = 0;
      const modal = document.getElementById('postLoginModal');
      const titleEl = document.getElementById('postLoginTitle');
      const bodyEl = document.getElementById('postLoginBody');
      const confirmBtn = document.getElementById('postLoginConfirmBtn');

      const renderStep = () => {
        if (idx >= steps.length) {
          modal.classList.add('hidden');
          return;
        }
        titleEl.textContent = steps[idx].title;
        bodyEl.innerHTML = steps[idx].body;
        modal.classList.remove('hidden');
      };

      confirmBtn.onclick = () => {
        idx += 1;
        renderStep();
      };
      renderStep();
    },

    openGameJoinModal(game, mode = 'classic') {
      this.state.pendingGame = { game, mode };
      document.getElementById('gameConfirmModal')?.classList.remove('hidden');
    },

    launchPendingGame() {
      const target = this.state.pendingGame;
      document.getElementById('gameConfirmModal')?.classList.add('hidden');
      if (!target) return;

      const conn = document.getElementById('connectionOverlay');
      const avWrap = document.getElementById('connAviatorWrap');
      const minesWrap = document.getElementById('connMinesWrap');
      const connLogo = document.getElementById('connBrandLogo');
      const splashFill = document.getElementById('minesSplashFill');
      const splashPct = document.getElementById('minesSplashPct');

      if (this._launchTimers) {
        this._launchTimers.forEach((t) => clearTimeout(t));
      }
      this._launchTimers = [];

      if (target.game === 'aviator') {
        window.AviatorGame?.ensureAudioCtx();
        avWrap?.classList.remove('hidden');
        minesWrap?.classList.add('hidden');
        if (connLogo) connLogo.textContent = 'SPRIBE';
        conn?.classList.remove('hidden');

        this._launchTimers.push(
          setTimeout(() => {
            conn?.classList.add('hidden');
            window.AviatorGame?.setMode(target.mode);
            this.navigate('aviator');
          }, 760)
        );
      } else if (target.game === 'mines') {
        window.MinesGame?.ensureAudioCtx();
        avWrap?.classList.add('hidden');
        minesWrap?.classList.remove('hidden');
        if (splashFill) splashFill.style.width = '7%';
        if (splashPct) splashPct.textContent = '7%';
        conn?.classList.remove('hidden');

        const steps = [
          { ms: 220, pct: 38 },
          { ms: 480, pct: 74 },
          { ms: 760, pct: 100 }
        ];
        steps.forEach((st) => {
          this._launchTimers.push(
            setTimeout(() => {
              if (splashFill) splashFill.style.width = `${st.pct}%`;
              if (splashPct) splashPct.textContent = `${st.pct}%`;
            }, st.ms)
          );
        });

        this._launchTimers.push(
          setTimeout(() => {
            conn?.classList.add('hidden');
            this.navigate('mines');
          }, 960)
        );
      }
    },

    openWheelModal() {
      const prizes = [5, 18, 28, 50, 88, 128, 288, 500];
      this.openModal(
        '🎡 Wheel of fortune',
        `
        <div class="wheel-box">
          <div class="wheel-pointer">🔻</div>
          <div id="fortuneWheelCircle" class="wheel-circle">
            <div class="wheel-center-dot">19°</div>
          </div>
          <div style="text-align:center;font-size:12px;color:#6b7280;">
            Spin to win an instant bonus from ₹5 up to <strong>₹500</strong>!
          </div>
          <button type="button" id="spinWheelActionBtn" class="btn-coral-pill btn-full">Spin Now</button>
        </div>
        `
      );

      let spinning = false;
      const spinBtn = document.getElementById('spinWheelActionBtn');
      const wheelEl = document.getElementById('fortuneWheelCircle');
      spinBtn.onclick = async () => {
        if (spinning || !this.state.user) return;
        spinning = true;
        spinBtn.disabled = true;
        spinBtn.textContent = 'Spinning...';

        const chosenIdx = Math.floor(Math.random() * 5);
        const prize = prizes[chosenIdx];
        const deg = 1440 + chosenIdx * 45 + 22;
        wheelEl.style.transform = `rotate(${deg}deg)`;

        try {
          const data = await this.api('/api/bonus/wheel', {
            method: 'POST',
            body: JSON.stringify({ userId: this.state.user.id, prize })
          });
          setTimeout(() => {
            this.setUser(data.user || this.state.user);
            this.showToast(`Wheel won ${this.formatINR(data.prize || prize)}!`, 'success');
            spinBtn.textContent = `Won ${this.formatINR(data.prize || prize)}!`;
            spinning = false;
          }, 2400);
        } catch (err) {
          setTimeout(() => {
            this.showToast(err.message, 'error');
            spinBtn.disabled = false;
            spinBtn.textContent = 'Spin Now';
            spinning = false;
          }, 600);
        }
      };
    },

    openSupportModal() {
      this.openModal(
        '🎧 19° CLUB Self Service Center',
        `
        <div class="history-list">
          <div class="history-item"><span>Deposit Not Receive</span><strong style="color:#f95959;">24/7 Live</strong></div>
          <div class="history-item"><span>Withdrawal Problem</span><strong style="color:#f95959;">Fast Track</strong></div>
          <div class="history-item"><span>Change Login Password</span><strong style="color:#16a34a;">Verified</strong></div>
        </div>
        <p style="margin-top:12px;font-size:12px;color:#6b7280;">Support specialists respond within 10 minutes for all 19° CLUB members.</p>
        `
      );
    },

    async redeemGiftCode(rawCode) {
      if (!this.state.user) return;
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) {
        this.showToast('Please enter a gift code', 'error');
        return;
      }
      try {
        const data = await this.api('/api/bonus/gift-code', {
          method: 'POST',
          body: JSON.stringify({ userId: this.state.user.id, code })
        });
        this.setUser(data.user || this.state.user);
        this.showToast(data.message || 'Gift claimed', 'success');
        const input = document.getElementById('giftCodeInput');
        const pageInput = document.getElementById('giftPageInput');
        if (input) input.value = '';
        if (pageInput) pageInput.value = '';
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    },

    toggleLanguage() {
      this.state.language = this.state.language === 'EN' ? 'HI' : 'EN';
      document.querySelectorAll('.lang-code').forEach((el) => {
        el.textContent = this.state.language;
      });
      const accLang = document.getElementById('accLangVal');
      if (accLang) accLang.textContent = this.state.language === 'EN' ? 'English' : 'हिन्दी';
      this.showToast(`Language switched to ${this.state.language === 'EN' ? 'English' : 'Hindi'}`, 'success');
    },

    bindArWallet() {
      document.getElementById('arBackBtn')?.addEventListener('click', () => this.navigate('account'));
      document.getElementById('arCloseBtn')?.addEventListener('click', () => this.navigate('account'));
      document.getElementById('arRefreshBtn')?.addEventListener('click', () => this.refreshUser(false));
      document.getElementById('howToActivateArBtn')?.addEventListener('click', () => {
        this.openModal(
          'How to activate AR Wallet',
          '<ol class="rules-list"><li>Tap <strong>Activate AR Wallet</strong> below to link your 19° CLUB UID.</li><li>Enjoy 5-second deposits and instant UPI/ARB settlements.</li><li>Manage your AR Wallet anytime from the Account screen.</li></ol>'
        );
      });
      document.getElementById('activateArWalletBtn')?.addEventListener('click', async () => {
        if (!this.state.user) return;
        try {
          const data = await this.api('/api/user/ar-wallet', {
            method: 'POST',
            body: JSON.stringify({ userId: this.state.user.id })
          });
          this.setUser(data.user || { ...this.state.user, arWalletActivated: true });
          this.showToast(data.message || 'AR Wallet activated!', 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
    },

    bindVip() {
      document.getElementById('vipBackBtn')?.addEventListener('click', () => this.navigate('account'));
      document.getElementById('vipRebateDetailBtn')?.addEventListener('click', () => {
        this.openModal('💎 Rebate Rate Details', '<p>Your current <strong>VIP rebate rate is 0.05%</strong> on all Aviator Classic, Aviator Turbo, and Mines 25X rounds.</p>');
      });

      const claimReward = async (rewardType) => {
        if (!this.state.user) return;
        try {
          const data = await this.api('/api/vip/claim', {
            method: 'POST',
            body: JSON.stringify({ userId: this.state.user.id, rewardType })
          });
          this.setUser(data.user || this.state.user);
          this.showToast(data.message || 'Reward claimed', 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      };

      document.getElementById('claimLevelUpBtn')?.addEventListener('click', () => claimReward('level_up'));
      document.getElementById('claimMonthlyBtn')?.addEventListener('click', () => claimReward('monthly'));

      document.querySelectorAll('.vip-htab[data-viptab]').forEach((tab) => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('.vip-htab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          const isHist = tab.dataset.viptab === 'history';
          document.getElementById('vipHistoryList')?.classList.toggle('hidden', !isHist);
          document.getElementById('vipRulesList')?.classList.toggle('hidden', isHist);
        });
      });
    },

    bindAdminPanel() {
      document.getElementById('adminBackBtn')?.addEventListener('click', () => this.navigate('account'));
      document.getElementById('adminRefreshBtn')?.addEventListener('click', () => this.loadAdminPanel());
      document.getElementById('adminSaveSettingsBtn')?.addEventListener('click', async () => {
        const upi_id = document.getElementById('adminUpiInput')?.value.trim() || '';
        const qr_note = document.getElementById('adminQrNoteInput')?.value.trim() || '';
        try {
          await this.api('/api/admin/settings', {
            method: 'PUT',
            body: JSON.stringify({ upi_id, qr_note })
          });
          this.showToast('Settings saved', 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });

      document.getElementById('view-admin')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        try {
          if (btn.dataset.approveDep) {
            await this.api(`/api/admin/deposits/${encodeURIComponent(btn.dataset.approveDep)}/approve`, { method: 'POST' });
            this.showToast('Deposit approved', 'success');
          } else if (btn.dataset.rejectDep) {
            await this.api(`/api/admin/deposits/${encodeURIComponent(btn.dataset.rejectDep)}/reject`, { method: 'POST' });
            this.showToast('Deposit rejected', 'success');
          } else if (btn.dataset.paidWd) {
            await this.api(`/api/admin/withdrawals/${encodeURIComponent(btn.dataset.paidWd)}/paid`, { method: 'POST' });
            this.showToast('Withdrawal marked paid', 'success');
          } else if (btn.dataset.rejectWd) {
            await this.api(`/api/admin/withdrawals/${encodeURIComponent(btn.dataset.rejectWd)}/reject`, { method: 'POST' });
            this.showToast('Withdrawal rejected', 'success');
          } else {
            return;
          }
          await this.loadAdminPanel();
          await this.refreshUser(true);
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
    },

    bindSettingsAndSubpages() {
      document.getElementById('settingsBackBtn')?.addEventListener('click', () => this.navigate('account'));
      document.getElementById('notifBackBtn')?.addEventListener('click', () => this.navigate('account'));
      document.getElementById('giftsBackBtn')?.addEventListener('click', () => this.navigate('account'));

      document.getElementById('setCopyUidBtn')?.addEventListener('click', () => {
        const uid = this.state.user?.uid || '';
        navigator.clipboard?.writeText(uid).catch(() => {});
        this.showToast('UID copied to clipboard', 'success');
      });

      document.getElementById('setAvatarRow')?.addEventListener('click', async () => {
        if (!this.state.user) return;
        const nextId = ((this.state.user.avatarId || 1) % 6) + 1;
        try {
          const data = await this.api('/api/user/profile', {
            method: 'POST',
            body: JSON.stringify({ userId: this.state.user.id, avatarId: nextId })
          });
          this.setUser(data.user || { ...this.state.user, avatarId: nextId });
          this.showToast(`Avatar style #${nextId} saved`, 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });

      document.getElementById('setNicknameRow')?.addEventListener('click', () => {
        if (!this.state.user) return;
        this.openModal(
          'Edit Nickname',
          `
          <div style="display:flex;flex-direction:column;gap:12px;">
            <input id="editNicknameInput" type="text" maxlength="24" value="${this.escapeHtml(this.state.user.username)}" style="padding:10px;border:1px solid #d1d5db;border-radius:10px;" />
            <button type="button" id="saveNicknameBtn" class="btn-coral-pill btn-full">Save Nickname</button>
          </div>`
        );
        document.getElementById('saveNicknameBtn').onclick = async () => {
          const username = document.getElementById('editNicknameInput').value.trim();
          if (username.length < 3) return this.showToast('Nickname must be at least 3 characters', 'error');
          try {
            const data = await this.api('/api/user/profile', {
              method: 'POST',
              body: JSON.stringify({ userId: this.state.user.id, username })
            });
            this.setUser(data.user || { ...this.state.user, username });
            this.closeModal();
            this.showToast('Nickname updated', 'success');
          } catch (err) {
            this.showToast(err.message, 'error');
          }
        };
      });

      document.getElementById('setPasswordRow')?.addEventListener('click', () => {
        if (!this.state.user) return;
        this.openModal(
          'Change Login Password',
          `
          <div style="display:flex;flex-direction:column;gap:12px;">
            <input id="editNewPassInput" type="password" minlength="6" placeholder="Enter new password (min 6 chars)" style="padding:10px;border:1px solid #d1d5db;border-radius:10px;" />
            <button type="button" id="saveNewPassBtn" class="btn-coral-pill btn-full">Update Password</button>
          </div>`
        );
        document.getElementById('saveNewPassBtn').onclick = async () => {
          const newPassword = document.getElementById('editNewPassInput').value;
          if (newPassword.length < 6) return this.showToast('Password must be at least 6 characters', 'error');
          try {
            const data = await this.api('/api/user/profile', {
              method: 'POST',
              body: JSON.stringify({ userId: this.state.user.id, newPassword })
            });
            this.setUser(data.user || this.state.user);
            this.closeModal();
            this.showToast('Login password updated', 'success');
          } catch (err) {
            this.showToast(err.message, 'error');
          }
        };
      });

      document.getElementById('setEmailRow')?.addEventListener('click', () => {
        if (!this.state.user) return;
        this.openModal(
          'Bind Mailbox',
          `
          <div style="display:flex;flex-direction:column;gap:12px;">
            <input id="editBindEmailInput" type="email" value="${this.escapeHtml(this.state.user.email || '')}" placeholder="Enter email address" style="padding:10px;border:1px solid #d1d5db;border-radius:10px;" />
            <button type="button" id="saveBindEmailBtn" class="btn-coral-pill btn-full">Bind Email</button>
          </div>`
        );
        document.getElementById('saveBindEmailBtn').onclick = async () => {
          const email = document.getElementById('editBindEmailInput').value.trim();
          try {
            const data = await this.api('/api/user/profile', {
              method: 'POST',
              body: JSON.stringify({ userId: this.state.user.id, email })
            });
            this.setUser(data.user || { ...this.state.user, email });
            this.closeModal();
            this.showToast('Mailbox bound successfully', 'success');
          } catch (err) {
            this.showToast(err.message, 'error');
          }
        };
      });

      document.querySelectorAll('.notif-tab[data-ntab]').forEach((tab) => {
        tab.addEventListener('click', () => {
          this.state.notifTab = tab.dataset.ntab;
          document.querySelectorAll('.notif-tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          this.renderNotifications();
        });
      });

      document.getElementById('giftPageReceiveBtn')?.addEventListener('click', () => {
        this.redeemGiftCode(document.getElementById('giftPageInput')?.value);
      });
      document.querySelectorAll('.gift-chip-dark[data-code]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const input = document.getElementById('giftPageInput');
          if (input) input.value = chip.dataset.code;
          this.redeemGiftCode(chip.dataset.code);
        });
      });
    },

    bindEvents() {
      this.bindArWallet();
      this.bindVip();
      this.bindAdminPanel();
      this.bindSettingsAndSubpages();

      document.querySelectorAll('.nav-item[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => this.navigate(btn.dataset.nav));
      });
      document.querySelectorAll('.sub-back-btn[data-nav]').forEach((btn) => {
        btn.addEventListener('click', () => this.navigate(btn.dataset.nav));
      });

      document.getElementById('floatingSupportBtn')?.addEventListener('click', () => this.openSupportModal());
      document.getElementById('navGetBonusBtn')?.addEventListener('click', () => this.openWheelModal());
      document.getElementById('openWheelCard')?.addEventListener('click', () => this.openWheelModal());
      document.getElementById('openVipCard')?.addEventListener('click', () => this.navigateWithTransition('vip'));
      document.getElementById('activityWheelBtn')?.addEventListener('click', () => this.openWheelModal());
      document.getElementById('activityVipBtn')?.addEventListener('click', () => this.navigateWithTransition('vip'));
      document.getElementById('activityAviatorBtn')?.addEventListener('click', () => this.openGameJoinModal('aviator', 'turbo'));

      document.querySelectorAll('.cat-pill[data-filter]').forEach((pill) => {
        pill.addEventListener('click', () => {
          document.querySelectorAll('.cat-pill').forEach((p) => p.classList.remove('active'));
          pill.classList.add('active');
          const filter = pill.dataset.filter;
          document.querySelectorAll('.game-card[data-cat]').forEach((card) => {
            const show = filter === 'all' || card.dataset.cat === filter;
            card.classList.toggle('hidden', !show);
          });
        });
      });

      document.getElementById('homeRefreshBalBtn')?.addEventListener('click', () => this.refreshUser(false));
      document.getElementById('accRefreshBtn')?.addEventListener('click', () => this.refreshUser(false));
      document.getElementById('homeDepositBtn')?.addEventListener('click', () => this.navigate('deposit'));
      document.getElementById('homeWithdrawBtn')?.addEventListener('click', () => this.navigateWithTransition('withdraw'));
      document.getElementById('accEnterWalletBtn')?.addEventListener('click', () => this.navigate('deposit'));
      document.getElementById('tileDeposit')?.addEventListener('click', () => this.navigate('deposit'));
      document.getElementById('tileWithdraw')?.addEventListener('click', () => this.navigateWithTransition('withdraw'));
      document.getElementById('tileVip')?.addEventListener('click', () => this.navigateWithTransition('vip'));
      document.getElementById('tileArWallet')?.addEventListener('click', () => this.navigateWithTransition('arwallet'));

      document.getElementById('lobbyInboxBtn')?.addEventListener('click', () => this.openSupportModal());
      document.getElementById('lobbyNotifBtn')?.addEventListener('click', () => {
        this.state.notifTab = 'notification';
        this.navigate('notifications');
      });
      document.getElementById('tickerDetailBtn')?.addEventListener('click', () => {
        this.state.notifTab = 'information';
        this.navigate('notifications');
      });

      document.querySelectorAll('.game-card[data-game]').forEach((card) => {
        card.addEventListener('click', () => {
          this.openGameJoinModal(card.dataset.game, card.dataset.mode || 'classic');
        });
      });

      document.getElementById('gameJoinCancelBtn')?.addEventListener('click', () => {
        document.getElementById('gameConfirmModal')?.classList.add('hidden');
      });
      document.getElementById('gameJoinConfirmBtn')?.addEventListener('click', () => this.launchPendingGame());

      document.getElementById('redeemGiftBtn')?.addEventListener('click', () => {
        this.redeemGiftCode(document.getElementById('giftCodeInput')?.value);
      });
      document.querySelectorAll('.gift-chip[data-code]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const input = document.getElementById('giftCodeInput');
          if (input) input.value = chip.dataset.code;
          this.redeemGiftCode(chip.dataset.code);
        });
      });

      document.getElementById('copyInviteCodeBtn')?.addEventListener('click', () => {
        const code = document.getElementById('promoInviteCode')?.textContent || '';
        navigator.clipboard?.writeText(code).catch(() => {});
        this.showToast('Invite code copied', 'success');
      });

      document.getElementById('copyUidBtn')?.addEventListener('click', () => {
        const uid = this.state.user?.uid || '';
        navigator.clipboard?.writeText(uid).catch(() => {});
        this.showToast('UID copied to clipboard', 'success');
      });

      document.querySelectorAll('.menu-row[data-menu]').forEach((row) => {
        row.addEventListener('click', () => {
          const type = row.dataset.menu;
          if (type === 'admin') {
            this.navigate('admin');
          } else if (type === 'notification') {
            this.state.notifTab = 'notification';
            document.querySelectorAll('.notif-tab').forEach((t) => t.classList.toggle('active', t.dataset.ntab === 'notification'));
            this.navigate('notifications');
          } else if (type === 'gifts') {
            this.navigate('gifts');
          } else if (type === 'coupons') {
            this.openModal('🎟️ My Top-Up Coupons', '<p>No active top-up coupons yet. Deposit ₹500+ to unlock bonus coupons on <strong>19° CLUB</strong>.</p>');
          } else if (type === 'stats') {
            const bets = this.state.user?.bets || [];
            const wagered = bets.reduce((s, b) => s + Number(b.betAmount || 0), 0);
            const won = bets.reduce((s, b) => s + Number(b.winAmount || 0), 0);
            this.openModal(
              '📊 Game Statistics',
              `<div class="history-list">
                <div class="history-item"><span>Total Rounds Played</span><strong>${bets.length}</strong></div>
                <div class="history-item"><span>Total Wagered</span><strong>${this.formatINR(wagered)}</strong></div>
                <div class="history-item"><span>Total Won</span><strong style="color:#16a34a;">${this.formatINR(won)}</strong></div>
              </div>`
            );
          } else if (type === 'language') {
            this.toggleLanguage();
          }
        });
      });

      document.querySelectorAll('.service-item[data-service]').forEach((item) => {
        item.addEventListener('click', () => {
          const srv = item.dataset.service;
          if (srv === 'settings') return this.navigate('settings');
          if (srv === 'support') return this.openSupportModal();
          if (srv === 'announcement') {
            this.state.notifTab = 'information';
            document.querySelectorAll('.notif-tab').forEach((t) => t.classList.toggle('active', t.dataset.ntab === 'information'));
            return this.navigate('notifications');
          }
          const map = {
            feedback: ['📝 Feedback', '<p>Thank you for playing on <strong>19° CLUB</strong>. Share any suggestions with our 24/7 support team anytime.</p>'],
            guide: ["📘 Beginner's Guide", '<p><strong>Aviator:</strong> Place a bet before takeoff and Cash Out before the plane flies away.<br/><br/><strong>Mines:</strong> Tap tiles to collect 💎 diamonds and Cash Out before hitting a 💣 mine.</p>'],
            about: ['ℹ️ About 19° CLUB', '<p><strong>19° CLUB</strong> is a focused mobile-first gaming club featuring Aviator (Classic & Turbo) and Mines (25X Grid).</p>']
          };
          const [t, h] = map[srv] || ['Info', '<p>19° CLUB</p>'];
          this.openModal(t, h);
        });
      });

      document.getElementById('genericModalCloseBtn')?.addEventListener('click', () => this.closeModal());
      document.getElementById('genericModal')?.addEventListener('click', (e) => {
        if (e.target.id === 'genericModal') this.closeModal();
      });

      document.getElementById('logoutBtn')?.addEventListener('click', () => {
        this.setToken('');
        this.setUser(null);
        this.showToast('Logged out successfully', 'success');
        this.navigate('login');
      });
    },

    async init() {
      this.bindEvents();
      window.AuthModule?.init();
      window.WalletModule?.init();
      window.AviatorGame?.init();
      window.MinesGame?.init();

      if (this.getToken()) {
        try {
          const data = await this.api('/api/me');
          const cached = JSON.parse(localStorage.getItem('club19_user') || 'null') || {};
          this.setUser({ ...cached, ...(data.user || data || {}) });
          this.navigate('home');
          return;
        } catch (_err) {
          this.setToken('');
          this.setUser(null);
        }
      }
      this.navigate('login');
    }
  };

  window.Club19 = Club19;
  document.addEventListener('DOMContentLoaded', () => Club19.init());
})();