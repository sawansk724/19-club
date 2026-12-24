(() => {
  const MODES = [
    { sec: 30, label: 'WinGo\n30sec' },
    { sec: 60, label: 'WinGo\n1Min' },
    { sec: 180, label: 'WinGo\n3Min' },
    { sec: 300, label: 'WinGo\n5Min' }
  ];

  const STRATEGIES = [
    { title: 'BigSmall', followers: 2602, badge: 'martingale', roi: '+97.55%', profit: '₹112,876,034.67', pickType: 'size', pickValue: 'Big' },
    { title: 'BigSmall', followers: 269, badge: 'martingale', roi: '+96%', profit: '₹10,143,670.00', pickType: 'size', pickValue: 'Small' },
    { title: 'Color', followers: 111, badge: 'martingale', roi: '+120.5%', profit: '₹1,332,119.66', pickType: 'color', pickValue: 'Red' },
    { title: 'Color', followers: 228, badge: 'martingale', roi: '+341%', profit: '₹3,202,708.51', pickType: 'color', pickValue: 'Green' }
  ];

  const state = {
    mode: 300,
    tab: 'history',
    page: 1,
    totalPages: 50,
    remaining: 300,
    period: '',
    balls: [3, 1, 4, 9, 8],
    history: [],
    chartHistory: [],
    multiplier: 1,
    draft: null,
    balanceUnit: 1,
    quantity: 1,
    agreed: true,
    pollTimer: null
  };

  function clockSvg(active) {
    const stroke = active ? '#ffffff' : '#9ca3af';
    const fill = active ? 'rgba(255,255,255,0.22)' : '#e5e7eb';
    return `
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill="${fill}" />
        <circle cx="18" cy="18" r="13" fill="none" stroke="${stroke}" stroke-width="2" />
        <line x1="18" y1="18" x2="18" y2="10" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
        <line x1="18" y1="18" x2="24" y2="18" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
        <circle cx="18" cy="18" r="2" fill="${stroke}" />
      </svg>
    `;
  }

  function ballClass(n) {
    if (n === 0) return 'wg-ball-0';
    if (n === 5) return 'wg-ball-5';
    return n % 2 === 0 ? 'wg-ball-even' : 'wg-ball-odd';
  }

  function getBalanceText() {
    const bal = window.Club19?.state?.user?.balance;
    const num = Number(bal ?? 0);
    return `₹${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
  }

  function renderShell(root) {
    root.innerHTML = `
      <div class="wg-wrap">
        <div class="wg-hero">
          <div class="wg-top-bar">
            <button type="button" class="wg-back-link" id="wgTopBackBtn" aria-label="Back">‹</button>
            <div class="wg-brand-pill"><span class="wg-brand-ring">19°</span><span>19° CLUB</span></div>
            <div class="wg-top-icons">
              <button type="button" class="wg-icon-btn" id="wgSupportBtn" aria-label="Support">🎧</button>
              <button type="button" class="wg-icon-btn" id="wgSoundBtn" aria-label="Sound">♪</button>
            </div>
          </div>

          <div class="wg-wallet-card">
            <div class="wg-bal-row">
              <span id="wgWalletBal">${getBalanceText()}</span>
              <button type="button" class="wg-refresh-btn" id="wgRefreshBalBtn" aria-label="Refresh">↻</button>
            </div>
            <div class="wg-bal-sub">💳 Wallet balance</div>
            <div class="wg-wallet-actions">
              <button type="button" class="wg-btn-withdraw" id="wgWithdrawBtn">Withdraw</button>
              <button type="button" class="wg-btn-deposit" id="wgDepositBtn">Deposit</button>
            </div>
          </div>
        </div>

        <div class="wg-notice">
          <span style="color:#f26b6b">🔊</span>
          <span class="wg-notice-txt">All players registered on this platform must bind their bank data for instant INR settlement.</span>
          <button type="button" class="wg-detail-btn" id="wgDetailBtn">🔥 Detail</button>
        </div>

        <div class="wg-modes">
          ${MODES.map((m) => {
            const active = m.sec === state.mode;
            return `
              <button class="wg-mode-btn ${active ? 'active' : ''}" data-mode="${m.sec}">
                ${clockSvg(active)}
                <span>${m.label.replace('\n', '<br>')}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="wg-timer-card">
          <div class="wg-timer-left">
            <button id="wgHowBtn" class="wg-howto-btn">📄 How to play</button>
            <div class="wg-mode-title" id="wgModeTitle">WinGo 5Min</div>
            <div class="wg-balls" id="wgBalls"></div>
          </div>
          <div class="wg-timer-right">
            <div style="font-size:13px;font-weight:700">Time remaining</div>
            <div class="wg-clock" id="wgClock"><span>0</span><span>0</span>:<span>5</span><span>4</span></div>
            <div id="wgPeriod" class="wg-period-num"></div>
          </div>
        </div>

        <div class="wg-colors">
          <button class="wg-cbtn green" data-pick="color:Green">Green</button>
          <button class="wg-cbtn violet" data-pick="color:Violet">Violet</button>
          <button class="wg-cbtn red" data-pick="color:Red">Red</button>
        </div>

        <div class="wg-numbers">
          ${Array.from({ length: 10 }, (_, n) => `<button class="wg-num ${ballClass(n)}" data-pick="number:${n}"><span>${n}</span></button>`).join('')}
        </div>

        <div class="wg-mult-row">
          <button class="wg-pill" id="wgRandomBtn">Random</button>
          ${[1, 5, 10, 20, 50, 100].map((x) => `<button class="wg-pill ${state.multiplier === x ? 'active' : ''}" data-mult="${x}">X${x}</button>`).join('')}
        </div>

        <div class="wg-bs-row">
          <button class="wg-big" data-pick="size:Big">Big</button>
          <button class="wg-small" data-pick="size:Small">Small</button>
        </div>

        <div class="wg-tabs">
          <button class="wg-tab ${state.tab === 'history' ? 'active' : ''}" data-tab="history">Game history</button>
          <button class="wg-tab ${state.tab === 'chart' ? 'active' : ''}" data-tab="chart">Chart</button>
          <button class="wg-tab ${state.tab === 'strategy' ? 'active' : ''}" data-tab="strategy">Follow Strategy</button>
        </div>
        <div id="wgTabBody"></div>
      </div>

      <button type="button" class="wg-float-chat" id="wgFloatChatBtn" aria-label="Chat">💬</button>
      <div class="wg-flip-overlay" id="wgFlip"><div class="wg-flip-card">0</div><div class="wg-flip-card" id="wgFlipSec">5</div></div>
      <div class="wg-sheet-backdrop" id="wgSheet"><div class="wg-sheet" id="wgSheetBox"></div></div>
    `;
    bindEvents(root);
  }

  function openSheet(pickType, pickValue) {
    state.draft = { pickType, pickValue };
    state.balanceUnit = 1;
    state.quantity = state.multiplier || 1;
    renderSheet();
    document.getElementById('wgSheet')?.classList.add('show');
  }

  function renderSheet() {
    if (!state.draft) return;
    const { pickType, pickValue } = state.draft;
    const headerColor =
      pickValue === 'Green' ? '#18b660' :
      pickValue === 'Violet' ? '#9b51e0' :
      pickValue === 'Small' ? '#5b8def' :
      pickValue === 'Big' ? '#f59e0b' : '#f25a5a';
    const box = document.getElementById('wgSheetBox');
    if (!box) return;
    const total = (state.balanceUnit * state.quantity).toFixed(2);

    box.innerHTML = `
      <div class="wg-sheet-head" style="background:${headerColor}">Select ${pickValue}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <span style="font-weight:700;font-size:13px">Balance</span>
        <div style="display:flex;gap:6px">${[1, 10, 100, 1000].map((u) => `<button class="wg-pill ${state.balanceUnit === u ? 'active' : ''}" data-unit="${u}">${u}</button>`).join('')}</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <span style="font-weight:700;font-size:13px">Quantity</span>
        <div style="display:flex;gap:6px;align-items:center">
          <button class="wg-pill" id="wgQtyMinus">-</button>
          <input id="wgQtyInput" type="number" min="1" value="${state.quantity}" style="width:70px;text-align:center;padding:6px;border-radius:8px;border:1px solid #d0d5dd;font-weight:700">
          <button class="wg-pill" id="wgQtyPlus">+</button>
        </div>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:10px;overflow-x:auto">${[1, 5, 10, 20, 50, 100].map((x) => `<button class="wg-pill ${state.quantity === x ? 'active' : ''}" data-qmult="${x}">X${x}</button>`).join('')}</div>
      <label style="display:flex;gap:6px;align-items:center;font-size:12px">
        <input id="wgAgree" type="checkbox" ${state.agreed ? 'checked' : ''}> I agree <a href="#" id="wgRulesLink" style="color:#f24b59">《Pre-sale rules》</a>
      </label>
      <div class="wg-sheet-foot">
        <button id="wgCancelBtn" style="background:#f2f4f7;color:#344054">Cancel</button>
        <button id="wgConfirmBtn" style="background:${headerColor};color:#fff">Total amount ₹${total}</button>
      </div>
    `;

    box.querySelectorAll('[data-unit]').forEach((b) => b.addEventListener('click', () => { state.balanceUnit = Number(b.dataset.unit); renderSheet(); }));
    box.querySelectorAll('[data-qmult]').forEach((b) => b.addEventListener('click', () => { state.quantity = Number(b.dataset.qmult); renderSheet(); }));
    document.getElementById('wgQtyMinus')?.addEventListener('click', () => { state.quantity = Math.max(1, state.quantity - 1); renderSheet(); });
    document.getElementById('wgQtyPlus')?.addEventListener('click', () => { state.quantity += 1; renderSheet(); });
    document.getElementById('wgQtyInput')?.addEventListener('change', (e) => { state.quantity = Math.max(1, Number(e.target.value || 1)); renderSheet(); });
    document.getElementById('wgAgree')?.addEventListener('change', (e) => { state.agreed = e.target.checked; });
    document.getElementById('wgRulesLink')?.addEventListener('click', (e) => { e.preventDefault(); alert('Pre-sale rules: Bets settle automatically at round close.'); });
    document.getElementById('wgCancelBtn')?.addEventListener('click', () => document.getElementById('wgSheet')?.classList.remove('show'));
    document.getElementById('wgConfirmBtn')?.addEventListener('click', () => submitBet(pickType, pickValue));
  }

  async function submitBet(pickType, pickValue) {
    if (!state.agreed) return alert('Please agree to Pre-sale rules.');
    const token = localStorage.getItem('club_token') || localStorage.getItem('club19_token') || window.Club19?.state?.token;
    if (!token) return alert('Please login first to place a bet.');
    const res = await fetch('/api/wingo/bet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode: state.mode, pickType, pickValue, balanceUnit: state.balanceUnit, quantity: state.quantity })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Bet failed');
    if (data.user && window.Club19) {
      window.Club19.state.user = data.user;
      window.Club19.renderAuth?.();
    }
    const balEl = document.getElementById('wgWalletBal');
    if (balEl && data.user) balEl.textContent = `₹${Number(data.user.balance || 0).toFixed(2)}`;
    document.getElementById('wgSheet')?.classList.remove('show');
    alert(`Bet placed: ₹${data.amount} on ${pickValue}`);
  }

  function renderTab() {
    const body = document.getElementById('wgTabBody');
    if (!body) return;
    if (state.tab === 'history') {
      body.innerHTML = `
        <table class="wg-table"><thead><tr><th>Period</th><th>Number</th><th>Big Small</th><th>Color</th></tr></thead><tbody>
          ${state.history.map((r) => `<tr><td>${r.period}</td><td style="font-weight:800;color:${r.number >= 5 ? '#f24b59' : '#18b660'}">${r.number}</td><td>${r.bigSmall}</td><td>${r.colors.map((c) => `<span class="wg-ball" style="width:12px;height:12px;border:0;background:${c === 'Green' ? '#18b660' : c === 'Violet' ? '#9b51e0' : '#f24b59'}"></span>`).join(' ')}</td></tr>`).join('')}
        </tbody></table>
        <div class="wg-pager">
          <button class="wg-pill" id="wgPrevPage">&lt;</button><span>${state.page}/${state.totalPages}</span><button class="wg-pill" id="wgNextPage">&gt;</button>
        </div>`;
      document.getElementById('wgPrevPage')?.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; syncState(); } });
      document.getElementById('wgNextPage')?.addEventListener('click', () => { if (state.page < state.totalPages) { state.page += 1; syncState(); } });
    } else if (state.tab === 'chart') {
      const rows = state.chartHistory.slice(0, 12);
      body.innerHTML = `<div style="background:#fff;padding:10px;font-size:12px">
        ${rows.map((r) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #f2f4f7"><span>${r.period}</span><span style="display:flex;gap:5px">${Array.from({ length: 10 }, (_, n) => `<span class="wg-ball ${n === r.number ? ballClass(n) : ''}" style="width:18px;height:18px;font-size:10px;border:0;background:${n === r.number ? '' : '#eef2f6'};color:${n === r.number ? '#fff' : '#667085'}">${n}</span>`).join('')}</span><span class="wg-ball" style="width:20px;height:20px;font-size:11px;border:0;background:${r.bigSmall === 'Big' ? '#f59e0b' : '#5b8def'}">${r.bigSmall[0]}</span></div>`).join('')}
      </div>`;
    } else {
      body.innerHTML = `<div style="padding:10px;display:grid;gap:10px">
        ${STRATEGIES.map((s) => `<div style="background:#fff;border-radius:12px;padding:12px;box-shadow:0 2px 8px rgba(0,0,0,.05)">
          <div style="display:flex;justify-content:space-between;font-weight:800"><span>${s.title}</span><span style="color:#f24b59">${s.roi}</span></div>
          <div style="font-size:12px;color:#667085;margin:6px 0">Followers: ${s.followers} · ${s.badge} · Profit: ${s.profit}</div>
          <button class="wg-cbtn red" style="width:100%" data-strat="${s.pickType}:${s.pickValue}">Follow Strategy</button>
        </div>`).join('')}
      </div>`;
      body.querySelectorAll('[data-strat]').forEach((b) => b.addEventListener('click', () => {
        const [t, v] = b.dataset.strat.split(':');
        openSheet(t, v);
      }));
    }
  }

  async function syncState() {
    try {
      const res = await fetch(`/api/wingo/state?mode=${state.mode}&page=${state.page}`);
      const data = await res.json();
      if (!data.ok) return;
      state.remaining = data.remaining;
      state.period = data.period;
      state.balls = data.balls;
      state.history = data.history;
      state.chartHistory = data.chartHistory;
      state.totalPages = data.totalPages;

      const m = Math.floor(state.remaining / 60);
      const s = state.remaining % 60;
      const pad = (x) => String(x).padStart(2, '0');
      const clockEl = document.getElementById('wgClock');
      const periodEl = document.getElementById('wgPeriod');
      const ballsEl = document.getElementById('wgBalls');
      const modeTitleEl = document.getElementById('wgModeTitle');
      const balEl = document.getElementById('wgWalletBal');

      if (modeTitleEl) {
        const labelMap = { 30: 'WinGo 30sec', 60: 'WinGo 1Min', 180: 'WinGo 3Min', 300: 'WinGo 5Min' };
        modeTitleEl.textContent = labelMap[state.mode] || 'WinGo 5Min';
      }
      if (clockEl) clockEl.innerHTML = `<span>${pad(m)[0]}</span><span>${pad(m)[1]}</span>:<span>${pad(s)[0]}</span><span>${pad(s)[1]}</span>`;
      if (periodEl) periodEl.textContent = state.period;
      if (ballsEl) ballsEl.innerHTML = state.balls.map((n) => `<span class="wg-ball ${ballClass(n)}">${n}</span>`).join('');
      if (balEl) balEl.textContent = getBalanceText();

      const flip = document.getElementById('wgFlip');
      if (flip) {
        if (state.remaining <= 5) {
          const secEl = document.getElementById('wgFlipSec');
          if (secEl) secEl.textContent = String(state.remaining);
          flip.classList.add('show');
        } else {
          flip.classList.remove('show');
        }
      }
      renderTab();
    } catch (_) {}
  }

  function bindEvents(root) {
    document.getElementById('wgTopBackBtn')?.addEventListener('click', () => document.getElementById('wingoBackBtn')?.click());
    document.getElementById('wgDepositBtn')?.addEventListener('click', () => document.getElementById('homeDepositBtn')?.click());
    document.getElementById('wgWithdrawBtn')?.addEventListener('click', () => document.getElementById('homeWithdrawBtn')?.click());
    document.getElementById('wgRefreshBalBtn')?.addEventListener('click', () => document.getElementById('homeRefreshBalBtn')?.click());
    document.getElementById('wgDetailBtn')?.addEventListener('click', () => alert('Bank binding & instant INR wallet verification required for withdrawals.'));
    document.getElementById('wgSupportBtn')?.addEventListener('click', () => document.getElementById('floatingSupportBtn')?.click());
    document.getElementById('wgFloatChatBtn')?.addEventListener('click', () => document.getElementById('floatingSupportBtn')?.click());
    document.getElementById('wgSoundBtn')?.addEventListener('click', () => alert('WinGo sound toggle active.'));

    root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { state.mode = Number(b.dataset.mode); state.page = 1; renderShell(root); syncState(); }));
    root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => { const [t, v] = b.dataset.pick.split(':'); openSheet(t, v); }));
    root.querySelectorAll('[data-mult]').forEach((b) => b.addEventListener('click', () => { state.multiplier = Number(b.dataset.mult); renderShell(root); syncState(); }));
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; renderTab(); root.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x.dataset.tab === state.tab)); }));
    document.getElementById('wgRandomBtn')?.addEventListener('click', () => openSheet('number', String(Math.floor(Math.random() * 10))));
    document.getElementById('wgHowBtn')?.addEventListener('click', () => alert('Pick Green/Red (1.96x), Violet (4.5x), Big/Small (1.96x), or Numbers 0-9 (9x).'));
  }

  window.Club19Wingo = {
    mount(selector = '#wingoRoot') {
      const root = typeof selector === 'string' ? document.querySelector(selector) : selector;
      if (!root) return;
      renderShell(root);
      syncState();
      clearInterval(state.pollTimer);
      state.pollTimer = setInterval(syncState, 1000);
    }
  };
})();