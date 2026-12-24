(() => {
  const SIM_PLAYERS = [
    { name: '1***7', av: 'av1', ico: '🧑', baseBet: 8000 },
    { name: '1***7', av: 'av2', ico: '👩', baseBet: 8000 },
    { name: '1***c', av: 'av3', ico: '🧔', baseBet: 8000 },
    { name: '1***d', av: 'av1', ico: '😎', baseBet: 7000 },
    { name: '1***0', av: 'av2', ico: '🦊', baseBet: 7000 },
    { name: '1***1', av: 'av3', ico: '🐯', baseBet: 7000 },
    { name: '1***0', av: 'av1', ico: '🧑', baseBet: 7000 },
    { name: '1***5', av: 'av2', ico: '👩', baseBet: 7000 },
    { name: '1***c', av: 'av3', ico: '🧔', baseBet: 6000 },
    { name: '1***4', av: 'av1', ico: '😎', baseBet: 6000 },
    { name: '1***0', av: 'av2', ico: '🦊', baseBet: 6000 },
    { name: '1***5', av: 'av3', ico: '🐯', baseBet: 6000 },
    { name: '1***5', av: 'av1', ico: '🧑', baseBet: 5000 },
    { name: '1***0', av: 'av2', ico: '👩', baseBet: 4000 },
    { name: '1***b', av: 'av3', ico: '🧔', baseBet: 4000 },
    { name: '1***7', av: 'av1', ico: '😎', baseBet: 4000 },
    { name: '1***f', av: 'av2', ico: '🦊', baseBet: 3000 }
  ];

  const MONITOR_STORAGE_KEY = 'club19_dev_round';
  const MONITOR_SEQUENCE_KEY = 'club19_dev_round_seq';
  const DEFAULT_API_BASE = 'https://one9-club.onrender.com';
  const AUDIO_FILES = {
    takeoff: '/assets/audio/takeoff.mp3',
    crash: '/assets/audio/flew-away.mp3',
    cashout: '/assets/audio/cashout.mp3',
    ambient: '/assets/audio/ambient.mp3'
  };

  function resolveApiBase() {
    const override = window.CLUB19_API_BASE || localStorage.getItem('club19_api_base') || '';
    if (override) return String(override).replace(/\/+$/, '');
    const host = window.location?.hostname || '';
    if (host === 'localhost' || host === '127.0.0.1') return '';
    return DEFAULT_API_BASE;
  }

  const AviatorGame = {
    active: false,
    mode: 'classic',
    phase: 'waiting',
    multiplier: 1.0,
    crashPoint: 2.15,
    roundId: 'R-INIT',
    roundSeq: 1024,
    roundGen: 0,
    rafId: null,
    waitTimer: null,
    crashTimeoutId: null,
    crashAnimId: null,
    roundStartTime: 0,
    crashAnimStart: 0,
    crashPlanePos: null,
    sunburstAngle: 0,
    history: [1.04, 3.28, 11.69, 1.00, 1.23, 6.56, 1.05, 2.94, 1.34, 1.22, 3.10, 1.23, 3.39, 1.33, 2.41, 1.30, 1.01, 15.60, 3.88, 1.07, 4.69, 22.64, 1.01, 1.38],
    liveBets: [],
    previousRoundResult: 4.04,
    previousBets: [],
    activeLedgerTab: 'all',
    topCategory: 'x',
    topTimeframe: 'day',
    audioCtx: null,
    audioBuffers: {},
    ambientAudio: null,
    flightDrone: null,
    musicTimer: null,
    musicStep: 0,
    cashoutPopTimers: new Map(),
    decks: {
      1: { amount: 10, state: 'idle', betId: null, betAmount: 0, autoTab: false, autoBet: false, autoCashout: 1.10, cashedMult: 0, cashedWin: 0, placing: false, lastRenderedState: '', pointerHandled: false },
      2: { amount: 10, state: 'idle', betId: null, betAmount: 0, autoTab: false, autoBet: false, autoCashout: 1.10, cashedMult: 0, cashedWin: 0, placing: false, lastRenderedState: '', pointerHandled: false }
    },

    init() {
      this.ensureCashoutPopStyles();
      this.clearCashoutPopups();
      this.bindControls();
      this.renderHistoryStrip();
      this.seedInitialPreviousBets();
      this.renderLedger();
    },

    ensureCashoutPopStyles() {
      if (document.getElementById('club19CashoutPopStyles')) return;
      const style = document.createElement('style');
      style.id = 'club19CashoutPopStyles';
      style.textContent = `
        #aviatorCashoutToast { display: none !important; }
        .aviator-stage,
        #aviatorCanvas {
          min-height: clamp(290px, 44vh, 460px);
          width: 100%;
        }
        .club19-cashout-stack {
          position: absolute;
          top: 10px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 35;
          display: flex;
          flex-direction: column;
          gap: 7px;
          width: min(330px, calc(100% - 24px));
          pointer-events: none;
        }
        .club19-cashout-pill {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 7px 14px;
          border-radius: 999px;
          background: rgba(16, 48, 22, 0.94);
          border: 1.5px solid #34d399;
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45);
          color: #ecfdf5;
          font-family: inherit;
          pointer-events: auto;
          animation: club19PopIn 0.16s ease-out;
        }
        .club19-cashout-left { display: flex; flex-direction: column; line-height: 1.12; min-width: 78px; }
        .club19-cashout-lbl { font-size: 10px; color: #a7f3d0; font-weight: 600; }
        .club19-cashout-mult { font-size: 14px; font-weight: 800; color: #ffffff; }
        .club19-cashout-right {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #16a34a;
          border-radius: 999px;
          padding: 5px 11px;
        }
        .club19-cashout-win-wrap { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.1; }
        .club19-cashout-win-lbl { font-size: 9px; color: #dcfce7; font-weight: 700; text-transform: uppercase; }
        .club19-cashout-win-amt { font-size: 14px; font-weight: 900; color: #ffffff; }
        .club19-cashout-close {
          border: none;
          background: rgba(0, 0, 0, 0.28);
          color: #ffffff;
          width: 18px;
          height: 18px;
          border-radius: 999px;
          font-size: 12px;
          line-height: 1;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        @keyframes club19PopIn {
          from { opacity: 0; transform: translateY(-6px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `;
      document.head.appendChild(style);
    },

    getCashoutStack() {
      let stack = document.getElementById('aviatorCashoutPopStack');
      if (stack) return stack;
      const stage =
        document.getElementById('aviatorCanvas')?.parentElement ||
        document.querySelector('.aviator-stage') ||
        document.getElementById('view-aviator');
      if (!stage) return null;
      if (window.getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
      stack = document.createElement('div');
      stack.id = 'aviatorCashoutPopStack';
      stack.className = 'club19-cashout-stack';
      stage.appendChild(stack);
      return stack;
    },

    showCashoutPopup(deckNum, mult, winAmount) {
      const stack = this.getCashoutStack();
      if (!stack) return;
      const key = `deck-${deckNum}`;
      const prevTimer = this.cashoutPopTimers.get(key);
      if (prevTimer) clearTimeout(prevTimer);

      const oldCard = stack.querySelector(`[data-pop-key="${key}"]`);
      if (oldCard) oldCard.remove();

      const card = document.createElement('div');
      card.className = 'club19-cashout-pill';
      card.dataset.popKey = key;
      card.innerHTML = `
        <div class="club19-cashout-left">
          <span class="club19-cashout-lbl">You have cashed out!</span>
          <span class="club19-cashout-mult">${Number(mult).toFixed(2)}x</span>
        </div>
        <div class="club19-cashout-right">
          <div class="club19-cashout-win-wrap">
            <span class="club19-cashout-win-lbl">Win, INR</span>
            <span class="club19-cashout-win-amt">${Number(winAmount).toFixed(2)}</span>
          </div>
          <button type="button" class="club19-cashout-close" aria-label="Close">×</button>
        </div>
      `;
      card.querySelector('.club19-cashout-close')?.addEventListener('click', () => {
        clearTimeout(this.cashoutPopTimers.get(key));
        this.cashoutPopTimers.delete(key);
        card.remove();
      });

      stack.appendChild(card);
      const timer = setTimeout(() => {
        this.cashoutPopTimers.delete(key);
        card.remove();
      }, 3500);
      this.cashoutPopTimers.set(key, timer);
    },

    clearCashoutPopups() {
      this.cashoutPopTimers.forEach((t) => clearTimeout(t));
      this.cashoutPopTimers.clear();
      const stack = document.getElementById('aviatorCashoutPopStack');
      if (stack) stack.innerHTML = '';
    },

    clearTimers() {
      this.roundGen += 1;
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      cancelAnimationFrame(this.crashAnimId);
      this.crashAnimId = null;
      clearInterval(this.waitTimer);
      this.waitTimer = null;
      clearTimeout(this.crashTimeoutId);
      this.crashTimeoutId = null;
      this.stopFlightDrone();
    },

    setMode(mode) {
      this.mode = mode === 'turbo' ? 'turbo' : 'classic';
      const pill = document.getElementById('aviatorModePill');
      if (pill) pill.classList.toggle('hidden', this.mode !== 'turbo');
    },

    onEnter() {
      this.active = true;
      this.ensureCashoutPopStyles();
      const s = window.Club19?.state || {};
      const soundToggle = document.getElementById('toggleSound');
      const musicToggle = document.getElementById('toggleMusic');
      const animToggle = document.getElementById('toggleAnimation');
      if (soundToggle) soundToggle.checked = Boolean(s.soundEnabled);
      if (musicToggle) musicToggle.checked = Boolean(s.musicEnabled);
      if (animToggle) animToggle.checked = s.animEnabled !== false;

      this.activeLedgerTab = 'all';
      document.querySelectorAll('.ledger-tab').forEach((t) => {
        t.classList.toggle('active', t.dataset.ltab === 'all');
      });
      this.renderHistoryStrip();
      this.renderLedger();
      this.updateDeckUI(1, true);
      this.updateDeckUI(2, true);
      this.preloadAudioFiles();
      if (s.musicEnabled) this.startMusicLoop();
      if (!this.rafId && !this.waitTimer && !this.crashTimeoutId) this.startWaitingPhase();
    },

    onLeave() {
      this.active = false;
      this.clearTimers();
      this.clearCashoutPopups();
      this.stopMusicLoop();
      document.getElementById('aviatorMenuDrawer')?.classList.add('hidden');
      document.getElementById('roundHistoryPanel')?.classList.add('hidden');
    },

    ensureAudioCtx() {
      try {
        if (!this.audioCtx) {
          const AudioContext = window.AudioContext || window.webkitAudioContext;
          if (!AudioContext) return null;
          this.audioCtx = new AudioContext();
        }
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
        return this.audioCtx;
      } catch (_e) {
        return null;
      }
    },

    async preloadAudioFiles() {
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      for (const [key, url] of Object.entries(AUDIO_FILES)) {
        if (key === 'ambient' || this.audioBuffers[key]) continue;
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const arr = await res.arrayBuffer();
          this.audioBuffers[key] = await ctx.decodeAudioData(arr);
        } catch (_e) {}
      }
    },

    playAudioBuffer(key, volume = 0.35) {
      if (!window.Club19?.state?.soundEnabled) return false;
      const ctx = this.ensureAudioCtx();
      const buf = this.audioBuffers[key];
      if (!ctx || !buf) return false;
      try {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = buf;
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        return true;
      } catch (_e) {
        return false;
      }
    },

    playBeep(freq = 540, duration = 0.08, type = 'sine', volume = 0.06) {
      if (!window.Club19?.state?.soundEnabled) return;
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch (_e) {}
    },

    playSweep(startFreq, endFreq, durationSec, volume = 0.08) {
      if (!window.Club19?.state?.soundEnabled) return;
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const t = ctx.currentTime;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(endFreq, t + durationSec);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(startFreq * 2.2, t);
        filter.frequency.exponentialRampToValueAtTime(Math.max(180, endFreq * 2.2), t + durationSec);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(volume, t + durationSec * 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + durationSec + 0.04);
      } catch (_e) {}
    },

    playTakeoffSound() {
      if (this.playAudioBuffer('takeoff', 0.45)) {
        this.startFlightDrone();
        return;
      }
      this.playSweep(115, 680, 1.35, 0.085);
      this.playBeep(330, 0.22, 'triangle', 0.04);
      this.startFlightDrone();
    },

    playCashoutSound() {
      if (this.playAudioBuffer('cashout', 0.5)) return;
      this.playBeep(659.25, 0.08, 'sine', 0.075);
      setTimeout(() => this.playBeep(987.77, 0.14, 'triangle', 0.08), 55);
      setTimeout(() => this.playBeep(1318.5, 0.18, 'sine', 0.06), 115);
    },

    playCrashSound() {
      this.stopFlightDrone();
      if (this.playAudioBuffer('crash', 0.55)) return;
      this.playSweep(640, 68, 1.45, 0.10);
      this.playBeep(145, 0.35, 'sawtooth', 0.05);
    },

    startFlightDrone() {
      this.stopFlightDrone();
      if (!window.Club19?.state?.soundEnabled) return;
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 92;
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 0.4);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        this.flightDrone = { osc, filter, gain };
      } catch (_e) {}
    },

    stopFlightDrone() {
      if (!this.flightDrone) return;
      try {
        this.flightDrone.osc.stop();
        this.flightDrone.osc.disconnect();
        this.flightDrone.filter?.disconnect();
        this.flightDrone.gain.disconnect();
      } catch (_e) {}
      this.flightDrone = null;
    },

    startMusicLoop() {
      if (!this.active || !window.Club19?.state?.musicEnabled) return;
      if (!this.ambientAudio) {
        const el = new Audio(AUDIO_FILES.ambient);
        el.loop = true;
        el.volume = 0.22;
        this.ambientAudio = el;
      }
      this.ambientAudio.play().then(() => {
        if (this.musicTimer) {
          clearInterval(this.musicTimer);
          this.musicTimer = null;
        }
      }).catch(() => {
        if (this.musicTimer) return;
        const notes = [196, 220, 261.63, 293.66, 329.63, 293.66, 261.63, 220];
        const playStep = () => {
          if (!this.active || !window.Club19?.state?.musicEnabled) return;
          const ctx = this.ensureAudioCtx();
          if (!ctx || ctx.state !== 'running') return;
          const freq = notes[this.musicStep % notes.length];
          this.musicStep += 1;
          try {
            const osc = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            filter.type = 'lowpass';
            filter.frequency.value = 740;
            const t = ctx.currentTime;
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.022, t + 0.25);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 1.55);
            osc.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 1.6);
          } catch (_e) {}
        };
        this.ensureAudioCtx();
        playStep();
        this.musicTimer = setInterval(playStep, 1250);
      });
    },

    stopMusicLoop() {
      if (this.ambientAudio) {
        try {
          this.ambientAudio.pause();
          this.ambientAudio.currentTime = 0;
        } catch (_e) {}
      }
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    },

    openHowToPlayModal() {
      window.Club19?.openModal(
        'How To Play',
        '<ol class="rules-list"><li>Place your bet only while WAITING FOR NEXT ROUND is active.</li><li>Look after the lucky plane. Cash out before plane flies away!</li></ol>'
      );
    },

    normalizeCrashValue(val) {
      const n = Number(val);
      if (!Number.isFinite(n) || n < 1.0) return null;
      return Number(n.toFixed(2));
    },

    seededCrash(seq) {
      const x = Math.sin(seq * 9301 + 49297) * 233280;
      const r = x - Math.floor(x);
      if (r < 0.25) return Number((1.18 + r * 3.2).toFixed(2));
      if (r < 0.72) return Number((2.05 + (r - 0.25) * 8.9).toFixed(2));
      return Number((6.4 + (r - 0.72) * 42.0).toFixed(2));
    },

    getOrCreateNext5Sequence(currentCrash) {
      let seq = [];
      try {
        const raw = localStorage.getItem(MONITOR_SEQUENCE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) seq = parsed.map((v) => this.normalizeCrashValue(v)).filter((v) => v !== null).slice(0, 5);
        }
      } catch (_e) {}
      if (seq.length !== 5) {
        this.roundSeq += 1;
        seq = Array.from({ length: 5 }, (_, i) => this.seededCrash(this.roundSeq + i + 1));
      }
      const safeCurrent = this.normalizeCrashValue(currentCrash) ?? 1.85;
      try { localStorage.setItem(MONITOR_SEQUENCE_KEY, JSON.stringify(seq)); } catch (_e) {}
      return { current: safeCurrent, next5: seq };
    },

    advanceSequenceAfterRound() {
      let seq = [];
      try {
        const raw = localStorage.getItem(MONITOR_SEQUENCE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) seq = parsed.map((v) => this.normalizeCrashValue(v)).filter((v) => v !== null).slice(0, 5);
        }
      } catch (_e) {}
      this.roundSeq += 1;
      if (seq.length !== 5) {
        seq = Array.from({ length: 5 }, (_, i) => this.seededCrash(this.roundSeq + i + 1));
      } else {
        seq.shift();
        seq.push(this.seededCrash(this.roundSeq + 5));
      }
      try { localStorage.setItem(MONITOR_SEQUENCE_KEY, JSON.stringify(seq)); } catch (_e) {}
    },

    syncDevMonitor(roundId, crashAt, waitDurationMs = 4200, phase = 'waiting') {
      const safeCrash = this.normalizeCrashValue(crashAt);
      if (safeCrash === null) return;
      const { next5 } = this.getOrCreateNext5Sequence(safeCrash);
      const now = Date.now();
      const payload = {
        roundId: roundId ? String(roundId) : `R-${this.roundSeq}`,
        phase,
        crashAt: safeCrash,
        waitEndsAt: phase === 'waiting' ? now + waitDurationMs : now,
        next5,
        updatedAt: now
      };
      try { localStorage.setItem(MONITOR_STORAGE_KEY, JSON.stringify(payload)); } catch (_e) {}
      try {
        const token = window.Club19?.getToken?.() || '';
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        fetch(`${resolveApiBase()}/api/dev/round`, { method: 'POST', headers, body: JSON.stringify(payload) }).catch(() => {});
      } catch (_e) {}
    },

    bindControls() {
      document.getElementById('view-aviator')?.addEventListener('pointerdown', () => {
        const ctx = this.ensureAudioCtx();
        if (ctx && this.active && window.Club19?.state?.musicEnabled && !this.musicTimer && this.ambientAudio?.paused !== false) {
          this.startMusicLoop();
        }
      }, { passive: true });

      document.getElementById('aviatorLobbyBtn')?.addEventListener('click', () => window.Club19?.navigate('home'));
      document.getElementById('aviatorWalletPillBtn')?.addEventListener('click', () => window.Club19?.navigate('deposit'));
      document.getElementById('aviatorDepositQuickBtn')?.addEventListener('click', () => window.Club19?.navigate('deposit'));
      document.getElementById('aviatorSupportBtn')?.addEventListener('click', () => window.Club19?.openSupportModal());
      document.getElementById('aviatorHowToPlayBtn')?.addEventListener('click', () => this.openHowToPlayModal());
      document.getElementById('toggleDeck2Btn')?.addEventListener('click', () => {
        document.getElementById('deck2Body')?.classList.toggle('hidden');
        this.updateDeckUI(2, true);
      });

      const rhPanel = document.getElementById('roundHistoryPanel');
      document.getElementById('aviatorHistoryToggleBtn')?.addEventListener('click', () => {
        this.playBeep(620, 0.04, 'sine', 0.03);
        rhPanel?.classList.toggle('hidden');
      });
      document.getElementById('roundHistoryCloseBtn')?.addEventListener('click', () => rhPanel?.classList.add('hidden'));

      const drawer = document.getElementById('aviatorMenuDrawer');
      document.getElementById('aviatorMenuBtn')?.addEventListener('click', () => {
        this.playBeep(620, 0.04, 'sine', 0.03);
        drawer?.classList.toggle('hidden');
      });

      document.getElementById('toggleSound')?.addEventListener('change', (e) => {
        if (!window.Club19?.state) return;
        window.Club19.state.soundEnabled = e.target.checked;
        if (!e.target.checked) this.stopFlightDrone();
        else this.playBeep(680, 0.06, 'sine', 0.05);
      });
      document.getElementById('toggleMusic')?.addEventListener('change', (e) => {
        if (!window.Club19?.state) return;
        window.Club19.state.musicEnabled = e.target.checked;
        if (e.target.checked) this.startMusicLoop(); else this.stopMusicLoop();
      });
      document.getElementById('toggleAnimation')?.addEventListener('change', (e) => {
        if (!window.Club19?.state) return;
        window.Club19.state.animEnabled = e.target.checked;
      });

      document.getElementById('drawerFreeBetsBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        window.Club19?.openModal('Free Bets', '<p>No Free Bets available right now.</p>');
      });
      document.getElementById('drawerLimitsBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        window.Club19?.openModal('Game Limits', '<div class="history-list"><div class="history-item"><span>Minimum bet INR</span><strong>10.00</strong></div><div class="history-item"><span>Maximum bet INR</span><strong>8,000.00</strong></div></div>');
      });
      document.getElementById('drawerMyBetsBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        window.WalletModule?.openGameHistoryModal();
      });
      document.getElementById('drawerHowToPlayBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        this.openHowToPlayModal();
      });
      document.getElementById('drawerRulesBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        window.Club19?.openModal('Game Rules', '<p>Place your bet before takeoff and cash out before the plane flies away.</p>');
      });
      document.getElementById('drawerProvablyFairBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        const safeRound = window.Club19?.escapeHtml ? window.Club19.escapeHtml(this.roundId) : String(this.roundId);
        window.Club19?.openModal('Provably Fair Settings', `<div class="history-list"><div class="history-item"><span>Round ID</span><strong>${safeRound}</strong></div></div>`);
      });

      document.querySelectorAll('.deck-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          const d = Number(tab.dataset.deck);
          const isAuto = tab.dataset.tab === 'auto';
          this.decks[d].autoTab = isAuto;
          document.querySelectorAll(`.deck-tab[data-deck="${d}"]`).forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          document.getElementById(`deck${d}AutoRow`)?.classList.toggle('hidden', !isAuto);
        });
      });

      document.querySelectorAll('.step-btn[data-deck]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = Number(btn.dataset.deck);
          const step = Number(btn.dataset.step);
          const input = document.getElementById(`deck${d}Input`);
          const nextVal = Math.max(10, Math.min(50000, Number(input?.value || 10) + step));
          if (input) input.value = nextVal.toFixed(2);
          this.decks[d].amount = nextVal;
          this.updateDeckUI(d, true);
        });
      });

      document.querySelectorAll('.qchip[data-deck]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const d = Number(chip.dataset.deck);
          const val = Number(chip.dataset.val);
          const input = document.getElementById(`deck${d}Input`);
          if (input) input.value = val.toFixed(2);
          this.decks[d].amount = val;
          this.updateDeckUI(d, true);
        });
      });

      [1, 2].forEach((d) => {
        const input = document.getElementById(`deck${d}Input`);
        input?.addEventListener('input', (e) => {
          this.decks[d].amount = Math.max(1, Number(e.target.value || 1));
          this.updateDeckUI(d, true);
        });
        const btn = document.getElementById(`deck${d}ActionBtn`);
        if (btn) {
          btn.disabled = false;
          btn.style.pointerEvents = 'auto';
          btn.style.touchAction = 'manipulation';
          btn.style.userSelect = 'none';
          btn.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            this.decks[d].pointerHandled = true;
            this.handleDeckAction(d);
            setTimeout(() => { this.decks[d].pointerHandled = false; }, 220);
          }, { passive: false });
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            if (this.decks[d].pointerHandled) {
              this.decks[d].pointerHandled = false;
              return;
            }
            this.handleDeckAction(d);
          });
        }
      });

      document.querySelectorAll('.ledger-tab[data-ltab]').forEach((tab) => {
        tab.addEventListener('click', () => {
          this.activeLedgerTab = tab.dataset.ltab;
          document.querySelectorAll('.ledger-tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          this.renderLedger();
        });
      });

      document.querySelectorAll('.top-sub-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.topCategory = btn.dataset.topcat;
          document.querySelectorAll('.top-sub-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.renderTopRows();
        });
      });

      document.querySelectorAll('.top-time-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.topTimeframe = btn.dataset.toptime;
          document.querySelectorAll('.top-time-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.renderTopRows();
        });
      });
    },

    renderHistoryStrip() {
      const strip = document.getElementById('aviatorHistoryStrip');
      const grid = document.getElementById('roundHistoryGrid');
      const renderPills = (list) => list.map((m) => `<span class="mult-chip ${m >= 10 ? 'mult-high' : m >= 2 ? 'mult-mid' : 'mult-low'}">${Number(m).toFixed(2)}x</span>`).join('');
      if (strip) strip.innerHTML = renderPills(this.history.slice(0, 24));
      if (grid) grid.innerHTML = renderPills(this.history);
    },

    seedInitialPreviousBets() {
      this.previousBets = [
        { player: '1***3', av: 'av1', ico: '🧑', bet: 1000, mult: 1.34, win: 1340 },
        { player: '1***9', av: 'av3', ico: '🧔', bet: 1000, mult: 0, win: 0 },
        { player: '1***4', av: 'av2', ico: '👩', bet: 930, mult: 1.61, win: 1497.3 },
        { player: '1***f', av: 'av1', ico: '😎', bet: 800, mult: 0, win: 0 },
        { player: '1***2', av: 'av3', ico: '🐯', bet: 800, mult: 1.45, win: 1160 }
      ];
    },

    generateRoundBets() {
      this.liveBets = SIM_PLAYERS.map((p) => {
        const bet = p.baseBet;
        const targetCash = Math.random() < 0.58 ? Number((1.22 + Math.random() * 3.4).toFixed(2)) : 0;
        return { player: p.name, av: p.av, ico: p.ico, bet, targetCash, mult: 0, win: 0, isMine: false };
      });
    },

    async startWaitingPhase() {
      if (!this.active) return;
      this.clearTimers();
      const gen = this.roundGen;

      this.phase = 'waiting';
      this.multiplier = 1.0;
      this.crashPlanePos = null;

      [1, 2].forEach((d) => {
        const deck = this.decks[d];
        if (deck.state !== 'queued') {
          deck.state = 'idle';
          deck.betId = null;
          deck.betAmount = 0;
        }
        deck.placing = false;
        deck.lastRenderedState = '';
        this.updateDeckUI(d, true);
      });

      const statusEl = document.getElementById('aviatorStatusText');
      const multEl = document.getElementById('aviatorMultiplierText');
      const waitWrap = document.getElementById('aviatorWaitWrap');
      const waitProg = document.getElementById('aviatorWaitProgress');

      if (statusEl) {
        statusEl.textContent = 'WAITING FOR NEXT ROUND';
        statusEl.classList.remove('hidden');
      }
      multEl?.classList.add('hidden');
      multEl?.classList.remove('crashed');
      if (multEl) multEl.textContent = '1.00x';
      waitWrap?.classList.remove('hidden');

      this.generateRoundBets();
      this.drawStage(0);

      const { next5 } = this.getOrCreateNext5Sequence(this.crashPoint);
      let nextCrash = next5[0] ?? 1.85;
      let nextRoundId = `R-${Date.now()}`;

      try {
        const cp = await window.Club19.api('/api/game/crash-point', { method: 'POST', body: JSON.stringify({ mode: this.mode }) });
        if (gen !== this.roundGen || !this.active) return;
        const serverCrash = this.normalizeCrashValue(cp?.crashPoint);
        if (serverCrash !== null) nextCrash = serverCrash;
        if (cp?.roundId) nextRoundId = String(cp.roundId);
      } catch (_e) {}

      if (gen !== this.roundGen || !this.active) return;
      this.crashPoint = nextCrash;
      this.roundId = nextRoundId;

      const waitDuration = 4200;
      this.syncDevMonitor(this.roundId, this.crashPoint, waitDuration, 'waiting');

      const roundBadge = document.getElementById('aviatorRoundIdBadge');
      if (roundBadge) roundBadge.textContent = `Round ID: ${String(this.roundId).replace(/^R-/, '')}`;

      for (const d of [1, 2]) {
        const deck = this.decks[d];
        const autoChecked = document.getElementById(`deck${d}AutoBet`)?.checked;
        if (deck.state === 'idle' && deck.autoTab && autoChecked) this.placeDeckBet(d, true);
        this.updateDeckUI(d, true);
      }

      const start = performance.now();
      this.waitTimer = setInterval(() => {
        if (!this.active || gen !== this.roundGen) {
          clearInterval(this.waitTimer);
          this.waitTimer = null;
          return;
        }
        const elapsed = performance.now() - start;
        const pct = Math.max(0, 100 - (elapsed / waitDuration) * 100);
        if (waitProg) waitProg.style.width = `${pct}%`;
        this.drawStage(elapsed / 1000);

        if (elapsed >= waitDuration) {
          clearInterval(this.waitTimer);
          this.waitTimer = null;
          waitWrap?.classList.add('hidden');
          statusEl?.classList.add('hidden');
          this.startFlightPhase();
        }
      }, 33);
    },

    startFlightPhase() {
      if (!this.active) return;
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      const gen = this.roundGen;

      this.phase = 'flying';
      this.roundStartTime = performance.now();
      this.syncDevMonitor(this.roundId, this.crashPoint, 0, 'flying');
      this.playTakeoffSound();

      const multEl = document.getElementById('aviatorMultiplierText');
      multEl?.classList.remove('hidden', 'crashed');
      if (multEl) multEl.textContent = '1.00x';

      [1, 2].forEach((d) => {
        const deck = this.decks[d];
        if (deck.state === 'queued' && deck.betAmount > 0) {
          deck.state = 'flying';
          this.liveBets.unshift({
            player: `${(window.Club19?.state?.user?.username || 'YOU').slice(0, 4)}***YOU`,
            av: 'av2', ico: '⭐', bet: deck.betAmount, targetCash: 0, mult: 0, win: 0, isMine: true, deck: d
          });
        } else if (deck.state !== 'flying') {
          deck.state = 'idle';
          deck.betAmount = 0;
          deck.betId = null;
        }
        deck.placing = false;
        deck.lastRenderedState = '';
        this.updateDeckUI(d, true);
      });

      let lastLedgerRender = 0;
      const step = (now) => {
        if (!this.active || gen !== this.roundGen || this.phase !== 'flying') return;
        const elapsedSec = (now - this.roundStartTime) / 1000;
        this.multiplier = Math.max(1.0, Math.exp(0.068 * elapsedSec));

        const el = document.getElementById('aviatorMultiplierText');
        if (el) el.textContent = `${this.multiplier.toFixed(2)}x`;

        this.liveBets.forEach((row) => {
          if (!row.isMine && row.targetCash > 0 && row.win === 0 && this.multiplier >= row.targetCash) {
            row.mult = row.targetCash;
            row.win = Math.round(row.bet * row.mult * 100) / 100;
          }
        });

        [1, 2].forEach((d) => {
          const deck = this.decks[d];
          if (deck.state === 'flying') {
            this.updateDeckUI(d, false);
            const autoCashEnabled = document.getElementById(`deck${d}AutoCashEnabled`)?.checked ?? true;
            const autoCashTarget = Number(document.getElementById(`deck${d}AutoCash`)?.value || 1.10);
            if (deck.autoTab && autoCashEnabled && this.multiplier >= autoCashTarget) this.cashOutDeck(d);
          }
        });

        if (now - lastLedgerRender > 120) {
          lastLedgerRender = now;
          this.renderAllBets();
        }
        this.drawStage(elapsedSec);

        if (this.multiplier >= this.crashPoint) {
          this.handleCrash();
          return;
        }
        this.rafId = requestAnimationFrame(step);
      };

      this.rafId = requestAnimationFrame(step);
    },

    startCrashFlyAway(gen) {
      const canvas = document.getElementById('aviatorCanvas');
      const rect = canvas?.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect?.width || 640));
      const h = Math.max(180, Math.round(rect?.height || 260));
      const startPos = this.crashPlanePos || { x: w * 0.78, y: h * 0.3, scale: 1.55 };
      this.crashAnimStart = performance.now();

      const stepCrash = (now) => {
        if (!this.active || gen !== this.roundGen || this.phase !== 'crashed') return;
        const p = Math.min(1, (now - this.crashAnimStart) / 520);
        const x = startPos.x + p * (w * 0.35);
        const y = startPos.y - p * (h * 0.45);
        this.drawStage(0, true, { x, y, scale: startPos.scale, alpha: 1 - p * 0.85 });
        if (p < 1) {
          this.crashAnimId = requestAnimationFrame(stepCrash);
        } else {
          this.drawStage(0, true, null);
        }
      };
      this.crashAnimId = requestAnimationFrame(stepCrash);
    },

    async handleCrash() {
      this.clearTimers();
      const gen = this.roundGen;
      this.phase = 'crashed';
      this.multiplier = this.crashPoint;

      this.syncDevMonitor(this.roundId, this.crashPoint, 0, 'crashed');
      this.playCrashSound();

      const statusEl = document.getElementById('aviatorStatusText');
      const multEl = document.getElementById('aviatorMultiplierText');
      if (statusEl) {
        statusEl.textContent = 'FLEW AWAY!';
        statusEl.classList.remove('hidden');
      }
      if (multEl) {
        multEl.textContent = `${this.crashPoint.toFixed(2)}x`;
        multEl.classList.add('crashed');
      }

      this.history.unshift(this.crashPoint);
      if (this.history.length > 24) this.history.pop();
      this.renderHistoryStrip();

      for (const d of [1, 2]) {
        const deck = this.decks[d];
        if (deck.state === 'flying' && deck.betId && window.Club19?.state?.user) {
          window.Club19.api('/api/game/loss', {
            method: 'POST',
            body: JSON.stringify({ userId: window.Club19.state.user.id, betId: deck.betId, multiplier: this.crashPoint })
          }).catch(() => {});
        }
        deck.state = 'idle';
        deck.betId = null;
        deck.betAmount = 0;
        deck.cashedWin = 0;
        deck.placing = false;
        deck.lastRenderedState = '';
        this.updateDeckUI(d, true);
      }

      this.previousRoundResult = this.crashPoint;
      this.previousBets = this.liveBets.map((r) => ({ ...r }));
      this.renderLedger();
      this.startCrashFlyAway(gen);

      this.advanceSequenceAfterRound();

      this.crashTimeoutId = setTimeout(() => {
        this.crashTimeoutId = null;
        if (this.active && gen === this.roundGen) this.startWaitingPhase();
      }, 2200);
    },

    handleDeckAction(d) {
      const deck = this.decks[d];
      if (!deck) return;
      if (deck.state === 'queued' && this.phase === 'waiting') {
        this.cancelDeckBet(d);
        return;
      }
      if (deck.state === 'flying' && this.phase === 'flying') {
        this.cashOutDeck(d);
        return;
      }
      if (this.phase === 'waiting' && deck.state === 'idle') {
        this.placeDeckBet(d, false);
      }
    },

    placeDeckBet(d, silent = false) {
      if (this.phase !== 'waiting') return;
      const deck = this.decks[d];
      if (!deck || deck.state !== 'idle') return;
      const user = window.Club19?.state?.user || { balance: 100000, username: 'YOU' };
      const rawInput = Number(document.getElementById(`deck${d}Input`)?.value ?? deck.amount ?? 10);
      const amount = Number.isFinite(rawInput) && rawInput >= 1 ? rawInput : 10;
      if (user.balance !== undefined && amount > Number(user.balance || 0)) return;

      const prevBalance = Number(user.balance || 0);
      const roundAtStart = this.roundId;
      deck.amount = amount;
      deck.betAmount = amount;
      deck.cashedWin = 0;
      deck.state = 'queued';
      deck.placing = false;
      deck.lastRenderedState = '';

      if (window.Club19?.setUser && user.id) {
        window.Club19.setUser({ ...user, balance: Math.max(0, Number((prevBalance - amount).toFixed(2))) });
      }
      if (!silent) this.playBeep(660, 0.06, 'sine');
      this.updateDeckUI(d, true);

      if (typeof window.Club19?.api === 'function') {
        window.Club19.api('/api/game/bet', {
          method: 'POST',
          body: JSON.stringify({ game: 'aviator', mode: this.mode, deck: d, roundId: roundAtStart, amount })
        })
          .then((data) => {
            if (this.phase === 'waiting' && this.roundId === roundAtStart && deck.state === 'queued') {
              deck.betId = data?.bet?.id || null;
            }
            if (data?.user && window.Club19?.setUser) window.Club19.setUser(data.user);
          })
          .catch(() => {});
      }
    },

    cancelDeckBet(d) {
      const deck = this.decks[d];
      if (!deck || deck.state !== 'queued') return;
      const betId = deck.betId;
      const refundAmt = Number(deck.betAmount || 0);
      const user = window.Club19?.state?.user;

      deck.state = 'idle';
      deck.betId = null;
      deck.betAmount = 0;
      deck.cashedWin = 0;
      deck.placing = false;
      deck.lastRenderedState = '';

      if (user && user.id && refundAmt > 0 && window.Club19?.setUser) {
        window.Club19.setUser({ ...user, balance: Number((Number(user.balance || 0) + refundAmt).toFixed(2)) });
      }
      this.playBeep(440, 0.05, 'sine');
      this.updateDeckUI(d, true);

      if (betId && typeof window.Club19?.api === 'function') {
        window.Club19.api('/api/game/cancel-bet', { method: 'POST', body: JSON.stringify({ betId }) })
          .then((data) => {
            if (data?.user && window.Club19?.setUser) window.Club19.setUser(data.user);
          })
          .catch(() => {});
      }
    },

    cashOutDeck(d) {
      const deck = this.decks[d];
      if (!deck || deck.state !== 'flying' || this.phase !== 'flying') return;

      const mult = Number(this.multiplier.toFixed(2));
      const winAmount = Math.round(deck.betAmount * mult * 100) / 100;
      const betId = deck.betId;
      const user = window.Club19?.state?.user;

      deck.state = 'idle';
      deck.betId = null;
      deck.betAmount = 0;
      deck.cashedMult = mult;
      deck.cashedWin = winAmount;
      deck.lastRenderedState = '';

      if (user && user.id && window.Club19?.setUser) {
        window.Club19.setUser({ ...user, balance: Number((Number(user.balance || 0) + winAmount).toFixed(2)) });
      }
      this.playCashoutSound();
      this.showCashoutPopup(d, mult, winAmount);
      this.updateDeckUI(d, true);

      const mineRow = this.liveBets.find((r) => r.isMine && r.deck === d);
      if (mineRow) {
        mineRow.mult = mult;
        mineRow.win = winAmount;
      }
      this.renderAllBets();

      if (betId && typeof window.Club19?.api === 'function') {
        window.Club19.api('/api/game/win', { method: 'POST', body: JSON.stringify({ betId, multiplier: mult }) })
          .then((data) => {
            if (data?.user && window.Club19?.setUser) window.Club19.setUser(data.user);
          })
          .catch(() => {});
      }
    },

    updateDeckUI(d, forceMarkup = false) {
      const deck = this.decks[d];
      const btn = document.getElementById(`deck${d}ActionBtn`);
      if (!btn || !deck) return;

      btn.disabled = false;
      btn.style.pointerEvents = 'auto';

      const lockedMidFlight = this.phase === 'flying' && deck.state === 'idle';
      const sig = `${this.phase}:${deck.state}:${lockedMidFlight}`;

      if (forceMarkup || deck.lastRenderedState !== sig) {
        deck.lastRenderedState = sig;
        btn.classList.remove('state-idle', 'state-queued', 'state-cashout', 'state-cashed');
        if (deck.state === 'queued') {
          btn.classList.add('state-queued');
          btn.innerHTML = `<span class="act-main">Cancel</span><span class="act-sub">${deck.betAmount.toFixed(2)} <span class="act-cur">INR</span></span>`;
        } else if (deck.state === 'flying') {
          btn.classList.add('state-cashout');
          btn.innerHTML = `<span class="act-main">Cash Out</span><span class="act-sub">0.00 <span class="act-cur">INR</span></span>`;
        } else {
          btn.classList.add('state-idle');
          btn.innerHTML = `<span class="act-main">${lockedMidFlight ? 'Wait Round' : 'Bet'}</span><span class="act-sub">${Number(deck.amount).toFixed(2)} <span class="act-cur">INR</span></span>`;
        }
      }

      if (deck.state === 'flying') {
        const sub = btn.querySelector('.act-sub');
        if (sub) sub.innerHTML = `${(deck.betAmount * this.multiplier).toFixed(2)} <span class="act-cur">INR</span>`;
      }
    },

    getStageThemeColors() {
      if (this.phase === 'crashed') {
        return { glow: 'rgba(185, 28, 28, 0.42)', trailTop: 'rgba(239, 16, 52, 0.56)', trailBot: 'rgba(127, 29, 29, 0.16)' };
      }
      if (this.multiplier >= 10) {
        return { glow: 'rgba(217, 119, 6, 0.48)', trailTop: 'rgba(245, 158, 11, 0.55)', trailBot: 'rgba(180, 83, 9, 0.18)' };
      }
      if (this.multiplier >= 2) {
        return { glow: 'rgba(147, 51, 234, 0.52)', trailTop: 'rgba(219, 39, 119, 0.58)', trailBot: 'rgba(107, 33, 168, 0.22)' };
      }
      return { glow: 'rgba(38, 136, 224, 0.34)', trailTop: 'rgba(239, 16, 52, 0.48)', trailBot: 'rgba(153, 8, 30, 0.14)' };
    },

    drawAviatorPlane(ctx, x, y, angle, scale, elapsedSec = 0, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);

      const planeGlow = ctx.createRadialGradient(-2, 1, 2, -2, 1, 50);
      planeGlow.addColorStop(0, 'rgba(239, 16, 52, 0.38)');
      planeGlow.addColorStop(1, 'rgba(239, 16, 52, 0)');
      ctx.fillStyle = planeGlow;
      ctx.beginPath();
      ctx.arc(-2, 1, 50, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e6082a';
      ctx.beginPath();
      ctx.moveTo(-43, 1);
      ctx.quadraticCurveTo(-41, -15, -30, -17);
      ctx.quadraticCurveTo(-22, -15, -18, -3);
      ctx.lineTo(-43, 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ef1034';
      ctx.lineWidth = 2.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -15);
      ctx.lineTo(-6, -5);
      ctx.moveTo(8, -15);
      ctx.lineTo(11, -5);
      ctx.stroke();

      ctx.fillStyle = '#ef1034';
      ctx.beginPath();
      ctx.moveTo(-19, -15.5);
      ctx.quadraticCurveTo(2, -21, 21, -16);
      ctx.quadraticCurveTo(22.5, -13.2, 17.5, -12.4);
      ctx.quadraticCurveTo(1, -16, -18, -12.8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ef1034';
      ctx.beginPath();
      ctx.moveTo(-44, 1.5);
      ctx.quadraticCurveTo(-24, -1.8, -10, -5.5);
      ctx.quadraticCurveTo(1, -11.5, 13, -7);
      ctx.quadraticCurveTo(27, -7.5, 31, -2.5);
      ctx.quadraticCurveTo(33, 3, 28, 7);
      ctx.quadraticCurveTo(8, 9.2, -43, 4.6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#090a0d';
      ctx.beginPath();
      ctx.moveTo(-6, -5.2);
      ctx.quadraticCurveTo(3, -11.5, 13, -6.2);
      ctx.quadraticCurveTo(3, -4.8, -6, -5.2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ef1034';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(1, -8.5);
      ctx.lineTo(6.5, -5.6);
      ctx.moveTo(6.5, -8.5);
      ctx.lineTo(1, -5.6);
      ctx.stroke();

      ctx.strokeStyle = '#ef1034';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(4, 6.2);
      ctx.lineTo(10, 15.5);
      ctx.lineTo(16, 6.2);
      ctx.stroke();
      ctx.fillStyle = '#090a0d';
      ctx.beginPath();
      ctx.arc(10, 16, 4.2, 0, Math.PI * 2);
      ctx.fill();

      const bladeScale = 0.72 + 0.28 * Math.sin(elapsedSec * 54);
      ctx.strokeStyle = 'rgba(255, 72, 102, 0.62)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(34.5, 0.5, 3.2, 19 * bladeScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ff173d';
      ctx.beginPath();
      ctx.ellipse(31.8, 0.5, 3.6, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },

    drawStage(elapsedSec = 0, crashed = false, crashFlyOverride = null) {
      const canvas = document.getElementById('aviatorCanvas');
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = Math.max(320, Math.round(rect.width || canvas.width));
      const h = Math.max(240, Math.round(rect.height || canvas.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#06070a';
      ctx.fillRect(0, 0, w, h);

      const theme = this.getStageThemeColors();

      const centerGlow = ctx.createRadialGradient(w * 0.52, h * 0.48, 12, w * 0.52, h * 0.48, w * 0.52);
      centerGlow.addColorStop(0, theme.glow);
      centerGlow.addColorStop(0.65, 'rgba(18, 14, 34, 0.24)');
      centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, w, h);

      if (window.Club19?.state?.animEnabled !== false) {
        this.sunburstAngle += this.phase === 'flying' ? 0.0044 : 0.0014;
      }
      ctx.save();
      ctx.translate(0, h);
      ctx.rotate(this.sunburstAngle);
      const rayRadius = Math.hypot(w, h) * 1.32;
      for (let i = 0; i < 28; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(255, 255, 255, 0.008)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rayRadius, (i * Math.PI) / 14, ((i + 1) * Math.PI) / 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const edgeFade = ctx.createRadialGradient(w * 0.48, h * 0.52, w * 0.16, w * 0.5, h * 0.5, w * 0.74);
      edgeFade.addColorStop(0, 'rgba(6, 7, 10, 0)');
      edgeFade.addColorStop(1, 'rgba(4, 5, 8, 0.7)');
      ctx.fillStyle = edgeFade;
      ctx.fillRect(0, 0, w, h);

      const planeScale = w < 480 ? 1.38 : 1.78;

      if (crashed) {
        if (crashFlyOverride) {
          this.drawAviatorPlane(
            ctx,
            crashFlyOverride.x,
            crashFlyOverride.y,
            -0.42,
            crashFlyOverride.scale,
            performance.now() / 1000,
            crashFlyOverride.alpha
          );
        }
        return;
      }

      if (this.phase === 'waiting') {
        const idleBob = window.Club19?.state?.animEnabled !== false ? Math.sin(elapsedSec * 4) * 2.2 : 0;
        this.drawAviatorPlane(ctx, 84, h - 28 + idleBob, -0.04, planeScale, performance.now() / 1000, 1);
        return;
      }

      const climbT = Math.min(1, elapsedSec / 5.2);
      const eased = 1 - Math.pow(1 - climbT, 2.2);
      const cruiseX = Math.min(w - 104, Math.max(220, w * 0.78));
      const cruiseY = Math.max(62, h * 0.27);
      const bobX = window.Club19?.state?.animEnabled !== false ? Math.sin(elapsedSec * 2.1) * 10 * eased : 0;
      const bobY = window.Club19?.state?.animEnabled !== false ? Math.cos(elapsedSec * 2.8) * 7 * eased : 0;

      const endX = 96 + eased * (cruiseX - 96) + bobX;
      const endY = (h - 24) - Math.pow(eased, 1.18) * ((h - 24) - cruiseY) + bobY;
      const ctrlX = endX * 0.56;
      const ctrlY = h - 4;

      const grad = ctx.createLinearGradient(0, endY, 0, h);
      grad.addColorStop(0, theme.trailTop);
      grad.addColorStop(1, theme.trailBot);

      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.lineTo(endX, h);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ef1034';
      ctx.stroke();

      const planeX = endX - 6 * planeScale;
      const planeY = endY - 8 * planeScale;
      this.crashPlanePos = { x: planeX, y: planeY, scale: planeScale };
      this.drawAviatorPlane(ctx, planeX, planeY, -0.18 * (1 - eased * 0.55), planeScale, elapsedSec, 1);
    },

    renderLedger() {
      document.getElementById('ledgerPanelAll')?.classList.toggle('hidden', this.activeLedgerTab !== 'all');
      document.getElementById('ledgerPanelPrevious')?.classList.toggle('hidden', this.activeLedgerTab !== 'previous');
      document.getElementById('ledgerPanelTop')?.classList.toggle('hidden', this.activeLedgerTab !== 'top');
      if (this.activeLedgerTab === 'all') this.renderAllBets();
      else if (this.activeLedgerTab === 'previous') this.renderPreviousBets();
      else this.renderTopRows();
    },

    renderAllBets() {
      const container = document.getElementById('allBetsRows');
      if (!container) return;
      const totalWin = this.liveBets.reduce((s, r) => s + Number(r.win || 0), 0);
      const countEl = document.getElementById('allBetsCount');
      const winEl = document.getElementById('allBetsTotalWin');
      const totalCount = 1222 + this.liveBets.length;
      if (countEl) countEl.textContent = `${totalCount}/${totalCount}`;
      if (winEl) winEl.textContent = totalWin.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const esc = (v) => (window.Club19?.escapeHtml ? window.Club19.escapeHtml(v) : String(v));
      container.innerHTML = this.liveBets.map((r) => `
        <div class="ledger-row ${r.win > 0 ? 'is-win' : ''} ${r.isMine ? 'is-mine' : ''}">
          <span class="player-cell"><span class="mini-av ${r.av || 'av1'}">${r.ico || '🧑'}</span><span>${esc(r.player)}</span></span>
          <span>${Number(r.bet).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          <span style="color:#c084fc;font-weight:700;">${r.mult > 0 ? `${r.mult.toFixed(2)}x` : ''}</span>
          <strong style="color:${r.win > 0 ? '#4ade80' : '#9ca3af'};">${r.win > 0 ? r.win.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}</strong>
        </div>`).join('');
    },

    renderPreviousBets() {
      const resEl = document.getElementById('prevRoundResult');
      const container = document.getElementById('prevBetsRows');
      if (resEl) resEl.textContent = `${Number(this.previousRoundResult).toFixed(2)}x`;
      if (!container) return;
      const esc = (v) => (window.Club19?.escapeHtml ? window.Club19.escapeHtml(v) : String(v));
      container.innerHTML = this.previousBets.map((r) => `
        <div class="ledger-row ${r.win > 0 ? 'is-win' : ''} ${r.isMine ? 'is-mine' : ''}">
          <span class="player-cell"><span class="mini-av ${r.av || 'av1'}">${r.ico || '🧑'}</span><span>${esc(r.player)}</span></span>
          <span>${Number(r.bet).toFixed(2)}</span>
          <span style="color:#c084fc;font-weight:700;">${r.mult > 0 ? `${r.mult.toFixed(2)}x` : '-'}</span>
          <strong style="color:${r.win > 0 ? '#4ade80' : '#9ca3af'};">${r.win > 0 ? r.win.toFixed(2) : '0.00'}</strong>
        </div>`).join('');
    },

    renderTopRows() {
      const container = document.getElementById('topRowsList');
      if (!container) return;
      const scale = this.topTimeframe === 'year' ? 3.2 : this.topTimeframe === 'month' ? 1.8 : 1.0;
      container.innerHTML = [
        { player: '1***8', bet: 10, mult: 412.81, win: 4128.1, max: 602.73 },
        { player: '1***b', bet: 8000, mult: 158.67, win: 1269401.83, max: 1202.01 },
        { player: '1***6', bet: 10, mult: 215.92, win: 2159.2, max: 602.73 }
      ].map((i) => `<div class="top-stat-card"><div class="top-card-head"><strong>${i.player}</strong><span>16.12.26</span></div><div class="top-card-metrics"><div><span>Bet</span><strong>${i.bet.toFixed(2)}</strong></div><div><span>Win</span><strong>${(i.win * scale).toFixed(2)}</strong></div><div><span>Max</span><strong>${i.max}x</strong></div></div></div>`).join('');
    }
  };

  window.AviatorGame = AviatorGame;
})();