(() => {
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
  const WITHDRAW_FEE_RATE = 0.02;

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
    payoutMethods: [],
    selectedPayoutMethodId: null,
    realTransactions: [],

    init() {
      this.bindDeposit();
      this.bindCheckoutModal();
      this.bindWithdraw();
      this.bindBankAndUpiViews();
      this.bindHistoryViews();
      this.syncDepositUpiBox();
      this.refreshPayoutMethods().catch(() => {});
      this.refreshWalletHistory().catch(() => {});
    },

    getToken() {
      return localStorage.getItem('club19_token') || localStorage.getItem('token') || '';
    },

    getBanks() {
      return this.payoutMethods.filter((m) => m.method_type === 'bank');
    },

    getUpis() {
      return this.payoutMethods.filter((m) => m.method_type === 'upi');
    },

    getSelectedMethod() {
      if (!this.payoutMethods.length) return null;
      return (
        this.payoutMethods.find((m) => m.id === this.selectedPayoutMethodId) ||
        this.payoutMethods.find((m) => m.is_default) ||
        this.payoutMethods[0]
      );
    },

    async refreshPayoutMethods() {
      if (!this.getToken() || !window.Club19?.api) {
        this.payoutMethods = [];
        this.selectedPayoutMethodId = null;
        this.updateLinkedAccountDisplay();
        return [];
      }
      const data = await window.Club19.api('/api/payout-methods');
      this.payoutMethods = Array.isArray(data.methods) ? data.methods : [];
      const def = this.payoutMethods.find((m) => m.is_default) || this.payoutMethods[0] || null;
      this.selectedPayoutMethodId = def ? def.id : null;
      this.updateLinkedAccountDisplay();
      return this.payoutMethods;
    },

    async refreshWalletHistory() {
      if (!this.getToken() || !window.Club19?.api) {
        this.realTransactions = [];
        this.renderDepositHistoryLists();
        this.renderWithdrawHistoryLists();
        return;
      }
      const data = await window.Club19.api('/api/wallet/history');
      const deps = (data.deposits || []).map((d) => ({
        id: d.id,
        type: 'deposit',
        channel: 'UPI-QR',
        amount: Number(d.amount || 0),
        status: d.status || 'pending',
        utr: d.utr || '',
        createdAt: d.created_at
      }));
      const wds = (data.withdrawals || []).map((w) => ({
        id: w.id,
        type: 'withdraw',
        channel: String(w.payout_upi || '').includes('@') ? 'UPI' : 'BANK CARD',
        amount: Number(w.amount || 0),
        feeAmount: Number(w.fee_amount ?? Number((w.amount || 0) * WITHDRAW_FEE_RATE).toFixed(2)),
        payoutAmount: Number(w.payout_amount ?? Number((w.amount || 0) * (1 - WITHDRAW_FEE_RATE)).toFixed(2)),
        status: w.status || 'pending',
        utr: w.payout_utr || '',
        remarks: w.admin_note || '',
        createdAt: w.created_at
      }));
      this.realTransactions = [...deps, ...wds].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      this.renderDepositHistoryLists();
      this.renderWithdrawHistoryLists();
      this.renderTransactionHistoryView();
    },

    maskAccount(num) {
      const s = String(num || '').replace(/\s+/g, '');
      if (!s) return 'Not bound';
      if (s.length <= 6) return s;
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
              amount: this.activeDepositAmount,
              utr
            })
          });
          if (data.user) window.Club19.setUser(data.user);
          await this.refreshWalletHistory();
          this.closeCheckoutModal();
          window.Club19.showToast(data.message || 'UTR submitted. Waiting for credit confirmation.', 'success');
        } catch (err) {
          window.Club19.showToast(err.message, 'error');
          this.updateCheckoutSubmitState();
        }
      });
    },

    updateWithdrawPreview() {
      const rawAmt = Math.max(0, Number(document.getElementById('wdAmountInput')?.value || 0));
      const fee = Number((rawAmt * WITHDRAW_FEE_RATE).toFixed(2));
      const net = Math.max(0, Number((rawAmt - fee).toFixed(2)));
      const recv = document.getElementById('wdReceivedAmount');
      if (recv) recv.textContent = window.Club19.formatINR(net);
      const feeEl = document.getElementById('wdFeeAmount');
      if (feeEl) feeEl.textContent = window.Club19.formatINR(fee);
    },

    syncWalletView() {
      this.updateWithdrawPreview();
      this.updateLinkedAccountDisplay();
      this.updateDepositButtonState();
      this.syncDepositUpiBox();
      this.refreshPayoutMethods().catch(() => {});
      this.refreshWalletHistory().catch(() => {});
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
        const upis = this.getUpis();
        if (icon) icon.textContent = '📱';
        if (howTo) howTo.textContent = 'ⓘ How to bind';
        if (upis.length) {
          const active = upis.find((u) => u.id === this.selectedPayoutMethodId) || upis[0];
          title.textContent = active.holder_name || 'Verified UPI ID';
          mask.textContent = active.upi_id;
        } else {
          title.textContent = 'Add UPI';
          mask.textContent = 'Tap to bind your UPI ID';
        }
      } else {
        this.selectedWdMethod = 'BANK CARD';
        const banks = this.getBanks();
        if (icon) icon.textContent = '🏛️';
        if (howTo) howTo.textContent = 'ⓘ How to withdraw';
        if (banks.length) {
          const active = banks.find((b) => b.id === this.selectedPayoutMethodId) || banks[0];
          title.textContent = active.bank_name;
          mask.textContent = this.maskAccount(active.account_number);
        } else {
          title.textContent = 'Add Bank Account';
          mask.textContent = 'Tap to bind your bank account';
        }
      }
    },

    renderBankAccountsList() {
      const listEl = document.getElementById('savedBankAccountsList');
      if (!listEl) return;
      const banks = this.getBanks();
      if (!banks.length) {
        listEl.innerHTML = '<div class="empty-no-data">No bank account bound yet. Tap Add Bank Account.</div>';
        return;
      }
      listEl.innerHTML = banks
        .map(
          (b) => `
          <div class="record-card" style="cursor:pointer;" data-method-id="${window.Club19.escapeHtml(b.id)}">
            <div class="record-head" style="background:#f95959;color:#fff;border-radius:8px;padding:8px 10px;">
              <span style="font-weight:800;">${window.Club19.escapeHtml(b.bank_name)}</span>
              <span style="font-size:11px;font-weight:700;">${b.id === this.selectedPayoutMethodId ? '✓ Selected' : 'Select'}</span>
            </div>
            <div class="record-grid-row"><span>Recipient</span><strong>${window.Club19.escapeHtml(b.holder_name || '-')}</strong></div>
            <div class="record-grid-row"><span>Account</span><strong>${window.Club19.escapeHtml(this.maskAccount(b.account_number))}</strong></div>
            <div class="record-grid-row"><span>Phone</span><strong>${window.Club19.escapeHtml(b.phone || '-')}</strong></div>
            <div class="record-grid-row"><span>IFSC</span><strong>${window.Club19.escapeHtml(b.ifsc_code || '-')}</strong></div>
          </div>`
        )
        .join('');

      listEl.querySelectorAll('[data-method-id]').forEach((card) => {
        card.addEventListener('click', () => {
          this.selectedPayoutMethodId = card.dataset.methodId;
          this.selectedWdMethod = 'BANK CARD';
          this.updateLinkedAccountDisplay();
          window.Club19.navigate('withdraw');
        });
      });
    },

    renderUpiMethodsList() {
      const listEl = document.getElementById('savedUpiMethodsList');
      if (!listEl) return;
      const upis = this.getUpis();
      if (!upis.length) {
        listEl.innerHTML = '<div class="empty-no-data">No UPI method bound yet. Tap Add UPI.</div>';
        return;
      }
      listEl.innerHTML = upis
        .map(
          (u) => `
          <div class="record-card" style="cursor:pointer;" data-method-id="${window.Club19.escapeHtml(u.id)}">
            <div class="record-head">
              <span class="record-badge">UPI</span>
              <span class="record-status status-ok">${u.id === this.selectedPayoutMethodId ? '✓ Selected' : 'Select'}</span>
            </div>
            <div class="record-grid-row"><span>UPI Name</span><strong>${window.Club19.escapeHtml(u.holder_name)}</strong></div>
            <div class="record-grid-row"><span>UPI ID</span><strong>${window.Club19.escapeHtml(u.upi_id)}</strong></div>
            <div class="record-grid-row"><span>Phone</span><strong>${window.Club19.escapeHtml(u.phone || '-')}</strong></div>
          </div>`
        )
        .join('');

      listEl.querySelectorAll('[data-method-id]').forEach((card) => {
        card.addEventListener('click', () => {
          this.selectedPayoutMethodId = card.dataset.methodId;
          this.selectedWdMethod = 'UPI';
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

      document.getElementById('saveBankAccountBtn')?.addEventListener('click', async () => {
        const bank_name = this.selectedBankChoice;
        const holder_name = (document.getElementById('bankHolderInput')?.value || '').trim();
        const account_number = (document.getElementById('bankNumberInput')?.value || '').replace(/\D/g, '');
        const phone = (document.getElementById('bankPhoneInput')?.value || '').replace(/\D/g, '');
        const ifsc_code = (document.getElementById('bankIfscInput')?.value || '').trim().toUpperCase();

        if (!bank_name || bank_name === 'Please select a bank') {
          return window.Club19.showToast('Please select a bank', 'error');
        }
        if (!holder_name || !/^\d{9,18}$/.test(account_number) || !/^\d{10}$/.test(phone) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc_code)) {
          return window.Club19.showToast('Enter valid bank holder, 9-18 digit account, 10-digit phone & IFSC', 'error');
        }

        const btn = document.getElementById('saveBankAccountBtn');
        if (btn) btn.disabled = true;
        try {
          const data = await window.Club19.api('/api/payout-methods/bank', {
            method: 'POST',
            body: JSON.stringify({ bank_name, holder_name, account_number, phone, ifsc_code })
          });
          this.selectedPayoutMethodId = data.method?.id || null;
          this.selectedWdMethod = 'BANK CARD';
          await this.refreshPayoutMethods();
          this.renderBankAccountsList();
          window.Club19.showToast('Bank account saved', 'success');
          this.showSubView('view-bank-accounts');
        } catch (err) {
          window.Club19.showToast(err.message, 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });

      document.getElementById('upiMethodsBackBtn')?.addEventListener('click', () => window.Club19.navigate('withdraw'));
      document.getElementById('openAddUpiBtn')?.addEventListener('click', () => this.showSubView('view-add-upi'));
      document.getElementById('addUpiBackBtn')?.addEventListener('click', () => {
        this.renderUpiMethodsList();
        this.showSubView('view-upi-methods');
      });

      document.getElementById('saveUpiMethodBtn')?.addEventListener('click', async () => {
        const holder_name = (document.getElementById('upiNameInput')?.value || '').trim();
        const phone = (document.getElementById('upiPhoneInput')?.value || '').replace(/\D/g, '');
        const upi_id = (document.getElementById('upiIdInput')?.value || '').trim().toLowerCase();
        const confirm_upi_id = (document.getElementById('upiIdConfirmInput')?.value || '').trim().toLowerCase();

        if (!holder_name || !/^\d{10}$/.test(phone) || !upi_id.includes('@')) {
          return window.Club19.showToast('Enter valid UPI name, phone and UPI ID', 'error');
        }
        if (upi_id !== confirm_upi_id) {
          return window.Club19.showToast('UPI ID and Confirm UPI ID do not match', 'error');
        }

        const btn = document.getElementById('saveUpiMethodBtn');
        if (btn) btn.disabled = true;
        try {
          const data = await window.Club19.api('/api/payout-methods/upi', {
            method: 'POST',
            body: JSON.stringify({ holder_name, phone, upi_id, confirm_upi_id })
          });
          this.selectedPayoutMethodId = data.method?.id || null;
          this.selectedWdMethod = 'UPI';
          await this.refreshPayoutMethods();
          this.renderUpiMethodsList();
          window.Club19.showToast('UPI method saved', 'success');
          this.showSubView('view-upi-methods');
        } catch (err) {
          window.Club19.showToast(err.message, 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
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
          this.openCheckoutModal(amount, `RC${Date.now()}`);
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

      document.getElementById('linkedAccountRow')?.addEventListener('click', async () => {
        await this.refreshPayoutMethods().catch(() => {});
        if (this.selectedWdMethod === 'UPI') {
          this.renderUpiMethodsList();
          this.showSubView('view-upi-methods');
        } else {
          this.renderBankAccountsList();
          this.showSubView('view-bank-accounts');
        }
      });

      const wdInput = document.getElementById('wdAmountInput');
      wdInput?.addEventListener('input', () => this.updateWithdrawPreview());

      document.querySelectorAll('#wdAmountChips .amt-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          document.querySelectorAll('#wdAmountChips .amt-chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          if (wdInput) wdInput.value = chip.dataset.amount;
          this.updateWithdrawPreview();
        });
      });

      document.getElementById('wdAllBtn')?.addEventListener('click', () => {
        const bal = Math.floor(Number(window.Club19.state.user?.balance || 0));
        if (wdInput) wdInput.value = String(Math.min(100000, bal));
        this.updateWithdrawPreview();
      });

      document.getElementById('wdSubmitBtn')?.addEventListener('click', async () => {
        const user = window.Club19.state.user;
        if (!user) return;
        const amount = Number(wdInput?.value || 0);
        if (!Number.isFinite(amount) || amount < 50 || amount > 100000) {
          return window.Club19.showToast('Withdrawal must be between ₹50 and ₹1,00,000', 'error');
        }
        if (amount > Number(user.balance || 0)) {
          return window.Club19.showToast('Insufficient wallet balance', 'error');
        }

        const activeMethod = this.getSelectedMethod();
        if (!activeMethod) {
          return window.Club19.showToast('Please bind a Bank Account or UPI ID first', 'error');
        }

        const btn = document.getElementById('wdSubmitBtn');
        btn.disabled = true;
        btn.textContent = 'Submitting...';
        try {
          const data = await window.Club19.api('/api/withdrawals', {
            method: 'POST',
            body: JSON.stringify({
              amount,
              payout_method_id: activeMethod.id
            })
          });
          if (typeof data.remaining_balance === 'number') {
            window.Club19.setUser({ ...user, balance: data.remaining_balance });
          } else {
            await window.Club19.refreshUser(false);
          }
          await this.refreshWalletHistory();
          this.syncWalletView();
          window.Club19.showToast(
            `Submitted! Fee ₹${Number(data.fee_amount || 0).toFixed(2)}, Payout ₹${Number(data.payout_amount || 0).toFixed(2)}`,
            'success'
          );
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
      const orderNum = t.id || '--';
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
      const isOk = /complete|paid|success/i.test(t.status);
      const stCls = isOk ? 'status-ok' : /fail|reject/i.test(t.status) ? 'status-fail' : 'status-wait';
      const orderNum = t.id || '--';
      const feeAmt = Number(t.feeAmount ?? Number((t.amount || 0) * WITHDRAW_FEE_RATE).toFixed(2));
      const payAmt = Number(t.payoutAmount ?? Number((t.amount || 0) - feeAmt).toFixed(2));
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
          <div class="record-grid-row"><span>Requested</span><strong class="amt-amber">${window.Club19.formatINR(t.amount)}</strong></div>
          <div class="record-grid-row"><span>Fee (2%)</span><strong>${window.Club19.formatINR(feeAmt)}</strong></div>
          <div class="record-grid-row"><span>Payout</span><strong class="amt-green">${window.Club19.formatINR(payAmt)}</strong></div>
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
      const deps = this.realTransactions.filter((t) => t.type === 'deposit');

      const inlineEl = document.getElementById('inlineDepositHistory');
      if (inlineEl) {
        inlineEl.innerHTML = deps.length
          ? deps.slice(0, 3).map((t) => this.renderDepositCard(t)).join('')
          : '<div class="empty-no-data">No deposit records yet.</div>';
      }

      const fullEl = document.getElementById('fullDepositHistoryList');
      if (fullEl) {
        const filtered = deps.filter((t) =>
          this.depHistFilter === 'all' ? true : String(t.channel || '').toUpperCase().includes(this.depHistFilter.toUpperCase())
        );
        fullEl.innerHTML = filtered.length
          ? filtered.map((t) => this.renderDepositCard(t)).join('')
          : '<div class="empty-no-data">No deposit records found.</div>';
      }
    },

    renderWithdrawHistoryLists() {
      const wds = this.realTransactions.filter((t) => t.type === 'withdraw');

      const inlineEl = document.getElementById('inlineWithdrawHistory');
      if (inlineEl) {
        inlineEl.innerHTML = wds.length
          ? wds.slice(0, 4).map((t) => this.renderWithdrawCard(t)).join('')
          : '<div class="empty-no-data">No withdrawal records yet.</div>';
      }

      const fullEl = document.getElementById('fullWithdrawHistoryList');
      if (fullEl) {
        const statusFilter = document.getElementById('wdHistStatusSelect')?.value || 'all';
        const dateFilter = document.getElementById('wdHistDateSelect')?.value || 'all';
        const filtered = wds.filter((t) => {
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
      const txs = this.realTransactions;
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