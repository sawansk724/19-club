(() => {
  const AuthModule = {
    loginTab: 'phone',
    pendingAction: null, // { type: 'register'|'login', payload: {} }
    captcha: {
      targetX: 200,
      targetY: 60,
      pieceSize: 44,
      currentX: 12,
      maxSlide: 260,
      dragging: false,
      startClientX: 0,
      verified: false
    },

    init() {
      this.bindAuthScreens();
      this.bindCaptcha();
      this.loadRememberedCredentials();
    },

    loadRememberedCredentials() {
      const remembered = localStorage.getItem('club19_remember');
      if (remembered) {
        try {
          const parsed = JSON.parse(remembered);
          if (parsed.phone) document.getElementById('loginPhone').value = parsed.phone;
          if (parsed.email) document.getElementById('loginEmail').value = parsed.email;
          if (parsed.password) document.getElementById('loginPassword').value = parsed.password;
        } catch (_e) {}
      }
    },

    bindAuthScreens() {
      document.getElementById('goToLoginBtn')?.addEventListener('click', () => window.Club19.navigate('login'));
      document.getElementById('regBackBtn')?.addEventListener('click', () => window.Club19.navigate('login'));
      document.getElementById('goToRegisterBtn')?.addEventListener('click', () => window.Club19.navigate('register'));
      document.getElementById('loginBackBtn')?.addEventListener('click', () => window.Club19.navigate('register'));

      document.getElementById('regLangBtn')?.addEventListener('click', () => window.Club19.toggleLanguage());
      document.getElementById('loginLangBtn')?.addEventListener('click', () => window.Club19.toggleLanguage());

      // Eye password toggles
      document.querySelectorAll('.eye-toggle-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = document.getElementById(btn.dataset.target);
          if (!target) return;
          target.type = target.type === 'password' ? 'text' : 'password';
          btn.textContent = target.type === 'password' ? '👁' : '🙈';
        });
      });

      // Login Phone / Email tabs
      document.querySelectorAll('.login-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          this.loginTab = tab.dataset.tab;
          document.querySelectorAll('.login-tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          document.getElementById('loginPhoneGroup')?.classList.toggle('hidden', this.loginTab !== 'phone');
          document.getElementById('loginEmailGroup')?.classList.toggle('hidden', this.loginTab !== 'email');
        });
      });

      document.getElementById('openPrivacyLink')?.addEventListener('click', (e) => {
        e.preventDefault();
        window.Club19.openModal(
          'Privacy Agreement',
          '<p>By registering on <strong>19° CLUB</strong>, you confirm you are 18+ and agree to fair play rules across Aviator and Mines. Account credentials are securely salted and hashed.</p>'
        );
      });

      document.getElementById('forgotPasswordBtn')?.addEventListener('click', () => {
        window.Club19.openModal(
          'Forgot Password',
          '<p>If you forgot your password, please contact <strong>19° CLUB Customer Service</strong> with your registered phone number and UID for quick identity verification.</p>'
        );
      });

      // Register Submit -> Trigger Puzzle Captcha
      document.getElementById('registerForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const phone = document.getElementById('regPhone').value.trim();
        const password = document.getElementById('regPassword').value;
        const confirm = document.getElementById('regConfirmPassword').value;
        const inviteCode = document.getElementById('regInviteCode').value.trim();
        const agree = document.getElementById('regAgree').checked;

        if (!/^\d{7,15}$/.test(phone)) {
          return window.Club19.showToast('Please enter a valid 7-15 digit phone number', 'error');
        }
        if (password.length < 6) {
          return window.Club19.showToast('Password must be at least 6 characters', 'error');
        }
        if (password !== confirm) {
          return window.Club19.showToast('Passwords do not match', 'error');
        }
        if (!agree) {
          return window.Club19.showToast('Please agree to the Privacy Agreement', 'error');
        }

        this.pendingAction = {
          type: 'register',
          payload: { phone, password, inviteCode }
        };
        this.openCaptcha();
      });

      // Login Submit -> Trigger Puzzle Captcha
      document.getElementById('loginForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const phone = document.getElementById('loginPhone').value.trim();
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (this.loginTab === 'phone' && !/^\d{7,15}$/.test(phone)) {
          return window.Club19.showToast('Please enter a valid phone number', 'error');
        }
        if (this.loginTab === 'email' && !email.includes('@')) {
          return window.Club19.showToast('Please enter a valid email address', 'error');
        }
        if (!password) {
          return window.Club19.showToast('Please enter your password', 'error');
        }

        this.pendingAction = {
          type: 'login',
          payload: this.loginTab === 'phone' ? { phone, password } : { email, password }
        };
        this.openCaptcha();
      });
    },

    openCaptcha() {
      const modal = document.getElementById('captchaModal');
      if (!modal) return;
      this.resetCaptcha();
      modal.classList.remove('hidden');
    },

    closeCaptcha() {
      document.getElementById('captchaModal')?.classList.add('hidden');
      this.captcha.dragging = false;
    },

    resetCaptcha() {
      const c = this.captcha;
      c.targetX = Math.floor(155 + Math.random() * 95);
      c.targetY = Math.floor(38 + Math.random() * 62);
      c.currentX = 12;
      c.verified = false;
      c.dragging = false;

      const fill = document.getElementById('captchaFill');
      const thumb = document.getElementById('captchaThumb');
      const hint = document.getElementById('captchaHint');
      if (fill) {
        fill.style.width = '0px';
        fill.style.background = '#22c55e';
      }
      if (thumb) {
        thumb.style.left = '0px';
        thumb.textContent = '»';
      }
      if (hint) {
        hint.textContent = 'Hold and slide';
        hint.style.color = '#64748b';
      }

      this.drawCaptchaCanvas();
    },

    drawPuzzlePath(ctx, x, y, size) {
      const r = 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + size / 2 - r, y);
      ctx.arc(x + size / 2, y, r, Math.PI, 0, false);
      ctx.lineTo(x + size, y);
      ctx.lineTo(x + size, y + size / 2 - r);
      ctx.arc(x + size, y + size / 2, r, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(x + size, y + size);
      ctx.lineTo(x, y + size);
      ctx.closePath();
    },

    drawCaptchaCanvas() {
      const canvas = document.getElementById('captchaCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const { targetX, targetY, pieceSize, currentX } = this.captcha;

      // Raindrop violet-floral atmospheric backdrop matching video
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#1e1b2e');
      grad.addColorStop(0.5, '#3b1d4a');
      grad.addColorStop(1, '#1a2e22');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Decorative petals & bokeh circles
      const petals = [
        { x: 65, y: 120, r: 34, color: 'rgba(139, 92, 246, 0.55)' },
        { x: 135, y: 110, r: 42, color: 'rgba(168, 85, 247, 0.5)' },
        { x: 215, y: 125, r: 36, color: 'rgba(124, 58, 237, 0.5)' },
        { x: 280, y: 95, r: 28, color: 'rgba(236, 72, 153, 0.38)' },
        { x: 45, y: 50, r: 22, color: 'rgba(255, 255, 255, 0.14)' },
        { x: 185, y: 40, r: 16, color: 'rgba(255, 255, 255, 0.15)' }
      ];
      petals.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Raindrops
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 24; i += 1) {
        const rx = ((i * 53) % (w - 20)) + 10;
        const ry = ((i * 37) % (h - 20)) + 10;
        ctx.beginPath();
        ctx.arc(rx, ry, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dashed target slot on the right
      ctx.save();
      this.drawPuzzlePath(ctx, targetX, targetY, pieceSize);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.stroke();
      ctx.restore();

      // Draggable puzzle piece on the left
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 10;
      this.drawPuzzlePath(ctx, currentX, targetY, pieceSize);
      const pieceGrad = ctx.createLinearGradient(currentX, targetY, currentX + pieceSize, targetY + pieceSize);
      pieceGrad.addColorStop(0, '#c084fc');
      pieceGrad.addColorStop(1, '#f43f5e');
      ctx.fillStyle = pieceGrad;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    },

    bindCaptcha() {
      const track = document.getElementById('captchaTrack');
      const thumb = document.getElementById('captchaThumb');
      const fill = document.getElementById('captchaFill');
      const hint = document.getElementById('captchaHint');

      document.getElementById('captchaRefreshBtn')?.addEventListener('click', () => this.resetCaptcha());
      document.getElementById('captchaCloseBtn')?.addEventListener('click', () => this.closeCaptcha());

      const getClientX = (e) => {
        if (e.touches && e.touches[0]) return e.touches[0].clientX;
        if (e.changedTouches && e.changedTouches[0]) return e.changedTouches[0].clientX;
        return e.clientX;
      };

      const startDrag = (e) => {
        if (this.captcha.verified) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        this.captcha.dragging = true;
        this.captcha.startClientX = getClientX(e) - (parseFloat(thumb.style.left) || 0);
        if (e.pointerId !== undefined && thumb.setPointerCapture) {
          try {
            thumb.setPointerCapture(e.pointerId);
          } catch (_err) {}
        }
        e.preventDefault();
      };

      const onMove = (e) => {
        if (!this.captcha.dragging || this.captcha.verified) return;
        const trackRect = track.getBoundingClientRect();
        const maxTrackX = trackRect.width - thumb.offsetWidth;
        const rawX = getClientX(e) - this.captcha.startClientX;
        const clamped = Math.max(0, Math.min(rawX, maxTrackX));

        thumb.style.left = `${clamped}px`;
        fill.style.width = `${clamped + 10}px`;

        const canvasMax = 320 - this.captcha.pieceSize - 14;
        this.captcha.currentX = 12 + (clamped / Math.max(1, maxTrackX)) * (canvasMax - 12);
        this.drawCaptchaCanvas();
      };

      const endDrag = async () => {
        if (!this.captcha.dragging || this.captcha.verified) return;
        this.captcha.dragging = false;

        const diff = Math.abs(this.captcha.currentX - this.captcha.targetX);
        if (diff <= 14) {
          this.captcha.verified = true;
          this.captcha.currentX = this.captcha.targetX;
          this.drawCaptchaCanvas();
          thumb.textContent = '✓';
          hint.textContent = 'Verification passed!';
          hint.style.color = '#ffffff';
          await this.executePendingAuth();
        } else {
          hint.textContent = 'Try again — align with slot';
          setTimeout(() => this.resetCaptcha(), 420);
        }
      };

      if (window.PointerEvent && thumb) {
        thumb.addEventListener('pointerdown', startDrag);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', endDrag);
        window.addEventListener('pointercancel', endDrag);
      } else if (thumb) {
        thumb.addEventListener('mousedown', startDrag);
        thumb.addEventListener('touchstart', startDrag, { passive: false });
        window.addEventListener('mousemove', onMove);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('mouseup', endDrag);
        window.addEventListener('touchend', endDrag);
        window.addEventListener('touchcancel', endDrag);
      }
    },

    async executePendingAuth() {
      if (!this.pendingAction) return;
      const { type, payload } = this.pendingAction;
      try {
        const endpoint = type === 'register' ? '/api/register' : '/api/login';
        const data = await window.Club19.api(endpoint, {
          method: 'POST',
          body: JSON.stringify(payload)
        });

        if (type === 'login' && document.getElementById('loginRemember')?.checked) {
          localStorage.setItem('club19_remember', JSON.stringify(payload));
        }

        this.closeCaptcha();
        window.Club19.setUser(data.user);
        window.Club19.showToast(data.message || 'Login Successful', 'success');
        window.Club19.navigate('home');
        window.Club19.showPostLoginPopups();
      } catch (err) {
        this.closeCaptcha();
        window.Club19.showToast(err.message, 'error');
      }
    }
  };

  window.AuthModule = AuthModule;
})();
