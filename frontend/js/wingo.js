(() => {
  const MODES = [
    { sec: 30, label: 'WinGo 30sec' },
    { sec: 60, label: 'WinGo 1Min' },
    { sec: 180, label: 'WinGo 3Min' },
    { sec: 300, label: 'WinGo 5Min' }
  ];

  const STRATEGIES = [
    { title: 'BigSmall', followers: 2602, badge: 'martingale', roi: '+97.55%', profit: '₹112,876,034.67', pickType: 'size', pickValue: 'Big' },
    { title: 'BigSmall', followers: 269, badge: 'martingale', roi: '+96%', profit: '₹10,143,670.00', pickType: 'size', pickValue: 'Small' },
    { title: 'Color', followers: 111, badge: 'martingale', roi: '+120.5%', profit: '₹1,332,119.66', pickType: 'color', pickValue: 'Red' },
    { title: 'Color', followers: 228, badge: 'martingale', roi: '+341%', profit: '₹3,202,708.51', pickType: 'color', pickValue: 'Green' }
  ];

  const state = {
    mode: 30,
    tab: 'history',
    page: 1,
    totalPages: 50,
    remaining: 30,
    period: '',
    balls: [0, 5, 3, 3, 2],
    history: [],
    chartHistory: [],
    multiplier: 1,
    draft: null,
    balanceUnit: 1,
    quantity: 1,
    agreed: true,
    pollTimer: null
  };

  function ballClass(n) {
    if (n === 0) return 'wg-ball-0';
    if (n === 5) return 'wg-ball-5';
    return n % 2 === 0 ? 'wg-ball-even' : 'wg-ball-odd';
  }

  function renderShell(root) {
    root.innerHTML = `
      <div class="wg-wrap">
        <div class="wg-modes">
          ${MODES.map((m) => `<button class="wg-mode-btn ${m.sec === state.mode ? 'active' : ''}" data-mode="${m.sec}">${m.label}</button>`).join('')}
        </div>
        <div class="wg-timer-card">
          <div>
            <button id="wgHowBtn" class="wg-pill">How to play</button>
            <div class="wg-balls" id="wgBalls"></div>
          </div>
          <div class="wg-countdown">
            <div style="font-size:12px;font-weight:700">Time remaining</div>
            <div class="wg-clock" id="wgClock"><span>0</span><span>0</span>:<span>3</span><span>0</span></div>
            <div id="wgPeriod" style="font-size:11px;opacity:.95"></div>
          </div>
        </div>
        <div class="wg-colors">
          <button class="wg-cbtn green" data-pick="color:Green">Green</button>
          <button class="wg-cbtn violet" data-pick="color:Violet">Violet</button>
          <button class="wg-cbtn red" data-pick="color:Red">Red</button>
        </div>
        <div class="wg-numbers">
          ${Array.from({ length: 10 }, (_, n) => `<button class="wg-num ${ballClass(n)}" data-pick="number:${n}">${n}</button>`).join('')}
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
      pickValue === 'Green' ? '#16a34a' :
      pickValue === 'Violet' ? '#7e22ce' :
      pickValue === 'Small' ? '#5b8def' :
      pickValue === 'Big' ? '#f59e0b' : '#e11d48';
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
        <input id="wgAgree" type="checkbox" ${state.agreed ? 'checked' : ''}> I agree <a href="#" id="wgRulesLink" style="color:#e11d48">《Pre-sale rules》</a>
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
    const token = localStorage.getItem('club19_token') || window.Club19?.state?.token;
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
    document.getElementById('wgSheet')?.classList.remove('show');
    alert(`Bet placed: ₹${data.amount} on ${pickValue}`);
  }

  function renderTab() {
    const body = document.getElementById('wgTabBody');
    if (!body) return;
    if (state.tab === 'history') {
      body.innerHTML = `
        <table class="wg-table"><thead><tr><th>Period</th><th>Number</th><th>Big Small</th><th>Color</th></tr></thead><tbody>
          ${state.history.map((r) => `<tr><td>${r.period}</td><td style="font-weight:800;color:${r.number >= 5 ? '#e11d48' : '#16a34a'}">${r.number}</td><td>${r.bigSmall}</td><td>${r.colors.map((c) => `<span class="wg-ball" style="width:12px;height:12px;background:${c === 'Green' ? '#16a34a' : c === 'Violet' ? '#9333ea' : '#e11d48'}"></span>`).join(' ')}</td></tr>`).join('')}
        </tbody></table>
        <div class="wg-pager">
          <button class="wg-pill" id="wgPrevPage">&lt;</button><span>${state.page}/${state.totalPages}</span><button class="wg-pill" id="wgNextPage">&gt;</button>
        </div>`;
      document.getElementById('wgPrevPage')?.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; syncState(); } });
      document.getElementById('wgNextPage')?.addEventListener('click', () => { if (state.page < state.totalPages) { state.page += 1; syncState(); } });
    } else if (state.tab === 'chart') {
      const rows = state.chartHistory.slice(0, 12);
      body.innerHTML = `<div style="background:#fff;padding:10px;font-size:12px">
        ${rows.map((r) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #f2f4f7"><span>${r.period}</span><span style="display:flex;gap:5px">${Array.from({ length: 10 }, (_, n) => `<span class="wg-ball ${n === r.number ? ballClass(n) : ''}" style="width:18px;height:18px;font-size:10px;background:${n === r.number ? '' : '#eef2f6'};color:${n === r.number ? '#fff' : '#667085'}">${n}</span>`).join('')}</span><span class="wg-ball" style="width:20px;height:20px;font-size:11px;background:${r.bigSmall === 'Big' ? '#f59e0b' : '#5b8def'}">${r.bigSmall[0]}</span></div>`).join('')}
      </div>`;
    } else {
      body.innerHTML = `<div style="padding:10px;display:grid;gap:10px">
        ${STRATEGIES.map((s) => `<div style="background:#fff;border-radius:12px;padding:12px;box-shadow:0 2px 8px rgba(0,0,0,.05)">
          <div style="display:flex;justify-content:space-between;font-weight:800"><span>${s.title}</span><span style="color:#e11d48">${s.roi}</span></div>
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
      if (clockEl) clockEl.innerHTML = `<span>${pad(m)[0]}</span><span>${pad(m)[1]}</span>:<span>${pad(s)[0]}</span><span>${pad(s)[1]}</span>`;
      if (periodEl) periodEl.textContent = state.period;
      if (ballsEl) ballsEl.innerHTML = state.balls.map((n) => `<span class="wg-ball ${ballClass(n)}">${n}</span>`).join('');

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
