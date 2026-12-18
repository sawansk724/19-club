(() => {
  const MinesGame = {
    active: false,
    totalTiles: 25,
    minesCount: 3,
    betAmount: 10,
    autoGame: false,
    activeRound: false,
    autoRunning: false,
    betId: null,
    mineIndices: new Set(),
    revealedIndices: new Set(),
    selectedAutoIndices: new Set(),
    currentMultiplier: 1.0,
    currentGameId: '',
    recentGameIds: [],
    autoRevealTimer: null,
    audioCtx: null,

    init() {
      this.currentGameId = this.generateGameId();
      this.bindControls();
      this.renderGameIdDropdown();
      this.renderBoard();
      this.updateReadouts();
    },

    generateGameId() {
      return `M${Math.floor(1000000 + Math.random() * 8999999)}`;
    },

    onEnter() {
      this.active = true;
      const soundToggle = document.getElementById('minesToggleSound');
      if (soundToggle) soundToggle.checked = Boolean(window.Club19.state.soundEnabled);

      const betInput = document.getElementById('minesBetInput');
      if (betInput && !this.activeRound) {
        betInput.value = this.betAmount.toFixed(2);
      }

      if (!this.activeRound && !this.autoRunning) {
        this.revealedIndices.clear();
        this.mineIndices.clear();
        this.renderBoard(false);
        this.updateReadouts();
      }
    },

    onLeave() {
      this.active = false;
      clearTimeout(this.autoRevealTimer);
      this.autoRunning = false;
      this.closeAllPopovers();
    },

    closeAllPopovers() {
      document.getElementById('minesMenuDrawer')?.classList.add('hidden');
      document.getElementById('minesGameIdDropdown')?.classList.add('hidden');
      document.getElementById('minesPresetPopover')?.classList.add('hidden');
    },

    // ==================== WEB AUDIO ENGINE ====================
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

    playTone(freq, duration = 0.08, type = 'sine', volume = 0.06, endFreq = null) {
      if (!window.Club19?.state?.soundEnabled) return;
      const ctx = this.ensureAudioCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq && endFreq > 0) {
          osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
        }
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch (_e) {}
    },

    playClick() {
      this.playTone(680, 0.045, 'triangle', 0.045, 520);
    },

    playBetSound() {
      this.playTone(380, 0.14, 'triangle', 0.06, 580);
    },

    playGemSound(gemCount = 1) {
      if (!window.Club19?.state?.soundEnabled) return;
      const base = 520 + Math.min(gemCount, 12) * 45;
      this.playTone(base, 0.12, 'sine', 0.07, base * 1.25);
      setTimeout(() => this.playTone(base * 1.5, 0.14, 'triangle', 0.05), 45);
    },

    playBombSound() {
      this.playTone(170, 0.34, 'sawtooth', 0.08, 42);
      setTimeout(() => this.playTone(95, 0.25, 'triangle', 0.06, 36), 50);
    },

    playCashoutSound() {
      if (!window.Club19?.state?.soundEnabled) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        setTimeout(() => this.playTone(freq, 0.14, 'triangle', 0.065), idx * 65);
      });
    },

    // ==================== CONTROLS & MENU ====================
    bindControls() {
      document.getElementById('minesLobbyBtn')?.addEventListener('click', () => {
        this.playClick();
        window.Club19.navigate('home');
      });

      document.getElementById('minesHowToPlayBtn')?.addEventListener('click', () => {
        this.playClick();
        this.openHowToPlayModal();
      });

      document.getElementById('minesMenuBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.playClick();
        document.getElementById('minesGameIdDropdown')?.classList.add('hidden');
        document.getElementById('minesPresetPopover')?.classList.add('hidden');
        document.getElementById('minesMenuDrawer')?.classList.toggle('hidden');
      });

      document.getElementById('minesToggleSound')?.addEventListener('change', (e) => {
        const enabled = Boolean(e.target.checked);
        window.Club19.state.soundEnabled = enabled;
        const avSound = document.getElementById('toggleSound');
        if (avSound) avSound.checked = enabled;
        if (enabled) this.playClick();
        window.Club19.showToast(`Sound ${enabled ? 'On' : 'Off'}`, 'success');
      });

      document.getElementById('minesDrawerHistoryBtn')?.addEventListener('click', () => {
        this.playClick();
        this.closeAllPopovers();
        window.WalletModule?.openGameHistoryModal();
      });

      document.getElementById('minesDrawerRulesBtn')?.addEventListener('click', () => {
        this.playClick();
        this.closeAllPopovers();
        window.Club19.openModal(
          'Game Rules',
          `
          <ul class="rules-list">
            <li><strong>MINES 5×5 Grid:</strong> Choose between <strong>1 and 24</strong> hidden mines before starting a round.</li>
            <li>Each safe tile reveals a glowing <strong>💎 Diamond</strong> and increases your round multiplier.</li>
            <li>Cash out anytime after at least 1 safe pick to lock in your INR payout.</li>
            <li>In <strong>Auto Game</strong> mode, tap tiles to pre-select them (green border), then tap <strong>BET</strong> to resolve all selected tiles at once.</li>
          </ul>`
        );
      });

      document.getElementById('minesDrawerLimitsBtn')?.addEventListener('click', () => {
        this.playClick();
        this.closeAllPopovers();
        window.Club19.openModal(
          'Game Limits',
          `
          <div class="history-list">
            <div class="history-item"><span>Minimum Bet</span><strong>1.00 INR</strong></div>
            <div class="history-item"><span>Maximum Bet</span><strong>50,000.00 INR</strong></div>
            <div class="history-item"><span>Mines Range</span><strong>1 – 24 Mines</strong></div>
            <div class="history-item"><span>Max Profit per Round</span><strong>500,000.00 INR</strong></div>
          </div>`
        );
      });

      document.getElementById('minesDrawerLangBtn')?.addEventListener('click', () => {
        this.playClick();
        this.closeAllPopovers();
        window.Club19.toggleLanguage();
      });

      document.getElementById('minesDrawerFullscreenBtn')?.addEventListener('click', () => {
        this.playClick();
        this.closeAllPopovers();
        try {
          if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {
              window.Club19.showToast('Fullscreen mode toggled', 'success');
            });
          } else if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          } else {
            window.Club19.showToast('Fullscreen view active', 'success');
          }
        } catch (_e) {
          window.Club19.showToast('Fullscreen view active', 'success');
        }
      });

      // Game ID dropdown
      document.getElementById('minesGameIdBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.playClick();
        document.getElementById('minesMenuDrawer')?.classList.add('hidden');
        document.getElementById('minesPresetPopover')?.classList.add('hidden');
        this.renderGameIdDropdown();
        document.getElementById('minesGameIdDropdown')?.classList.toggle('hidden');
      });

      // RANDOM tile picker
      document.getElementById('minesRandomBtn')?.addEventListener('click', () => {
        if (this.autoRunning) return;
        this.playClick();
        if (this.activeRound) {
          const available = [];
          for (let i = 0; i < this.totalTiles; i += 1) {
            if (!this.revealedIndices.has(i)) available.push(i);
          }
          if (available.length) {
            const pick = available[Math.floor(Math.random() * available.length)];
            this.onTileClick(pick);
          }
          return;
        }

        if (this.autoGame) {
          const safeTotal = this.totalTiles - this.minesCount;
          const pickCount = Math.min(3, Math.max(1, safeTotal));
          this.selectedAutoIndices.clear();
          const pool = Array.from({ length: this.totalTiles }, (_, idx) => idx);
          while (this.selectedAutoIndices.size < pickCount && pool.length) {
            const r = Math.floor(Math.random() * pool.length);
            this.selectedAutoIndices.add(pool.splice(r, 1)[0]);
          }
          this.renderBoard(false);
          this.updateReadouts();
          return;
        }

        window.Club19.showToast('Tap BET to start or enable Auto Game', 'success');
      });

      // Auto Game toggle
      const autoToggle = document.getElementById('minesAutoGameToggle');
      autoToggle?.addEventListener('change', (e) => {
        if (this.activeRound || this.autoRunning) {
          e.target.checked = this.autoGame;
          return window.Club19.showToast('Finish or cash out current round first', 'error');
        }
        this.playClick();
        this.autoGame = Boolean(e.target.checked);
        this.selectedAutoIndices.clear();
        this.revealedIndices.clear();
        this.mineIndices.clear();
        this.renderBoard(false);
        this.updateReadouts();
      });

      // Mines count dropdown
      const countSelect = document.getElementById('minesCountSelect');
      countSelect?.addEventListener('change', (e) => {
        if (this.activeRound || this.autoRunning) {
          e.target.value = String(this.minesCount);
          return window.Club19.showToast('Finish or cash out current round first', 'error');
        }
        this.playClick();
        this.minesCount = Number(e.target.value || 3);
        const maxSafe = this.totalTiles - this.minesCount;
        if (this.selectedAutoIndices.size > maxSafe) {
          const trimmed = Array.from(this.selectedAutoIndices).slice(0, maxSafe);
          this.selectedAutoIndices = new Set(trimmed);
          this.renderBoard(false);
        }
        this.updateReadouts();
      });

      // Bet amount controls
      const betInput = document.getElementById('minesBetInput');
      document.getElementById('minesDecBtn')?.addEventListener('click', () => {
        if (this.activeRound || this.autoRunning) return;
        this.playClick();
        const cur = Number(betInput?.value || this.betAmount || 10);
        const val = cur > 10 ? Math.max(10, cur - 10) : Math.max(1, cur - 1);
        this.betAmount = val;
        if (betInput) betInput.value = val.toFixed(2);
        this.updateReadouts();
      });

      document.getElementById('minesIncBtn')?.addEventListener('click', () => {
        if (this.activeRound || this.autoRunning) return;
        this.playClick();
        const cur = Number(betInput?.value || this.betAmount || 10);
        const val = Math.min(50000, cur + 10);
        this.betAmount = val;
        if (betInput) betInput.value = val.toFixed(2);
        this.updateReadouts();
      });

      betInput?.addEventListener('input', () => {
        const parsed = Number(betInput.value);
        this.betAmount = Number.isFinite(parsed) && parsed > 0 ? Math.min(50000, parsed) : 1;
        this.updateReadouts();
      });

      betInput?.addEventListener('blur', () => {
        const parsed = Number(betInput.value);
        this.betAmount = Number.isFinite(parsed) && parsed >= 1 ? Math.min(50000, parsed) : 10;
        betInput.value = this.betAmount.toFixed(2);
        this.updateReadouts();
      });

      document.getElementById('minesPresetBtn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.activeRound || this.autoRunning) return;
        this.playClick();
        document.getElementById('minesMenuDrawer')?.classList.add('hidden');
        document.getElementById('minesGameIdDropdown')?.classList.add('hidden');
        document.getElementById('minesPresetPopover')?.classList.toggle('hidden');
      });

      document.querySelectorAll('#minesPresetPopover .mchip').forEach((chip) => {
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.activeRound || this.autoRunning) return;
          this.playClick();
          const val = Number(chip.dataset.val || 10);
          this.betAmount = val;
          if (betInput) betInput.value = val.toFixed(2);
          document.getElementById('minesPresetPopover')?.classList.add('hidden');
          this.updateReadouts();
        });
      });

      // Primary BET / Cash Out CTA
      document.getElementById('minesPrimaryBtn')?.addEventListener('click', () => {
        if (this.autoRunning) return;
        if (this.activeRound) this.cashOut();
        else this.startOrRunAuto();
      });

      // Error:33 insufficient balance OK button
      document.getElementById('minesInsufficientOkBtn')?.addEventListener('click', () => {
        this.playClick();
        document.getElementById('minesInsufficientModal')?.classList.add('hidden');
      });
      document.getElementById('minesInsufficientModal')?.addEventListener('click', (e) => {
        if (e.target.id === 'minesInsufficientModal') {
          document.getElementById('minesInsufficientModal')?.classList.add('hidden');
        }
      });

      // Outside click closes Mines drawers/popovers
      document.addEventListener('click', (e) => {
        if (
          !e.target.closest('#minesMenuDrawer') &&
          !e.target.closest('#minesMenuBtn') &&
          !e.target.closest('#minesGameIdDropdown') &&
          !e.target.closest('#minesGameIdBtn') &&
          !e.target.closest('#minesPresetPopover') &&
          !e.target.closest('#minesPresetBtn')
        ) {
          this.closeAllPopovers();
        }
      });
    },

    openHowToPlayModal() {
      window.Club19.openModal(
        'How to Play?',
        `
        <ol class="rules-list">
          <li>Set your <strong>Bet</strong> amount (default <strong>10.00 INR</strong>) and select <strong>Mines</strong> (1–24) on the 5×5 board.</li>
          <li>Tap <strong>BET</strong> and uncover tiles to collect 💎 gems — each safe tile boosts your <strong>Next</strong> payout multiplier.</li>
          <li>Tap <strong>Cash Out</strong> anytime to claim your winnings before hitting a 💣 mine.</li>
          <li>Toggle <strong>Auto Game</strong> to pre-pick tiles (green border) or tap <strong>RANDOM</strong> for automatic selection.</li>
        </ol>`
      );
    },

    showInsufficientModal() {
      this.playTone(300, 0.12, 'triangle', 0.055, 210);
      document.getElementById('minesInsufficientModal')?.classList.remove('hidden');
    },

    // ==================== MULTIPLIER & PAYOUT READOUTS ====================
    calcRawMultiplier(gemsFound, mines) {
      if (gemsFound <= 0) return 1.0;
      let prob = 1.0;
      for (let i = 0; i < gemsFound; i += 1) {
        prob *= (this.totalTiles - mines - i) / (this.totalTiles - i);
      }
      return 0.97 / Math.max(prob, 0.0001);
    },

    calcMultiplier(gemsFound, mines) {
      return Math.round(this.calcRawMultiplier(gemsFound, mines) * 100) / 100;
    },

    formatPayoutInr(val) {
      const n = Math.round(Number(val || 0) * 100) / 100;
      if (n <= 0) return '0 INR';
      return `${n.toFixed(2)} INR`;
    },

    updateReadouts() {
      const pill = document.getElementById('minesPayoutPill');
      const btn = document.getElementById('minesPrimaryBtn');
      const btnLabel = document.getElementById('minesPrimaryBtnLabel');
      const gidLabel = document.getElementById('minesGameIdLabel');

      const safeTotal = this.totalTiles - this.minesCount;
      const gems = this.revealedIndices.size;
      const rawMult = this.calcRawMultiplier(gems, this.minesCount);
      this.currentMultiplier = Math.round(rawMult * 100) / 100;

      if (gidLabel) {
        gidLabel.textContent = this.activeRound || this.recentGameIds.length > 0
          ? `Game ID: ${this.currentGameId}`
          : 'Game ID:';
      }

      if (pill) {
        if (this.autoGame) {
          const picked = this.selectedAutoIndices.size;
          const autoWin = picked > 0 ? this.betAmount * this.calcRawMultiplier(picked, this.minesCount) : 0;
          pill.textContent = `Payout: ${this.formatPayoutInr(autoWin)}`;
        } else if (this.activeRound) {
          if (gems > 0) {
            const curWin = this.betAmount * rawMult;
            pill.textContent = `Payout: ${this.formatPayoutInr(curWin)}`;
          } else {
            const nextWin = this.betAmount * this.calcRawMultiplier(1, this.minesCount);
            pill.textContent = `Next: ${this.formatPayoutInr(nextWin)}`;
          }
        } else {
          const nextWin = this.betAmount * this.calcRawMultiplier(1, this.minesCount);
          pill.textContent = `Next: ${this.formatPayoutInr(nextWin)}`;
        }
      }

      if (btn && btnLabel) {
        btn.classList.toggle('cashout-ready', this.activeRound && gems > 0);
        if (!this.activeRound) {
          btn.disabled = false;
          btnLabel.textContent = 'BET';
        } else if (gems === 0) {
          btn.disabled = true;
          btnLabel.textContent = 'PICK TILE';
        } else {
          btn.disabled = false;
          const payout = Math.round(this.betAmount * rawMult * 100) / 100;
          btnLabel.textContent = `Cash Out ${payout.toFixed(2)}`;
        }
      }
    },

    renderGameIdDropdown() {
      const dd = document.getElementById('minesGameIdDropdown');
      if (!dd) return;
      if (!this.recentGameIds.length) {
        dd.innerHTML = `<div class="mines-gid-item"><span>Current: ${window.Club19.escapeHtml(this.currentGameId)}</span><span>Ready</span></div>`;
        return;
      }
      dd.innerHTML = this.recentGameIds
        .slice(0, 5)
        .map(
          (item) => `
          <div class="mines-gid-item">
            <span>${window.Club19.escapeHtml(item.id)} (${item.mines}M)</span>
            <strong style="color:${item.won ? '#4ade80' : '#f87171'};">${window.Club19.escapeHtml(item.result)}</strong>
          </div>`
        )
        .join('');
    },

    recordGameResult(won, labelText) {
      this.recentGameIds.unshift({
        id: this.currentGameId,
        mines: this.minesCount,
        won,
        result: labelText
      });
      if (this.recentGameIds.length > 10) this.recentGameIds.pop();
      this.renderGameIdDropdown();
    },

    // ==================== 5x5 BOARD RENDER & INTERACTIONS ====================
    renderBoard(revealAll = false) {
      const grid = document.getElementById('minesGrid');
      if (!grid) return;
      grid.innerHTML = '';

      for (let i = 0; i < this.totalTiles; i += 1) {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'mine-tile';
        tile.setAttribute('aria-label', `Tile ${i + 1}`);

        const isRevealed = this.revealedIndices.has(i);
        const isBomb = this.mineIndices.has(i);
        const isAutoSelected = this.autoGame && this.selectedAutoIndices.has(i);

        if (isRevealed) {
          if (isBomb) {
            tile.classList.add('revealed-bomb');
            tile.textContent = '💥';
          } else {
            tile.classList.add('revealed-gem');
            tile.textContent = '💎';
          }
        } else if (revealAll) {
          tile.classList.add('dim-reveal');
          if (isBomb) {
            tile.classList.add('revealed-bomb');
            tile.textContent = '💣';
          } else {
            tile.classList.add('revealed-gem');
            tile.textContent = '💎';
          }
        } else if (isAutoSelected) {
          tile.classList.add('selected-auto');
        }

        tile.addEventListener('click', () => this.onBoardTileTap(i));
        grid.appendChild(tile);
      }
    },

    onBoardTileTap(idx) {
      if (this.autoRunning) return;

      if (this.activeRound) {
        this.onTileClick(idx);
        return;
      }

      if (this.autoGame) {
        this.playClick();
        if (this.selectedAutoIndices.has(idx)) {
          this.selectedAutoIndices.delete(idx);
        } else {
          const maxSafe = this.totalTiles - this.minesCount;
          if (this.selectedAutoIndices.size >= maxSafe) {
            window.Club19.showToast(`Max ${maxSafe} safe tiles for ${this.minesCount} mines`, 'error');
            return;
          }
          this.selectedAutoIndices.add(idx);
        }
        this.renderBoard(false);
        this.updateReadouts();
        return;
      }

      this.playClick();
      window.Club19.showToast('Tap BET to start a round', 'success');
    },

    generateMinePositions() {
      const mines = new Set();
      while (mines.size < this.minesCount) {
        mines.add(Math.floor(Math.random() * this.totalTiles));
      }
      return mines;
    },

    async startOrRunAuto() {
      const user = window.Club19.state.user;
      if (!user) return;
      this.ensureAudioCtx();

      const amount = Number(document.getElementById('minesBetInput')?.value || this.betAmount);
      if (!Number.isFinite(amount) || amount < 1) {
        return window.Club19.showToast('Enter a valid bet amount', 'error');
      }
      if (amount > Number(user.balance || 0)) {
        return this.showInsufficientModal();
      }

      if (this.autoGame) {
        if (this.selectedAutoIndices.size === 0) {
          return window.Club19.showToast('Select at least 1 tile for Auto Game', 'error');
        }
        await this.executeAutoRound(amount);
        return;
      }

      await this.startManualGame(amount);
    },

    async startManualGame(amount) {
      const user = window.Club19.state.user;
      try {
        this.currentGameId = this.generateGameId();
        const data = await window.Club19.api('/api/game/bet', {
          method: 'POST',
          body: JSON.stringify({
            userId: user.id,
            game: 'mines',
            mode: '25x',
            minesCount: this.minesCount,
            amount
          })
        });
        window.Club19.setUser(data.user);
        this.betId = data.bet.id;
        this.betAmount = amount;
        this.activeRound = true;
        this.revealedIndices.clear();
        this.mineIndices = this.generateMinePositions();

        this.playBetSound();
        this.renderBoard(false);
        this.updateReadouts();
      } catch (err) {
        if (/insufficient/i.test(err.message)) {
          this.showInsufficientModal();
        } else {
          window.Club19.showToast(err.message, 'error');
        }
      }
    },

    async executeAutoRound(amount) {
      const user = window.Club19.state.user;
      this.autoRunning = true;
      this.currentGameId = this.generateGameId();

      try {
        const betResp = await window.Club19.api('/api/game/bet', {
          method: 'POST',
          body: JSON.stringify({
            userId: user.id,
            game: 'mines',
            mode: '25x-auto',
            minesCount: this.minesCount,
            amount
          })
        });
        window.Club19.setUser(betResp.user);
        const betId = betResp.bet.id;
        this.betAmount = amount;

        this.mineIndices = this.generateMinePositions();
        this.revealedIndices = new Set(this.selectedAutoIndices);

        let hitMine = false;
        this.selectedAutoIndices.forEach((idx) => {
          if (this.mineIndices.has(idx)) hitMine = true;
        });

        this.renderBoard(true);

        if (hitMine) {
          this.playBombSound();
          this.recordGameResult(false, 'Lost');
          window.Club19.showToast('Boom! Auto Game hit a mine.', 'error');
          await window.Club19.api('/api/game/loss', {
            method: 'POST',
            body: JSON.stringify({ userId: user.id, betId, multiplier: 0 })
          }).catch(() => {});
        } else {
          const rawMult = this.calcRawMultiplier(this.selectedAutoIndices.size, this.minesCount);
          const mult = Math.round(rawMult * 100) / 100;
          const winAmount = Math.round(amount * rawMult * 100) / 100;

          const winResp = await window.Club19.api('/api/game/win', {
            method: 'POST',
            body: JSON.stringify({
              userId: user.id,
              betId,
              game: 'mines',
              mode: '25x-auto',
              betAmount: amount,
              multiplier: mult,
              winAmount
            })
          });
          window.Club19.setUser(winResp.user);
          this.playCashoutSound();
          this.recordGameResult(true, `+${winAmount.toFixed(2)} INR`);
          window.Club19.showToast(`Mines Win! +${window.Club19.formatINR(winAmount)}`, 'success');
        }

        clearTimeout(this.autoRevealTimer);
        this.autoRevealTimer = setTimeout(() => {
          this.revealedIndices.clear();
          this.mineIndices.clear();
          this.autoRunning = false;
          this.renderBoard(false);
          this.updateReadouts();
        }, 1100);
      } catch (err) {
        this.autoRunning = false;
        if (/insufficient/i.test(err.message)) {
          this.showInsufficientModal();
        } else {
          window.Club19.showToast(err.message, 'error');
        }
      }
    },

    async onTileClick(idx) {
      if (!this.activeRound || this.revealedIndices.has(idx)) return;
      this.revealedIndices.add(idx);

      if (this.mineIndices.has(idx)) {
        this.activeRound = false;
        this.playBombSound();
        this.renderBoard(true);
        this.updateReadouts();
        this.recordGameResult(false, 'Lost');
        window.Club19.showToast('Boom! You hit a mine.', 'error');

        if (this.betId && window.Club19.state.user) {
          window.Club19.api('/api/game/loss', {
            method: 'POST',
            body: JSON.stringify({
              userId: window.Club19.state.user.id,
              betId: this.betId,
              multiplier: 0
            })
          }).catch(() => {});
        }
        this.betId = null;
        return;
      }

      this.playGemSound(this.revealedIndices.size);
      this.renderBoard(false);
      this.updateReadouts();

      const safeTotal = this.totalTiles - this.minesCount;
      if (this.revealedIndices.size >= safeTotal) {
        await this.cashOut();
      }
    },

    async cashOut() {
      const user = window.Club19.state.user;
      if (!user || !this.activeRound || this.revealedIndices.size === 0) return;

      const rawMult = this.calcRawMultiplier(this.revealedIndices.size, this.minesCount);
      const mult = Math.round(rawMult * 100) / 100;
      const winAmount = Math.round(this.betAmount * rawMult * 100) / 100;

      this.activeRound = false;
      this.renderBoard(true);
      this.updateReadouts();

      try {
        const data = await window.Club19.api('/api/game/win', {
          method: 'POST',
          body: JSON.stringify({
            userId: user.id,
            betId: this.betId,
            game: 'mines',
            mode: '25x',
            betAmount: this.betAmount,
            multiplier: mult,
            winAmount
          })
        });
        window.Club19.setUser(data.user);
        this.betId = null;
        this.playCashoutSound();
        this.recordGameResult(true, `+${winAmount.toFixed(2)} INR`);
        window.Club19.showToast(`Mines Win! +${window.Club19.formatINR(winAmount)}`, 'success');
      } catch (err) {
        window.Club19.showToast(err.message, 'error');
      }
    }
  };

  window.MinesGame = MinesGame;
})();
