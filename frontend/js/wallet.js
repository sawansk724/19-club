(() => {
  const SAMPLE_DEPOSITS = [
    { id: 'RC2026121712151532944', type: 'deposit', channel: 'UPI-QR', amount: 100.0, status: 'Failed', createdAt: '2026-12-17 12:15:15' },
    { id: 'RC2026113001011079088', type: 'deposit', channel: 'UPI-QR', amount: 500.0, status: 'Complete', createdAt: '2026-11-30 01:01:10' },
    { id: 'RC2026110401221011482', type: 'deposit', channel: 'UPI-QR', amount: 1000.0, status: 'Complete', createdAt: '2026-11-04 01:22:10' }
  ];

  const SAMPLE_WITHDRAWS = [
    { id: 'WD2026113001022097048777c', type: 'withdraw', channel: 'BANK CARD', amount: 500.0, status: 'Completed', utr: '', remarks: '', createdAt: '2026-11-30 01:02:20' },
    { id: 'WD20261104012338731048921d', type: 'withdraw', channel: 'BANK CARD', amount: 400.0, status: 'Completed', utr: '318367350457', remarks: '', createdAt: '2026-11-04 01:23:38' },
    { id: 'WD20261026165640451048898c', type: 'withdraw', channel: 'BANK CARD', amount: 300.0, status: 'Completed', utr: '240988365889', remarks: '', createdAt: '2026-10-26 16:56:40' },
    { id: 'WD20261001005814910304877c', type: 'withdraw', channel: 'BANK CARD', amount: 400.0, status: 'Completed', utr: '402542441632', remarks: '', createdAt: '2026-10-01 00:58:14' },
    { id: 'WD20260927210727251048478g', type: 'withdraw', channel: 'BANK CARD', amount: 250.0, status: 'Completed', utr: '758567226789', remarks: '', createdAt: '2026-09-27 21:07:27' }
  ];

  const INDIAN_BANKS = [
    'State Bank of India',
    'HDFC Bank',
    'ICICI Bank',
    'Axis Bank',
    'Punjab National Bank',
    'Bank of Baroda',
    'Canara Bank',
    'Union Bank of India',
    'Kotak Mahindra Bank',
    'IndusInd Bank',
    'IDFC FIRST Bank',
    'Federal Bank',
    'Yes Bank',
    'Indian Bank',
    'Central Bank of India',
    'Telangana Grameena Bank',
    'Andhra Pragathi Grameena Bank',
    'Rajasthan Marudhara Gramin Bank',
    'Abhyudaya Bank',
    'Ujjivan Small Finance Bank',
    'Capital Small Finance Bank',
    'NSDL Payments Bank',
    'ESAF Small Finance Bank',
    'Maharashtra State Cooperative Bank',
    'Cosmos Cooperative Bank Ltd',
    'New India CoOperative Bank'
  ];

  const UPI_PAYEE_ID = 'oxycore@ibl';
  const UPI_PAYEE_NAME = '19 Club';
  const LS_BANKS = 'club19_saved_banks';
  const LS_UPIS = 'club19_saved_upis';

  const WalletModule = {
    selectedChannel: 'UPI-QR',
    selectedWdMethod: 'BANK CARD',
    selectedBankChoice: 'State Bank of India',
    depHistFilter: 'all',
    wdHistFilter: 'all',
    activeDepositOrderId: '',
    activeDepositAmount: 100,
    checkoutTimerId: null,
    checkoutRemainingSec: 900,

    init() {
      this.bindDeposit();
      this.bindCheckoutModal();
      this.bindWithdraw();
      this.bindBankAndUpiViews();
      this.bindHistoryViews();
      this.syncDepositUpiBox();
    },

    getSavedBanks() {
      try {
        const list = JSON.parse(localStorage.getItem(LS_BANKS) || '[]');
        if (Array.isArray(list) && list.length) return list;
      } catch {}
      return [
        {
          id: 'default-sbi',
          bankName: 'State Bank of India',
          holderName: 'SAWAN',
          accountNumber: '427350000022',
          phone: '9199990000',
          ifsc: 'SBIN0050095'
        }
      ];
    },

    saveBanks(list) {
      localStorage.setItem(LS_BANKS, JSON.stringify(list));
    },

    getSavedUpis() {
      try {
        const list = JSON.parse(localStorage.getItem(LS_UPIS) || '[]');
        if (Array.isArray(list)) return list;
      } catch {}
      return [];
    },

    saveUpis(list) {
      localStorage.setItem(LS_UPIS, JSON.stringify(list));
    },

    maskAccount(num) {
      const s = String(num || '').replace(/\s+/g, '');
      if (s.length <= 6) return s || '427350****022';
      return `${s.slice(0, 6)}****${s.slice(-3)}`;
    },

    showSubView(id) {
      document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
      document.getElementById(id)?.classList.remove('hidden');
      document.getElementById('bottomNav')?.classList.add('hidden');
    },

    formatTs(raw) {
      if (!raw) return '--';
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)) return raw;
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return String(raw);
      return d.toISOString().replace('T', ' ').slice(0, 19);
    },

    buildUpiIntent(amount, note = '19ClubDeposit') {
      const amt = Number(amount || 0);
      const safeAmt = Number.isFinite(amt) && amt >= 100 ? amt.toFixed(2) : '100.00';
      const params = new URLSearchParams({
        pa: UPI_PAYEE_ID,
        pn: UPI_PAYEE_NAME,
        am: safeAmt,
        cu: 'INR',
        tn: String(note || '19ClubDeposit').slice(0, 40)
      });
      return `upi://pay?${params.toString()}`;
    },

    syncDepositUpiBox() {
      const amtInput = document.getElementById('depAmountInput');
      const rawAmt = Number(amtInput?.value || 0);
      const validAmt = Number.isFinite(rawAmt) && rawAmt >= 100 ? rawAmt : 100;

      const upiEl = document.getElementById('depositUpiDisplay');
      if (upiEl) upiEl.textContent = 'Hidden until checkout';

      const sticky = document.getElementById('depStickyMethod');
      if (sticky) sticky.textContent = `${this.selectedChannel} (₹${validAmt})`;
    },

    openCheckoutModal(amount, orderId = '') {
      this.activeDepositAmount = Number(amount || 100);
      this.activeDepositOrderId = orderId || `RC${Date.now()}`;

      const intentUrl = this.buildUpiIntent(this.activeDepositAmount, this.activeDepositOrderId);
      const titleEl = document.getElementById('checkoutAmountTitle');
      if (titleEl) titleEl.textContent = `₹${this.activeDepositAmount.toFixed(2)}`;

      const upiEl = document.getElementById('checkoutUpiId');
      if (upiEl) upiEl.textContent = UPI_PAYEE_ID;

      const qrEl = document.getElementById('checkoutQrImg');
      if (qrEl) {
        qrEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(intentUrl)}`;
      }

      const paytmBtn = document.getElementById('checkoutPaytmBtn');
      const phonePeBtn = document.getElementById('checkoutPhonePeBtn');
      if (paytmBtn) paytmBtn.setAttribute('href', intentUrl);
      if (phonePeBtn) phonePeBtn.setAttribute('href', intentUrl);

      const utrInput = document.getElementById('checkoutUtrInput');
      if (utrInput) utrInput.value = '';
      this.updateCheckoutSubmitState();

      this.startCheckoutTimer(900);
      document.getElementById('upiCheckoutModal')?.classList.remove('hidden');
    },

    closeCheckoutModal() {
      if (this.checkoutTimerId) {
        clearInterval(this.checkoutTimerId);
        this.checkoutTimerId = null;
      }
      document.getElementById('upiCheckoutModal')?.classList.add('hidden');
    },

    startCheckoutTimer(seconds = 900) {
      this.checkoutRemainingSec = seconds;
      const timerEl = document.getElementById('checkoutTimerText');
      const renderTime = () => {
        const mins = String(Math.floor(this.checkoutRemainingSec / 60)).padStart(2, '0');
        const secs = String(this.checkoutRemainingSec % 60).padStart(2, '0');
        if (timerEl) timerEl.textContent = `${mins}:${secs}`;
      };
      renderTime();

      if (this.checkoutTimerId) clearInterval(this.checkoutTimerId);
      this.checkoutTimerId = setInterval(() => {
        this.checkoutRemainingSec -= 1;
        renderTime();
        if (this.checkoutRemainingSec <= 0) {
          this.closeCheckoutModal();
          window.Club19.showToast('Deposit timer expired. Please create a new order.', 'error');
        }
      }, 1000);
    },

    updateCheckoutSubmitState() {
      const utr = (document.getElementById('checkoutUtrInput')?.value || '').replace(/\D/g, '');
      const btn = document.getElementById('checkoutSubmitUtrBtn');
      if (!btn) return;
      const valid = utr.length === 12;
      btn.disabled = !valid;
      btn.textContent = valid ? 'Submit UTR' : 'Submit (UTR not entered)';
    },

    bindCheckoutModal() {
      const utrInput = document.getElementById('checkoutUtrInput');
      utrInput?.addEventListener('input', () => {
        utrInput.value = utrInput.value.replace(/\D/g, '').slice(0, 12);
        this.updateCheckoutSubmitState();
      });

      document.getElementById('checkoutCopyUpiBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(UPI_PAYEE_ID).catch(() => {});
        window.Club19.showToast('UPI copied', 'success');
      });

      document.getElementById('checkoutPasteUtrBtn')?.addEventListener('click', async () => {
        try {
          const text = (await navigator.clipboard.readText()) || '';
          const digits = text.replace(/\D/g, '').slice(0, 12);
          if (utrInput) utrInput.value = digits;
          this.updateCheckoutSubmitState();
          window.Club19.showToast(
            digits.length === 12 ? 'UTR pasted' : 'Clipboard me 12-digit UTR nahi mila',
            digits.length === 12 ? 'success' : 'error'
          );
        } catch {
          window.Club19.showToast('Clipboard permission denied', 'error');
        }
      });

      document.getElementById('checkoutCancelBtn')?.addEventListener('click', () => this.closeCheckoutModal());

      document.getElementById('checkoutSubmitUtrBtn')?.addEventListener('click', async () => {
        const user = window.Club19.state.user;
        const utr = (utrInput?.value || '').replace(/\D/g, '');
        if (!user || utr.length !== 12) return;

        const btn = document.getElementById('checkoutSubmitUtrBtn');
        btn.disabled = true;
        btn.textContent = 'Verifying...';

        try {
          const data = await window.Club19.api('/api/deposit', {
            method: 'POST',
            body: JSON.stringify({
              userId: user.id,
              orderId: this.activeDepositOrderId,
              amount: this.activeDepositAmount,
              channel: this.selectedChannel || 'UPI-QR',
              upiId: UPI_PAYEE_ID,
              utr
            })
          });
          if (data.user) window.Club19.setUser(data.user);
          this.renderDepositHistoryLists();
          this.closeCheckoutModal();
          window.Club19.showToast(data.message || 'UTR submitted. Waiting for credit confirmation.', 'success');
        } catch (err) {
          window.Club19.showToast(err.message, 'error');
          this.updateCheckoutSubmitState();
        }
      });
    },

    syncWalletView() {
      const amt = Number(document.getElementById('wdAmountInput')?.value || 200);
      const recv = document.getElementById('wdReceivedAmount');
      if (recv) recv.textContent = window.Club19.formatINR(amt);
      this.updateLinkedAccountDisplay();
      this.updateDepositButtonState();
      this.syncDepositUpiBox();
      this.renderDepositHistoryLists();
      this.renderWithdrawHistoryLists();
    },

    updateDepositButtonState() {
      const val = Number(document.getElementById('depAmountInput')?.value || 0);
      const btn = document.getElementById('depSubmitBtn');
      if (btn) btn.classList.toggle('is-muted', !Number.isFinite(val) || val < 100);
      this.syncDepositUpiBox();
    },

    updateLinkedAccountDisplay() {
      const title = document.getElementById('wdAccountTitle');
      const mask = document.getElementById('wdAccountMask');
      const icon = document.getElementById('wdAccountIcon');
      const howTo = document.getElementById('wdHowToLabel');
      if (!title || !mask) return;

      if (this.selectedWdMethod === 'UPI') {
        const upis = this.getSavedUpis();
        if (icon) icon.textContent = '📱';
        if (howTo) howTo.textContent = 'ⓘ How to bind';
        if (upis.length) {
          title.textContent = upis[0].name || 'Verified UPI ID';
          mask.textContent = upis[0].upiId;
        } else {
          title.textContent = 'Add UPI';
          mask.textContent = 'Tap to bind your UPI ID';
        }
      } else {
        this.selectedWdMethod = 'BANK CARD';
        const banks = this.getSavedBanks();
        if (icon) icon.textContent = '🏛️';
        if (howTo) howTo.textContent = 'ⓘ How to withdraw';
        const b = banks[0];
        title.textContent = b.bankName;
        mask.textContent = this.maskAccount(b.accountNumber);
      }
    },

    renderBankAccountsList() {
      const listEl = document.getElementById('savedBankAccountsList');
      if (!listEl) return;
      const banks = this.getSavedBanks();
      listEl.innerHTML = banks
        .map(
          (b, idx) => `
          <div class="record-card" style="cursor:pointer;" data-bank-idx="${idx}">
            <div class="record-head" style="background:#f95959;color:#fff;border-radius:8px;padding:8px 10px;">
              <span style="font-weight:800;">${window.Club19.escapeHtml(b.bankName)}</span>
              <span style="font-size:11px;font-weight:700;">${idx === 0 ? '✓ Selected' : 'Select'}</span>
            </div>
            <div class="record-grid-row"><span>Bank account number</span><strong>${window.Club19.escapeHtml(this.maskAccount(b.accountNumber))}</strong></div>
            <div class="record-grid-row"><span>Phone number</span><strong>${window.Club19.escapeHtml(b.phone || '-')}</strong></div>
            <div class="record-grid-row"><span>IFSC code</span><strong>${window.Club19.escapeHtml(b.ifsc || '-')}</strong></div>
          </div>`
        )
        .join('');

      listEl.querySelectorAll('[data-bank-idx]').forEach((card) => {
        card.addEventListener('click', () => {
          const i = Number(card.dataset.bankIdx || 0);
          const arr = this.getSavedBanks();
          if (i > 0 && arr[i]) {
            const [picked] = arr.splice(i, 1);
            arr.unshift(picked);
            this.saveBanks(arr);
          }
          this.updateLinkedAccountDisplay();
          window.Club19.navigate('withdraw');
        });
      });
    },

    renderUpiMethodsList() {
      const listEl = document.getElementById('savedUpiMethodsList');
      if (!listEl) return;
      const upis = this.getSavedUpis();
      if (!upis.length) {
        listEl.innerHTML = '<div class="empty-no-data">No payment method</div>';
        return;
      }
      listEl.innerHTML = upis
        .map(
          (u, idx) => `
          <div class="record-card" style="cursor:pointer;" data-upi-idx="${idx}">
            <div class="record-head">
              <span class="record-badge">UPI</span>
              <span class="record-status status-ok">${idx === 0 ? '✓ Selected' : 'Select'}</span>
            </div>
            <div class="record-grid-row"><span>UPI Name</span><strong>${window.Club19.escapeHtml(u.name)}</strong></div>
            <div class="record-grid-row"><span>UPI ID</span><strong>${window.Club19.escapeHtml(u.upiId)}</strong></div>
            <div class="record-grid-row"><span>Phone</span><strong>${window.Club19.escapeHtml(u.phone || '-')}</strong></div>
          </div>`
        )
        .join('');

      listEl.querySelectorAll('[data-upi-idx]').forEach((card) => {
        card.addEventListener('click', () => {
          const i = Number(card.dataset.upiIdx || 0);
          const arr = this.getSavedUpis();
          if (i > 0 && arr[i]) {
            const [picked] = arr.splice(i, 1);
            arr.unshift(picked);
            this.saveUpis(arr);
          }
          this.updateLinkedAccountDisplay();
          window.Club19.navigate('withdraw');
        });
      });
    },

    renderBankPicker(query = '') {
      const list = document.getElementById('bankPickerList');
      if (!list) return;
      const q = String(query || '').trim().toLowerCase();
      const filtered = INDIAN_BANKS.filter((b) => b.toLowerCase().includes(q));
      list.innerHTML = filtered
        .map(
          (name) =>
            `<button type="button" data-bank-name="${window.Club19.escapeHtml(name)}" style="text-align:left;padding:11px 10px;border:none;border-bottom:1px solid #f1f5f9;background:#fff;font-size:13px;font-weight:600;cursor:pointer;color:#111827;">${window.Club19.escapeHtml(name)}</button>`
        )
        .join('');

      list.querySelectorAll('[data-bank-name]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedBankChoice = btn.dataset.bankName;
          const label = document.getElementById('selectedBankName');
          if (label) label.textContent = this.selectedBankChoice;
          document.getElementById('bankPickerModal')?.classList.add('hidden');
        });
      });
    },

    bindBankAndUpiViews() {
      document.getElementById('bankAccBackBtn')?.addEventListener('click', () => window.Club19.navigate('withdraw'));
      document.getElementById('openAddBankBtn')?.addEventListener('click', () => {
        this.selectedBankChoice = 'Please select a bank';
        const label = document.getElementById('selectedBankName');
        if (label) label.textContent = this.selectedBankChoice;
        this.showSubView('view-add-bank');
      });
      document.getElementById('addBankBackBtn')?.addEventListener('click', () => {
        this.renderBankAccountsList();
        this.showSubView('view-bank-accounts');
      });

      document.getElementById('openBankPickerBtn')?.addEventListener('click', () => {
        this.renderBankPicker('');
        const s = document.getElementById('bankSearchInput');
        if (s) s.value = '';
        document.getElementById('bankPickerModal')?.classList.remove('hidden');
      });
      document.getElementById('bankPickerCloseBtn')?.addEventListener('click', () => {
        document.getElementById('bankPickerModal')?.classList.add('hidden');
      });
      document.getElementById('bankSearchInput')?.addEventListener('input', (e) => {
        this.renderBankPicker(e.target.value);
      });

      document.getElementById('saveBankAccountBtn')?.addEventListener('click', () => {
        const bankName = this.selectedBankChoice;
        const holderName = (document.getElementById('bankHolderInput')?.value || '').trim();
        const accountNumber = (document.getElementById('bankNumberInput')?.value || '').replace(/\D/g, '');
        const phone = (document.getElementById('bankPhoneInput')?.value || '').replace(/\D/g, '');
        const ifsc = (document.getElementById('bankIfscInput')?.value || '').trim().toUpperCase();

        if (!bankName || bankName === 'Please select a bank') {
          return window.Club19.showToast('Please select a bank', 'error');
        }
        if (!holderName || accountNumber.length < 8 || phone.length < 10 || ifsc.length < 8) {
          return window.Club19.showToast('Please fill all bank details correctly', 'error');
        }

        const list = this.getSavedBanks();
        list.unshift({ id: `bk-${Date.now()}`, bankName, holderName, accountNumber, phone, ifsc });
        this.saveBanks(list);
        this.updateLinkedAccountDisplay();
        window.Club19.showToast('Bank account saved', 'success');
        this.renderBankAccountsList();
        this.showSubView('view-bank-accounts');
      });

      document.getElementById('upiMethodsBackBtn')?.addEventListener('click', () => window.Club19.navigate('withdraw'));
      document.getElementById('openAddUpiBtn')?.addEventListener('click', () => this.showSubView('view-add-upi'));
      document.getElementById('addUpiBackBtn')?.addEventListener('click', () => {
        this.renderUpiMethodsList();
        this.showSubView('view-upi-methods');
      });

      document.getElementById('saveUpiMethodBtn')?.addEventListener('click', () => {
        const name = (document.getElementById('upiNameInput')?.value || '').trim();
        const phone = (document.getElementById('upiPhoneInput')?.value || '').replace(/\D/g, '');
        const upiId = (document.getElementById('upiIdInput')?.value || '').trim();
        const confirmUpi = (document.getElementById('upiIdConfirmInput')?.value || '').trim();

        if (!name || phone.length < 10 || !upiId.includes('@')) {
          return window.Club19.showToast('Enter valid UPI name, phone and UPI ID', 'error');
        }
        if (upiId !== confirmUpi) {
          return window.Club19.showToast('UPI ID and Confirm UPI ID do not match', 'error');
        }

        const list = this.getSavedUpis();
        list.unshift({ id: `upi-${Date.now()}`, name, phone, upiId });
        this.saveUpis(list);
        this.updateLinkedAccountDisplay();
        window.Club19.showToast('UPI method saved', 'success');
        this.renderUpiMethodsList();
        this.showSubView('view-upi-methods');
      });
    },

    bindDeposit() {
      document.getElementById('depBackBtn')?.addEventListener('click', () => window.Club19.navigate('account'));
      document.getElementById('depRefreshBtn')?.addEventListener('click', () => window.Club19.refreshUser(false));

      document.querySelectorAll('#depositChannelGrid .channel-tile').forEach((tile) => {
        tile.addEventListener('click', () => {
          document.querySelectorAll('#depositChannelGrid .channel-tile').forEach((t) => t.classList.remove('active'));
          tile.classList.add('active');
          const ch = tile.dataset.channel || 'UPI-QR';
          this.selectedChannel = /^(ARPay|USDT)/i.test(ch) ? 'UPI-QR' : ch;
          this.syncDepositUpiBox();
        });
      });

      const amtInput = document.getElementById('depAmountInput');
      amtInput?.addEventListener('input', () => {
        this.activeDepositOrderId = '';
        this.updateDepositButtonState();
      });

      document.querySelectorAll('#depAmountChips .amt-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          document.querySelectorAll('#depAmountChips .amt-chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          if (amtInput) {
            amtInput.value = chip.dataset.amount;
            amtInput.readOnly = true;
          }
          this.activeDepositOrderId = '';
          this.updateDepositButtonState();
        });
      });

      document.getElementById('depClearBtn')?.addEventListener('click', () => {
        if (amtInput) {
          amtInput.value = '';
          amtInput.readOnly = false;
        }
        this.activeDepositOrderId = '';
        document.querySelectorAll('#depAmountChips .amt-chip').forEach((c) => c.classList.remove('active'));
        this.updateDepositButtonState();
      });

      document.getElementById('depSubmitBtn')?.addEventListener('click', async () => {
        const user = window.Club19.state.user;
        if (!user) return;
        const amount = Number(amtInput?.value || 0);

        if (!Number.isFinite(amount) || amount < 100) {
          return window.Club19.showToast('Minimum deposit amount is ₹100', 'error');
        }

        const btn = document.getElementById('depSubmitBtn');
        btn.disabled = true;
        btn.textContent = 'Loading...';

        try {
          let orderId = '';
          if (window.Club19?.api) {
            try {
              const orderRes = await window.Club19.api('/api/deposit/init', {
                method: 'POST',
                body: JSON.stringify({ userId: user.id, amount, channel: this.selectedChannel, upiId: UPI_PAYEE_ID })
              });
              orderId = orderRes?.orderId || orderRes?.deposit?.id || '';
            } catch {}
          }
          this.openCheckoutModal(amount, orderId);
        } finally {
          btn.disabled = false;
          btn.textContent = 'Deposit';
          this.updateDepositButtonState();
        }
      });
    },

    bindWithdraw() {
      document.getElementById('wdBackBtn')?.addEventListener('click', () => window.Club19.navigate('account'));
      document.getElementById('wdRefreshBtn')?.addEventListener('click', () => window.Club19.refreshUser(false));
      document.getElementById('howToWithdrawBtn')?.addEventListener('click', () => {
        document.getElementById('withdrawGuideModal')?.classList.remove('hidden');
      });
      document.getElementById('wdGuideOkBtn')?.addEventListener('click', () => {
        document.getElementById('withdrawGuideModal')?.classList.add('hidden');
      });

      document.querySelectorAll('#wdMethodGrid .wd-method-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#wdMethodGrid .wd-method-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedWdMethod = btn.dataset.method === 'UPI' ? 'UPI' : 'BANK CARD';
          this.updateLinkedAccountDisplay();
        });
      });

      document.getElementById('linkedAccountRow')?.addEventListener('click', () => {
        if (this.selectedWdMethod === 'UPI') {
          this.renderUpiMethodsList();
          this.showSubView('view-upi-methods');
        } else {
          this.renderBankAccountsList();
          this.showSubView('view-bank-accounts');
        }
      });

      const wdInput = document.getElementById('wdAmountInput');
      const updateRecv = () => {
        const val = Math.max(0, Number(wdInput?.value || 0));
        const recv = document.getElementById('wdReceivedAmount');
        if (recv) recv.textContent = window.Club19.formatINR(val);
      };

      wdInput?.addEventListener('input', updateRecv);

      document.querySelectorAll('#wdAmountChips .amt-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          document.querySelectorAll('#wdAmountChips .amt-chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          if (wdInput) wdInput.value = chip.dataset.amount;
          updateRecv();
        });
      });

      document.getElementById('wdAllBtn')?.addEventListener('click', () => {
        const bal = Math.floor(Number(window.Club19.state.user?.balance || 0));
        if (wdInput) wdInput.value = String(Math.min(50000, bal));
        updateRecv();
      });

      document.getElementById('wdSubmitBtn')?.addEventListener('click', async () => {
        const user = window.Club19.state.user;
        if (!user) return;
        const amount = Number(wdInput?.value || 0);
        if (!Number.isFinite(amount) || amount < 110 || amount > 50000) {
          return window.Club19.showToast('Withdrawal must be between ₹110 and ₹50,000', 'error');
        }
        if (amount > user.balance) {
          return window.Club19.showToast('Insufficient wallet balance', 'error');
        }

        const btn = document.getElementById('wdSubmitBtn');
        btn.disabled = true;
        btn.textContent = 'Submitting...';
        try {
          const data = await window.Club19.api('/api/withdraw', {
            method: 'POST',
            body: JSON.stringify({
              userId: user.id,
              amount,
              method: this.selectedWdMethod,
              accountLabel: document.getElementById('wdAccountMask')?.textContent
            })
          });
          window.Club19.setUser(data.user);
          this.syncWalletView();
          window.Club19.showToast(data.message || 'Withdrawal request submitted!', 'success');
        } catch (err) {
          window.Club19.showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Withdraw';
        }
      });
    },

    bindHistoryViews() {
      document.getElementById('depHistoryBtn')?.addEventListener('click', () => window.Club19.navigate('deposit-history'));
      document.getElementById('wdHistoryBtn')?.addEventListener('click', () => window.Club19.navigate('withdraw-history'));
      document.getElementById('wdAllHistoryBtn')?.addEventListener('click', () => window.Club19.navigate('withdraw-history'));

      document.getElementById('featDepositHistory')?.addEventListener('click', () => window.Club19.navigate('deposit-history'));
      document.getElementById('featWithdrawHistory')?.addEventListener('click', () => window.Club19.navigate('withdraw-history'));
      document.getElementById('featTransaction')?.addEventListener('click', () => window.Club19.navigate('transactions'));
      document.getElementById('featGameHistory')?.addEventListener('click', () => window.Club19.navigate('game-history'));

      document.getElementById('depHistBackBtn')?.addEventListener('click', () => window.Club19.navigate('account'));
      document.getElementById('wdHistBackBtn')?.addEventListener('click', () => window.Club19.navigate('account'));
      document.getElementById('gameHistBackBtn')?.addEventListener('click', () => window.Club19.navigate('account'));
      document.getElementById('txHistBackBtn')?.addEventListener('click', () => window.Club19.navigate('account'));

      document.querySelectorAll('#depHistFilterTabs .hfilter-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('#depHistFilterTabs .hfilter-tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          this.depHistFilter = tab.dataset.depfilter;
          this.renderDepositHistoryLists();
        });
      });

      document.querySelectorAll('#wdHistFilterTabs .hfilter-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('#wdHistFilterTabs .hfilter-tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          this.wdHistFilter = tab.dataset.wdfilter;
          this.renderWithdrawHistoryLists();
        });
      });

      document.getElementById('wdHistStatusSelect')?.addEventListener('change', () => this.renderWithdrawHistoryLists());
      document.getElementById('wdHistDateSelect')?.addEventListener('change', () => this.renderWithdrawHistoryLists());

      document.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('.copy-inline-btn[data-copy]');
        if (copyBtn) {
          navigator.clipboard?.writeText(copyBtn.dataset.copy).catch(() => {});
          window.Club19.showToast('Copied to clipboard', 'success');
        }
      });
    },

    renderDepositCard(t) {
      const isOk = /success|complete|approved/i.test(t.status);
      const stCls = isOk ? 'status-ok' : /fail|reject/i.test(t.status) ? 'status-fail' : 'status-wait';
      const orderNum = t.id || 'RC202612170001';
      return `
        <div class="record-card">
          <div class="record-head">
            <span class="record-badge">Deposit</span>
            <span class="record-status ${stCls}">${window.Club19.escapeHtml(t.status)} ›</span>
          </div>
          <div class="record-grid-row"><span>Balance</span><strong class="amt-amber">${window.Club19.formatINR(t.amount)}</strong></div>
          <div class="record-grid-row"><span>Type</span><strong>${window.Club19.escapeHtml(t.channel || 'UPI-QR')}</strong></div>
          <div class="record-grid-row"><span>Time</span><strong>${window.Club19.escapeHtml(this.formatTs(t.createdAt))}</strong></div>
          <div class="record-grid-row">
            <span>Order number</span>
            <span>
              <strong>${window.Club19.escapeHtml(orderNum)}</strong>
              <button type="button" class="copy-inline-btn" data-copy="${window.Club19.escapeHtml(orderNum)}" aria-label="Copy Order">📋</button>
            </span>
          </div>
        </div>`;
    },

    renderWithdrawCard(t) {
      const isOk = /complete|success/i.test(t.status);
      const stCls = isOk ? 'status-ok' : /fail/i.test(t.status) ? 'status-fail' : 'status-wait';
      const orderNum = t.id || 'WD20261130010220';
      const utrRow = t.utr
        ? `<div class="record-grid-row">
            <span>UTR</span>
            <span>
              <strong>${window.Club19.escapeHtml(t.utr)}</strong>
              <button type="button" class="copy-inline-btn" data-copy="${window.Club19.escapeHtml(t.utr)}" aria-label="Copy UTR">📋</button>
            </span>
          </div>`
        : '';
      return `
        <div class="record-card">
          <div class="record-head">
            <span class="record-badge badge-withdraw">Withdraw</span>
            <span class="record-status ${stCls}">${window.Club19.escapeHtml(t.status)}</span>
          </div>
          <div class="record-grid-row"><span>Balance</span><strong class="amt-amber">${window.Club19.formatINR(t.amount)}</strong></div>
          <div class="record-grid-row"><span>Type</span><strong>${window.Club19.escapeHtml(t.channel || 'BANK CARD')}</strong></div>
          <div class="record-grid-row"><span>Time</span><strong>${window.Club19.escapeHtml(this.formatTs(t.createdAt))}</strong></div>
          <div class="record-grid-row">
            <span>Order number</span>
            <span>
              <strong>${window.Club19.escapeHtml(orderNum)}</strong>
              <button type="button" class="copy-inline-btn" data-copy="${window.Club19.escapeHtml(orderNum)}" aria-label="Copy Order">📋</button>
            </span>
          </div>
          ${utrRow}
          <div class="record-grid-row"><span>Remarks</span><strong>${window.Club19.escapeHtml(t.remarks || '-')}</strong></div>
        </div>`;
    },

    renderDepositHistoryLists() {
      const real = (window.Club19.state.user?.transactions || []).filter((t) => t.type === 'deposit');
      const all = [...real, ...SAMPLE_DEPOSITS];

      const inlineEl = document.getElementById('inlineDepositHistory');
      if (inlineEl) {
        inlineEl.innerHTML = all.slice(0, 3).map((t) => this.renderDepositCard(t)).join('');
      }

      const fullEl = document.getElementById('fullDepositHistoryList');
      if (fullEl) {
        const filtered = all.filter((t) =>
          this.depHistFilter === 'all' ? true : String(t.channel || '').toUpperCase().includes(this.depHistFilter.toUpperCase())
        );
        fullEl.innerHTML = filtered.length
          ? filtered.map((t) => this.renderDepositCard(t)).join('')
          : '<div class="empty-no-data">No deposit records found.</div>';
      }
    },

    renderWithdrawHistoryLists() {
      const real = (window.Club19.state.user?.transactions || []).filter((t) => t.type === 'withdraw');
      const all = [...real, ...SAMPLE_WITHDRAWS];

      const inlineEl = document.getElementById('inlineWithdrawHistory');
      if (inlineEl) {
        inlineEl.innerHTML = all.slice(0, 4).map((t) => this.renderWithdrawCard(t)).join('');
      }

      const fullEl = document.getElementById('fullWithdrawHistoryList');
      if (fullEl) {
        const statusFilter = document.getElementById('wdHistStatusSelect')?.value || 'all';
        const dateFilter = document.getElementById('wdHistDateSelect')?.value || 'all';
        const filtered = all.filter((t) => {
          if (this.wdHistFilter !== 'all' && String(t.channel || '').toUpperCase() !== this.wdHistFilter) return false;
          if (statusFilter !== 'all' && String(t.status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
          if (dateFilter === 'today') {
            const today = new Date().toISOString().slice(0, 10);
            if (!String(t.createdAt || '').startsWith(today)) return false;
          } else if (dateFilter !== 'all' && !String(t.createdAt || '').startsWith(dateFilter)) {
            return false;
          }
          return true;
        });
        fullEl.innerHTML = filtered.length
          ? filtered.map((t) => this.renderWithdrawCard(t)).join('')
          : '<div class="empty-no-data">No matching withdrawal records.</div>';
      }
    },

    renderGameHistoryView() {
      const list = document.getElementById('fullGameHistoryList');
      if (!list) return;
      const bets = window.Club19.state.user?.bets || [];
      list.innerHTML = bets.length
        ? bets
            .map((b) => {
              const isWin = b.status === 'won';
              const gName = b.game === 'mines' ? 'Mines 25X Grid' : b.mode === 'turbo' ? 'Aviator Turbo +500%' : 'Aviator Classic';
              return `
                <div class="record-card">
                  <div class="record-head">
                    <span class="record-badge badge-game">${window.Club19.escapeHtml(gName)}</span>
                    <span class="record-status ${isWin ? 'status-ok' : 'status-fail'}">${isWin ? 'Won' : b.status === 'active' ? 'Active' : 'Lost'}</span>
                  </div>
                  <div class="record-grid-row"><span>Bet Amount</span><strong>${window.Club19.formatINR(b.betAmount)}</strong></div>
                  <div class="record-grid-row"><span>Multiplier</span><strong>${Number(b.multiplier || 0).toFixed(2)}x</strong></div>
                  <div class="record-grid-row"><span>Payout</span><strong class="${isWin ? 'amt-green' : ''}">${isWin ? `+${window.Club19.formatINR(b.winAmount)}` : '₹0.00'}</strong></div>
                  <div class="record-grid-row"><span>Time</span><strong>${window.Club19.escapeHtml(this.formatTs(b.createdAt))}</strong></div>
                </div>`;
            })
            .join('')
        : '<div class="empty-no-data">No Aviator or Mines rounds played yet. Play a round from the Home lobby!</div>';
    },

    renderTransactionHistoryView() {
      const list = document.getElementById('fullTransactionHistoryList');
      if (!list) return;
      const txs = window.Club19.state.user?.transactions || [];
      list.innerHTML = txs.length
        ? txs
            .map((t) => {
              const isOut = t.type === 'withdraw';
              return `
                <div class="record-card">
                  <div class="record-head">
                    <span class="record-badge ${isOut ? 'badge-withdraw' : ''}" style="text-transform:capitalize;">${window.Club19.escapeHtml(t.type)}</span>
                    <span class="record-status status-ok">${window.Club19.escapeHtml(t.status)}</span>
                  </div>
                  <div class="record-grid-row"><span>Amount</span><strong class="${isOut ? 'amt-amber' : 'amt-green'}">${isOut ? '-' : '+'}${window.Club19.formatINR(t.amount)}</strong></div>
                  <div class="record-grid-row"><span>Channel</span><strong>${window.Club19.escapeHtml(t.channel || '-')}</strong></div>
                  <div class="record-grid-row"><span>Time</span><strong>${window.Club19.escapeHtml(this.formatTs(t.createdAt))}</strong></div>
                </div>`;
            })
            .join('')
        : '<div class="empty-no-data">No transactions recorded yet.</div>';
    },

    openGameHistoryModal() {
      const bets = window.Club19.state.user?.bets || [];
      const html = bets.length
        ? `<div class="history-list">${bets
            .map((b) => {
              const isWin = b.status === 'won';
              const gName = b.game === 'mines' ? 'Mines 25X' : b.mode === 'turbo' ? 'Aviator Turbo' : 'Aviator';
              return `
                <div class="history-item">
                  <div>
                    <div style="font-weight:700;">${window.Club19.escapeHtml(gName)}</div>
                    <div style="font-size:11px;color:#6b7280;">Bet ${window.Club19.formatINR(b.betAmount)} • ${new Date(b.createdAt).toLocaleTimeString()}</div>
                  </div>
                  <div style="text-align:right;">
                    <strong style="color:${isWin ? '#16a34a' : '#ef4444'};">
                      ${isWin ? `+${window.Club19.formatINR(b.winAmount)} (${Number(b.multiplier).toFixed(2)}x)` : b.status === 'active' ? 'Active' : 'Lost'}
                    </strong>
                  </div>
                </div>`;
            })
            .join('')}</div>`
        : '<p style="text-align:center;color:#6b7280;padding:18px 0;">No Aviator or Mines rounds played yet.</p>';
      window.Club19.openModal('🎮 My Game History', html);
    }
  };

  window.WalletModule = WalletModule;
})();