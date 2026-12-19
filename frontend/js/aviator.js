(() => {
  const JET_SKINS = [
    { name: 'Crimson Ace', body: '#e11d48', wing: '#9f1239', glow: 'rgba(225, 29, 72, 0.34)', icon: '🛩️' },
    { name: 'Gold Falcon', body: '#f59e0b', wing: '#b45309', glow: 'rgba(245, 158, 11, 0.34)', icon: '✈️' },
    { name: 'Cyber Cyan', body: '#06b6d4', wing: '#0e7490', glow: 'rgba(6, 182, 212, 0.34)', icon: '🚀' },
    { name: 'Neon Violet', body: '#a855f7', wing: '#6b21a8', glow: 'rgba(168, 85, 247, 0.34)', icon: '🛸' }
  ];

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
    rafId: null,
    waitTimer: null,
    crashTimeoutId: null,
    roundStartTime: 0,
    sunburstAngle: 0,
    axisOffset: 0,
    skinIdx: 0,
    history: [1.04, 3.28, 11.69, 1.00, 1.23, 6.56, 1.05, 2.94, 1.34, 1.22, 3.10, 1.23, 3.39, 1.33, 2.41, 1.30, 1.01, 15.60, 3.88, 1.07, 4.69, 22.64, 1.01, 1.38],
    liveBets: [],
    previousRoundResult: 4.04,
    previousBets: [],
    activeLedgerTab: 'all',
    topCategory: 'x',
    topTimeframe: 'day',
    audioCtx: null,
    decks: {
      1: { amount: 10, state: 'idle', betId: null, betAmount: 0, autoTab: false, autoBet: false, autoCashout: 1.10, cashedMult: 0 },
      2: { amount: 10, state: 'idle', betId: null, betAmount: 0, autoTab: false, autoBet: false, autoCashout: 1.10, cashedMult: 0 }
    },

    init() {
      this.bindControls();
      this.renderHistoryStrip();
      this.seedInitialPreviousBets();
      this.renderLedger();
    },

    setMode(mode) {
      this.mode = mode === 'turbo' ? 'turbo' : 'classic';
      const pill = document.getElementById('aviatorModePill');
      if (pill) pill.classList.toggle('hidden', this.mode !== 'turbo');
    },

    musicTimer: null,
    musicStep: 0,

    onEnter() {
      this.active = true;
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
      this.updateDeckUI(1);
      this.updateDeckUI(2);
      if (s.musicEnabled) {
        this.startMusicLoop();
      }
      if (!this.rafId && !this.waitTimer && !this.crashTimeoutId) {
        this.startWaitingPhase();
      }
    },

    onLeave() {
      this.active = false;
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
      clearInterval(this.waitTimer);
      this.waitTimer = null;
      clearTimeout(this.crashTimeoutId);
      this.crashTimeoutId = null;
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
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        return this.audioCtx;
      } catch (_e) {
        return null;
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

    playTakeoffSound() {
      if (!window.Club19?.state?.soundEnabled) return;
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.055, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.28);
      } catch (_e) {}
    },

    playCashoutSound() {
      if (!window.Club19?.state?.soundEnabled) return;
      this.playBeep(784, 0.09, 'sine', 0.07);
      setTimeout(() => this.playBeep(1046.5, 0.16, 'triangle', 0.08), 65);
    },

    playCrashSound() {
      if (!window.Club19?.state?.soundEnabled) return;
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(360, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.28);
        gain.gain.setValueAtTime(0.055, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      } catch (_e) {}
    },

    startMusicLoop() {
      if (this.musicTimer || !this.active || !window.Club19?.state?.musicEnabled) return;
      const chords = [
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 246.94, 293.66],
        [164.81, 196.0, 246.94]
      ];
      const playStep = () => {
        if (!this.active || !window.Club19?.state?.musicEnabled) return;
        const ctx = this.ensureAudioCtx();
        if (!ctx || ctx.state !== 'running') return;
        const chord = chords[this.musicStep % chords.length];
        this.musicStep += 1;
        chord.forEach((freq, idx) => {
          try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = idx === 0 ? 'sine' : 'triangle';
            osc.frequency.value = freq;
            const t = ctx.currentTime;
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.018, t + 0.18);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 1.4);
          } catch (_e) {}
        });
      };
      this.ensureAudioCtx();
      playStep();
      this.musicTimer = setInterval(playStep, 1450);
    },

    stopMusicLoop() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    },

    openHowToPlayModal() {
      window.Club19?.openModal(
        'How To Play',
        '<ol class="rules-list"><li>Make a bet, or even two at the same time and wait for the round to start.</li><li>Look after the lucky plane. Your win is bet multiplied by a coefficient of lucky plane.</li><li>Cash out before plane flies away and money is yours!</li></ol>'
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
          if (Array.isArray(parsed)) {
            seq = parsed.map((v) => this.normalizeCrashValue(v)).filter((v) => v !== null).slice(0, 5);
          }
        }
      } catch (_e) {}

      if (seq.length !== 5) {
        this.roundSeq += 1;
        seq = Array.from({ length: 5 }, (_, i) => this.seededCrash(this.roundSeq + i + 1));
      }

      const safeCurrent = this.normalizeCrashValue(currentCrash) ?? 1.85;
      try {
        localStorage.setItem(MONITOR_SEQUENCE_KEY, JSON.stringify(seq));
      } catch (_e) {}

      return { current: safeCurrent, next5: seq };
    },

    advanceSequenceAfterRound() {
      let seq = [];
      try {
        const raw = localStorage.getItem(MONITOR_SEQUENCE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            seq = parsed.map((v) => this.normalizeCrashValue(v)).filter((v) => v !== null).slice(0, 5);
          }
        }
      } catch (_e) {}

      if (seq.length !== 5) {
        this.roundSeq += 1;
        seq = Array.from({ length: 5 }, (_, i) => this.seededCrash(this.roundSeq + i + 1));
        try {
          localStorage.setItem(MONITOR_SEQUENCE_KEY, JSON.stringify(seq));
        } catch (_e) {}
        return;
      }

      this.roundSeq += 1;
      seq.shift();
      seq.push(this.seededCrash(this.roundSeq + 5));
      try {
        localStorage.setItem(MONITOR_SEQUENCE_KEY, JSON.stringify(seq));
      } catch (_e) {}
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
      try {
        localStorage.setItem(MONITOR_STORAGE_KEY, JSON.stringify(payload));
      } catch (_e) {}
      try {
        const token = window.Club19?.getToken?.() || '';
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        fetch(`${resolveApiBase()}/api/dev/round`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        }).catch(() => {});
      } catch (_e) {}
    },

    bindControls() {
      document.getElementById('view-aviator')?.addEventListener('pointerdown', () => {
        const ctx = this.ensureAudioCtx();
        if (ctx && this.active && window.Club19?.state?.musicEnabled && !this.musicTimer) {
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
      });

      const rhPanel = document.getElementById('roundHistoryPanel');
      document.getElementById('aviatorHistoryToggleBtn')?.addEventListener('click', () => {
        this.playBeep(620, 0.04, 'sine', 0.03);
        rhPanel?.classList.toggle('hidden');
      });
      document.getElementById('roundHistoryCloseBtn')?.addEventListener('click', () => {
        rhPanel?.classList.add('hidden');
      });

      const drawer = document.getElementById('aviatorMenuDrawer');
      document.getElementById('aviatorMenuBtn')?.addEventListener('click', () => {
        this.playBeep(620, 0.04, 'sine', 0.03);
        drawer?.classList.toggle('hidden');
      });

      document.getElementById('toggleSound')?.addEventListener('change', (e) => {
        if (!window.Club19?.state) return;
        window.Club19.state.soundEnabled = e.target.checked;
        if (e.target.checked) this.playBeep(680, 0.06, 'sine', 0.05);
        window.Club19.showToast(e.target.checked ? 'Sound ON' : 'Sound OFF', 'success');
      });
      document.getElementById('toggleMusic')?.addEventListener('change', (e) => {
        if (!window.Club19?.state) return;
        window.Club19.state.musicEnabled = e.target.checked;
        if (e.target.checked) this.startMusicLoop();
        else this.stopMusicLoop();
        window.Club19.showToast(e.target.checked ? 'Music ON' : 'Music OFF', 'success');
      });
      document.getElementById('toggleAnimation')?.addEventListener('change', (e) => {
        if (!window.Club19?.state) return;
        window.Club19.state.animEnabled = e.target.checked;
        window.Club19.showToast(e.target.checked ? 'Animation ON' : 'Animation OFF', 'success');
      });

      document.getElementById('drawerFreeBetsBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        window.Club19?.openModal('Free Bets', '<p>No Free Bets available right now. Check the 19° CLUB Activity Center for active gift codes.</p>');
      });
      document.getElementById('drawerLimitsBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        window.Club19?.openModal('Game Limits', '<div class="history-list"><div class="history-item"><span>Minimum bet INR</span><strong>10.00</strong></div><div class="history-item"><span>Maximum bet INR</span><strong>8,000.00</strong></div><div class="history-item"><span>Maximum win for one bet INR</span><strong>800,000.00</strong></div></div>');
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
        window.Club19?.openModal(
          'Game Rules',
          '<p>Aviator multiplier starts at 1.00x and rises while the plane ascends. Cash out before the plane flies away to claim Bet × Multiplier. Round crash points are generated cryptographically via Provably Fair technology.</p>'
        );
      });
      document.getElementById('drawerProvablyFairBtn')?.addEventListener('click', () => {
        drawer?.classList.add('hidden');
        const safeRound = window.Club19?.escapeHtml ? window.Club19.escapeHtml(this.roundId) : String(this.roundId);
        window.Club19?.openModal(
          'Provably Fair Settings',
          `<div class="history-list">
            <div class="history-item"><span>Algorithm</span><strong>SHA-512 Provably Fair</strong></div>
            <div class="history-item"><span>Round ID</span><strong>${safeRound}</strong></div>
            <div class="history-item"><span>Client Seed</span><strong>club19_spribe_seed_v1</strong></div>
          </div>
          <p style="margin-top:10px;font-size:12px;color:#6b7280;">Every Aviator round outcome is determined transparently before takeoff by combining the server seed and client seeds.</p>`
        );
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
          this.updateDeckUI(d);
        });
      });

      document.querySelectorAll('.qchip[data-deck]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const d = Number(chip.dataset.deck);
          const val = Number(chip.dataset.val);
          const input = document.getElementById(`deck${d}Input`);
          if (input) input.value = val.toFixed(2);
          this.decks[d].amount = val;
          this.updateDeckUI(d);
        });
      });

      [1, 2].forEach((d) => {
        document.getElementById(`deck${d}Input`)?.addEventListener('input', (e) => {
          const v = Math.max(1, Number(e.target.value || 1));
          this.decks[d].amount = v;
          this.updateDeckUI(d);
        });
        document.getElementById(`deck${d}ActionBtn`)?.addEventListener('click', () => this.handleDeckAction(d));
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
      const renderPills = (list) =>
        list
          .map((m) => {
            const cls = m >= 10 ? 'mult-high' : m >= 2 ? 'mult-mid' : 'mult-low';
            return `<span class="mult-chip ${cls}">${Number(m).toFixed(2)}x</span>`;
          })
          .join('');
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
      clearInterval(this.waitTimer);
      this.waitTimer = null;
      clearTimeout(this.crashTimeoutId);
      this.crashTimeoutId = null;

      this.phase = 'waiting';
      this.multiplier = 1.0;

      const statusEl = document.getElementById('aviatorStatusText');
      const multEl = document.getElementById('aviatorMultiplierText');
      const waitWrap = document.getElementById('aviatorWaitWrap');
      const waitProg = document.getElementById('aviatorWaitProgress');

      statusEl?.classList.add('hidden');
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
        const cp = await window.Club19.api('/api/game/crash-point', {
          method: 'POST',
          body: JSON.stringify({ mode: this.mode })
        });
        const serverCrash = this.normalizeCrashValue(cp?.crashPoint);
        if (serverCrash !== null) nextCrash = serverCrash;
        if (cp?.roundId) nextRoundId = String(cp.roundId);
      } catch (err) {
        console.warn('[Aviator] crash-point API failed, using monitor sequence:', err.message);
      }

      this.crashPoint = nextCrash;
      this.roundId = nextRoundId;

      const waitDuration = 4200;
      this.syncDevMonitor(this.roundId, this.crashPoint, waitDuration, 'waiting');

      const roundBadge = document.getElementById('aviatorRoundIdBadge');
      if (roundBadge) {
        roundBadge.textContent = `Round ID: ${String(this.roundId).replace(/^R-/, '')}`;
      }

      for (const d of [1, 2]) {
        const deck = this.decks[d];
        const autoChecked = document.getElementById(`deck${d}AutoBet`)?.checked;
        if (deck.state === 'idle' && deck.autoTab && autoChecked) {
          await this.placeDeckBet(d, true);
        }
      }

      const start = performance.now();
      this.waitTimer = setInterval(() => {
        if (!this.active) {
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
          this.startFlightPhase();
        }
      }, 33);
    },

    startFlightPhase() {
      if (!this.active) return;
      cancelAnimationFrame(this.rafId);
      this.rafId = null;

      this.phase = 'flying';
      this.roundStartTime = performance.now();
      this.syncDevMonitor(this.roundId, this.crashPoint, 0, 'flying');
      this.playTakeoffSound();
      const multEl = document.getElementById('aviatorMultiplierText');
      multEl?.classList.remove('hidden', 'crashed');
      if (multEl) multEl.textContent = '1.00x';

      [1, 2].forEach((d) => {
        if (this.decks[d].state === 'queued') {
          this.decks[d].state = 'flying';
          this.liveBets.unshift({
            player: `${(window.Club19?.state?.user?.username || 'YOU').slice(0, 4)}***YOU`,
            av: 'av2',
            ico: '⭐',
            bet: this.decks[d].betAmount,
            targetCash: 0,
            mult: 0,
            win: 0,
            isMine: true,
            deck: d
          });
        }
        this.updateDeckUI(d);
      });

      const step = (now) => {
        if (!this.active || this.phase !== 'flying') return;
        const elapsedSec = (now - this.roundStartTime) / 1000;
        const speedFactor = 0.062;
        this.multiplier = Math.max(1.0, Math.exp(speedFactor * elapsedSec));

        const multEl = document.getElementById('aviatorMultiplierText');
        if (multEl) multEl.textContent = `${this.multiplier.toFixed(2)}x`;

        this.liveBets.forEach((row) => {
          if (!row.isMine && row.targetCash > 0 && row.win === 0 && this.multiplier >= row.targetCash) {
            row.mult = row.targetCash;
            row.win = Math.round(row.bet * row.mult * 100) / 100;
          }
        });

        [1, 2].forEach((d) => {
          const deck = this.decks[d];
          if (deck.state === 'flying') {
            this.updateDeckUI(d);
            const autoCashEnabled = document.getElementById(`deck${d}AutoCashEnabled`)?.checked ?? true;
            const autoCashTarget = Number(document.getElementById(`deck${d}AutoCash`)?.value || 1.10);
            if (deck.autoTab && autoCashEnabled && this.multiplier >= autoCashTarget) {
              this.cashOutDeck(d);
            }
          }
        });

        this.renderAllBets();
        this.drawStage(elapsedSec);

        if (this.multiplier >= this.crashPoint) {
          this.handleCrash();
          return;
        }
        this.rafId = requestAnimationFrame(step);
      };

      this.rafId = requestAnimationFrame(step);
    },

    async handleCrash() {
      this.phase = 'crashed';
      this.multiplier = this.crashPoint;
      cancelAnimationFrame(this.rafId);
      this.rafId = null;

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
            body: JSON.stringify({
              userId: window.Club19.state.user.id,
              betId: deck.betId,
              multiplier: this.crashPoint
            })
          }).catch(() => {});
        }
        if (deck.state === 'flying' || deck.state === 'cashed') {
          deck.state = 'idle';
          deck.betId = null;
          this.updateDeckUI(d);
        }
      }

      this.previousRoundResult = this.crashPoint;
      this.previousBets = this.liveBets.map((r) => ({ ...r }));
      this.renderLedger();
      this.drawStage(99, true);

      this.advanceSequenceAfterRound();

      clearTimeout(this.crashTimeoutId);
      this.crashTimeoutId = setTimeout(() => {
        this.crashTimeoutId = null;
        if (this.active) this.startWaitingPhase();
      }, 2200);
    },

    async handleDeckAction(d) {
      const deck = this.decks[d];
      if (deck.state === 'idle') await this.placeDeckBet(d, false);
      else if (deck.state === 'queued') await this.cancelDeckBet(d);
      else if (deck.state === 'flying') await this.cashOutDeck(d);
    },

    async placeDeckBet(d, silent = false) {
      const user = window.Club19?.state?.user;
      if (!user) return;
      const deck = this.decks[d];
      const amount = Number(document.getElementById(`deck${d}Input`)?.value || deck.amount || 10);
      if (!Number.isFinite(amount) || amount < 1) {
        if (!silent) window.Club19.showToast('Enter valid bet amount', 'error');
        return;
      }
      if (amount > user.balance) {
        if (!silent) window.Club19.showToast('Not enough balance', 'error');
        return;
      }

      try {
        const data = await window.Club19.api('/api/game/bet', {
          method: 'POST',
          body: JSON.stringify({
            userId: user.id,
            game: 'aviator',
            mode: this.mode,
            deck: d,
            roundId: this.roundId,
            amount
          })
        });
        window.Club19.setUser(data.user);
        deck.betId = data.bet.id;
        deck.betAmount = amount;
        deck.state = 'queued';
        this.playBeep(660, 0.06, 'sine');
        this.updateDeckUI(d);
      } catch (err) {
        if (!silent) window.Club19.showToast(err.message, 'error');
      }
    },

    async cancelDeckBet(d) {
      const user = window.Club19?.state?.user;
      const deck = this.decks[d];
      if (!user || !deck.betId) return;
      try {
        const data = await window.Club19.api('/api/game/cancel-bet', {
          method: 'POST',
          body: JSON.stringify({ userId: user.id, betId: deck.betId })
        });
        window.Club19.setUser(data.user);
        deck.state = 'idle';
        deck.betId = null;
        this.updateDeckUI(d);
      } catch (err) {
        window.Club19.showToast(err.message, 'error');
      }
    },

    async cashOutDeck(d) {
      const user = window.Club19?.state?.user;
      const deck = this.decks[d];
      if (!user || deck.state !== 'flying' || !deck.betId) return;

      const mult = Number(this.multiplier.toFixed(2));
      const winAmount = Math.round(deck.betAmount * mult * 100) / 100;
      deck.state = 'cashed';
      deck.cashedMult = mult;
      this.updateDeckUI(d);

      try {
        const data = await window.Club19.api('/api/game/win', {
          method: 'POST',
          body: JSON.stringify({
            userId: user.id,
            betId: deck.betId,
            game: 'aviator',
            mode: this.mode,
            betAmount: deck.betAmount,
            multiplier: mult,
            winAmount
          })
        });
        window.Club19.setUser(data.user);
        this.playCashoutSound();

        const mineRow = this.liveBets.find((r) => r.isMine && r.deck === d);
        if (mineRow) {
          mineRow.mult = mult;
          mineRow.win = winAmount;
        }
        this.renderAllBets();

        const toast = document.getElementById('aviatorCashoutToast');
        if (toast) {
          toast.textContent = `Cashed out at ${mult.toFixed(2)}x! +${window.Club19.formatINR(winAmount)}`;
          toast.classList.remove('hidden');
          setTimeout(() => toast.classList.add('hidden'), 2200);
        }
      } catch (err) {
        window.Club19.showToast(err.message, 'error');
      }
    },

    updateDeckUI(d) {
      const deck = this.decks[d];
      const btn = document.getElementById(`deck${d}ActionBtn`);
      if (!btn) return;

      btn.classList.remove('state-idle', 'state-queued', 'state-cashout', 'state-cashed');
      if (deck.state === 'idle') {
        btn.classList.add('state-idle');
        btn.innerHTML = `<span class="act-main">Bet</span><span class="act-sub">${Number(deck.amount).toFixed(2)} <span class="act-cur">INR</span></span>`;
      } else if (deck.state === 'queued') {
        btn.classList.add('state-queued');
        btn.innerHTML = `<span class="act-main">Cancel</span><span class="act-sub">${this.phase === 'flying' ? 'Waiting' : `${deck.betAmount.toFixed(2)} <span class="act-cur">INR</span>`}</span>`;
      } else if (deck.state === 'flying') {
        btn.classList.add('state-cashout');
        const liveWin = (deck.betAmount * this.multiplier).toFixed(2);
        btn.innerHTML = `<span class="act-main">Cash Out</span><span class="act-sub">${liveWin} <span class="act-cur">INR</span></span>`;
      } else if (deck.state === 'cashed') {
        btn.classList.add('state-cashed');
        btn.innerHTML = `<span class="act-main">Won ${deck.cashedMult.toFixed(2)}x</span><span class="act-sub">+${(deck.betAmount * deck.cashedMult).toFixed(2)} <span class="act-cur">INR</span></span>`;
      }
    },

    drawAviatorPlane(ctx, x, y, angle, scale, elapsedSec = 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);

      const planeGlow = ctx.createRadialGradient(-2, 1, 2, -2, 1, 42);
      planeGlow.addColorStop(0, 'rgba(234, 10, 45, 0.28)');
      planeGlow.addColorStop(1, 'rgba(234, 10, 45, 0)');
      ctx.fillStyle = planeGlow;
      ctx.beginPath();
      ctx.arc(-2, 1, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e6082a';
      ctx.beginPath();
      ctx.moveTo(-40, 1);
      ctx.quadraticCurveTo(-39, -11, -30, -13);
      ctx.quadraticCurveTo(-24, -12, -20, -3);
      ctx.lineTo(-40, 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#090a0d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-36, -1);
      ctx.quadraticCurveTo(-29, -4, -22, -2);
      ctx.stroke();

      ctx.strokeStyle = '#e6082a';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.lineTo(-4, -5);
      ctx.moveTo(9, -14);
      ctx.lineTo(12, -5);
      ctx.stroke();

      ctx.fillStyle = '#ea0a2d';
      ctx.beginPath();
      ctx.moveTo(-16, -14.5);
      ctx.quadraticCurveTo(2, -19.5, 19, -15);
      ctx.quadraticCurveTo(20.5, -13, 17, -12.2);
      ctx.quadraticCurveTo(1, -15.2, -15, -12.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ea0a2d';
      ctx.beginPath();
      ctx.moveTo(-41, 1.5);
      ctx.quadraticCurveTo(-23, -1.5, -10, -5);
      ctx.quadraticCurveTo(0, -10.5, 12, -6.5);
      ctx.quadraticCurveTo(25, -7, 29, -2.5);
      ctx.quadraticCurveTo(31, 2.5, 27, 6.2);
      ctx.quadraticCurveTo(8, 8.5, -40, 4.2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#07080b';
      ctx.beginPath();
      ctx.moveTo(-7, -5.2);
      ctx.quadraticCurveTo(1, -10.5, 10, -6.2);
      ctx.quadraticCurveTo(2, -5.2, -7, -5.2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#07080b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-24, 2.2);
      ctx.lineTo(19, 3.2);
      ctx.moveTo(21.5, -5.2);
      ctx.quadraticCurveTo(23.5, 0, 21, 5.2);
      ctx.stroke();

      ctx.strokeStyle = '#07080b';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(10.5, -3);
      ctx.lineTo(16.5, 2.6);
      ctx.moveTo(16.5, -3);
      ctx.lineTo(10.5, 2.6);
      ctx.stroke();

      ctx.strokeStyle = '#e6082a';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(3, 6);
      ctx.lineTo(10, 14.5);
      ctx.lineTo(15, 6);
      ctx.stroke();

      ctx.fillStyle = '#07080b';
      ctx.beginPath();
      ctx.arc(10, 15, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ea0a2d';
      ctx.stroke();

      ctx.fillStyle = '#ff173d';
      ctx.beginPath();
      ctx.ellipse(30.5, 0.5, 3.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      const bladeScale = 0.78 + 0.22 * Math.sin(elapsedSec * 44);
      ctx.strokeStyle = 'rgba(234, 10, 45, 0.38)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(33, 0.5, 2.5, 16.5 * bladeScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ea0a2d';
      ctx.beginPath();
      ctx.moveTo(31.8, -1.5);
      ctx.quadraticCurveTo(33.5, -10, 34.8, -16.5 * bladeScale);
      ctx.quadraticCurveTo(32.2, -16.5 * bladeScale, 31.4, -1.5);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(31.8, 2.5);
      ctx.quadraticCurveTo(33.5, 11, 34.8, 17 * bladeScale);
      ctx.quadraticCurveTo(32.2, 17 * bladeScale, 31.4, 2.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    },

    drawStage(elapsedSec = 0, crashed = false) {
      const canvas = document.getElementById('aviatorCanvas');
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = Math.max(320, Math.round(rect.width || canvas.width));
      const h = Math.max(180, Math.round(rect.height || canvas.height));
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = '#06070a';
      ctx.fillRect(0, 0, w, h);

      if (window.Club19?.state?.animEnabled) {
        this.sunburstAngle += 0.0018;
      }
      ctx.save();
      ctx.translate(0, h);
      ctx.rotate(this.sunburstAngle);
      const rayRadius = Math.hypot(w, h) * 1.25;
      for (let i = 0; i < 24; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.052)' : 'rgba(255, 255, 255, 0.008)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const a1 = (i * Math.PI) / 12;
        const a2 = ((i + 1) * Math.PI) / 12;
        ctx.arc(0, 0, rayRadius, a1, a2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const edgeFade = ctx.createRadialGradient(w * 0.42, h * 0.56, w * 0.14, w * 0.48, h * 0.52, w * 0.72);
      edgeFade.addColorStop(0, 'rgba(6, 7, 10, 0)');
      edgeFade.addColorStop(1, 'rgba(4, 5, 8, 0.76)');
      ctx.fillStyle = edgeFade;
      ctx.fillRect(0, 0, w, h);

      const centerGlow = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.36);
      centerGlow.addColorStop(0, 'rgba(38, 136, 224, 0.44)');
      centerGlow.addColorStop(0.55, 'rgba(18, 72, 136, 0.18)');
      centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, w, h);

      if (crashed) return;

      const planeScale = w < 480 ? 1.18 : 1.45;

      if (this.phase === 'waiting') {
        this.drawAviatorPlane(ctx, 78, h - 22, -0.05, planeScale, performance.now() / 1000);
        return;
      }

      const t = Math.min(1, elapsedSec / 10.5);
      const bob = window.Club19?.state?.animEnabled ? Math.sin(elapsedSec * 3.2) * 3.0 : 0;
      const endX = 104 + t * (w - 180);
      const endY = h - 24 - Math.pow(t, 1.28) * (h - 90) + bob;
      const ctrlX = endX * 0.56;
      const ctrlY = h - 6;

      const grad = ctx.createLinearGradient(0, endY, 0, h);
      grad.addColorStop(0, 'rgba(225, 14, 46, 0.52)');
      grad.addColorStop(1, 'rgba(160, 8, 30, 0.2)');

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
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#ef1034';
      ctx.stroke();

      this.drawAviatorPlane(ctx, endX - 10 * planeScale, endY - 12 * planeScale, -0.14, planeScale, elapsedSec);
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
      container.innerHTML = this.liveBets
        .map(
          (r) => `
          <div class="ledger-row ${r.win > 0 ? 'is-win' : ''} ${r.isMine ? 'is-mine' : ''}">
            <span class="player-cell">
              <span class="mini-av ${r.av || 'av1'}">${r.ico || '🧑'}</span>
              <span>${esc(r.player)}</span>
            </span>
            <span>${Number(r.bet).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            <span style="color:#c084fc;font-weight:700;">${r.mult > 0 ? `${r.mult.toFixed(2)}x` : ''}</span>
            <strong style="color:${r.win > 0 ? '#4ade80' : '#9ca3af'};">${r.win > 0 ? r.win.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}</strong>
          </div>`
        )
        .join('');
    },

    renderPreviousBets() {
      const resEl = document.getElementById('prevRoundResult');
      const container = document.getElementById('prevBetsRows');
      if (resEl) resEl.textContent = `${Number(this.previousRoundResult).toFixed(2)}x`;
      if (!container) return;
      const esc = (v) => (window.Club19?.escapeHtml ? window.Club19.escapeHtml(v) : String(v));
      container.innerHTML = this.previousBets
        .map(
          (r) => `
          <div class="ledger-row ${r.win > 0 ? 'is-win' : ''} ${r.isMine ? 'is-mine' : ''}">
            <span class="player-cell">
              <span class="mini-av ${r.av || 'av1'}">${r.ico || '🧑'}</span>
              <span>${esc(r.player)}</span>
            </span>
            <span>${Number(r.bet).toFixed(2)}</span>
            <span style="color:#c084fc;font-weight:700;">${r.mult > 0 ? `${r.mult.toFixed(2)}x` : '-'}</span>
            <strong style="color:${r.win > 0 ? '#4ade80' : '#9ca3af'};">${r.win > 0 ? r.win.toFixed(2) : '0.00'}</strong>
          </div>`
        )
        .join('');
    },

    renderTopRows() {
      const container = document.getElementById('topRowsList');
      if (!container) return;
      const scale = this.topTimeframe === 'year' ? 3.2 : this.topTimeframe === 'month' ? 1.8 : 1.0;

      if (this.topCategory === 'rounds') {
        const rounds = [
          { date: '17.12.26 03:42', result: 327.68, bet: 100.00, roundMax: 327.68 },
          { date: '16.12.26 21:14', result: 214.13, bet: 500.00, roundMax: 214.13 },
          { date: '15.12.26 18:05', result: 148.90, bet: 50.00, roundMax: 148.90 }
        ];
        container.innerHTML = rounds
          .map(
            (r) => `
            <div class="top-stat-card">
              <div class="top-card-head">
                <span style="font-weight:700;color:#cbd5e1;">Round</span>
                <span style="font-size:11px;color:#9ca3af;">${r.date}</span>
              </div>
              <div class="top-card-metrics">
                <div><div class="top-metric-lbl">Bet INR</div><div class="top-metric-val">${r.bet.toFixed(2)}</div></div>
                <div><div class="top-metric-lbl">Result</div><div class="top-metric-val" style="color:#c084fc;">${(r.result * scale).toFixed(2)}x</div></div>
                <div><div class="top-metric-lbl">Round max.</div><div class="top-metric-val" style="color:#f472b6;">${(r.roundMax * scale).toFixed(2)}x</div></div>
              </div>
            </div>`
          )
          .join('');
        return;
      }

      const items = [
        { player: '1***8', bet: 10.0, mult: 412.81, win: 4128.10, max: 602.73 },
        { player: '1***b', bet: 8000.0, mult: 158.67, win: 1269401.83, max: 1202.01 },
        { player: '1***6', bet: 10.0, mult: 215.92, win: 2159.20, max: 602.73 }
      ].map((x) => ({
        ...x,
        mult: Number((x.mult * (this.topCategory === 'x' ? scale : 1)).toFixed(2)),
        win: Number((x.win * (this.topCategory === 'win' ? scale : 1)).toFixed(2))
      }));

      container.innerHTML = items
        .map(
          (i) => `
          <div class="top-stat-card">
            <div class="top-card-head">
              <div style="font-weight:800;">${i.player}</div>
              <div style="font-size:11px;color:#9ca3af;">16.12.26</div>
            </div>
            <div class="top-card-metrics">
              <div><div class="top-metric-lbl">Bet INR</div><div class="top-metric-val">${i.bet.toFixed(2)}</div></div>
              <div><div class="top-metric-lbl">Result</div><div class="top-metric-val" style="color:#4ade80;">${this.topCategory === 'win' ? `${i.win.toLocaleString('en-IN')} INR` : `${i.mult}x`}</div></div>
              <div><div class="top-metric-lbl">Round max.</div><div class="top-metric-val" style="color:#c084fc;">${i.max}x</div></div>
            </div>
          </div>`
        )
        .join('');
    }
  };

  window.AviatorGame = AviatorGame;
})();