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
    selectedBankChoice: 'Please select a bank',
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
      this.ensureBindViewsDom();
      this.hijackLegacyBankModal();
      this.bindDeposit();
      this.bindCheckoutModal();
      this.bindWithdraw();
      this.bindBankAndUpiViews();
      this.bindHistoryViews();
      this.syncDepositUpiBox();
      this.refreshPayoutMethods().catch(() => {});
      this.refreshWalletHistory().catch(() => {});
    },

    ensureBindViewsDom() {
      if (document.getElementById('view-bank-accounts')) return;
      const container = document.querySelector('.app-shell') || document.body;
      const wrapper = document.createElement('div');
      wrapper.innerHTML = `
        <section id="view-bank-accounts" class="view hidden" style="min-height:100vh;background:#f5f6f8;color:#111827;padding-bottom:24px;">
          <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:#fff;border-bottom:1px solid #e5e7eb;">
            <button type="button" id="bankAccBackBtn" style="border:none;background:none;font-size:20px;cursor:pointer;">‹</button>
            <strong style="font-size:16px;">Bank account</strong>
          </div>
          <div id="savedBankAccountsList" style="padding:14px;display:flex;flex-direction:column;gap:12px;"></div>
          <div style="padding:0 14px;">
            <button type="button" id="openAddBankBtn" style="width:100%;padding:22px 14px;border:1px dashed #cbd5e1;border-radius:12px;background:#fff;color:#475569;font-size:14px;font-weight:700;cursor:pointer;">+ Add a bank account number</button>
          </div>
        </section>

        <section id="view-add-bank" class="view hidden" style="min-height:100vh;background:#f5f6f8;color:#111827;padding-bottom:28px;">
          <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:#fff;border-bottom:1px solid #e5e7eb;">
            <button type="button" id="addBankBackBtn" style="border:none;background:none;font-size:20px;cursor:pointer;">‹</button>
            <strong style="font-size:16px;">Add a bank account number</strong>
          </div>
          <div style="margin:12px 14px;padding:10px 12px;border-radius:10px;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:600;">ⓘ To ensure the safety of your funds, please bind your bank account</div>
          <div style="margin:0 14px;background:#fff;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px;">
            <button type="button" id="openBankPickerBtn" style="display:flex;justify-content:space-between;align-items:center;width:100%;padding:12px;border:1px solid #e5e7eb;border-radius:10px;background:#f9fafb;cursor:pointer;font-size:13px;">
              <span>Choose a bank</span>
              <strong id="selectedBankName" style="color:#ef4444;">Please select a bank ›</strong>
            </button>
            <div>
              <label style="font-size:12px;color:#6b7280;">Full recipient's name</label>
              <input id="bankHolderInput" placeholder="Enter full recipient name" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <div>
              <label style="font-size:12px;color:#6b7280;">Bank account number</label>
              <input id="bankNumberInput" inputmode="numeric" placeholder="Please enter your bank account number" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <div>
              <label style="font-size:12px;color:#6b7280;">Phone number</label>
              <input id="bankPhoneInput" inputmode="tel" maxlength="10" placeholder="Please enter your phone number" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <div>
              <label style="font-size:12px;color:#6b7280;">IFSC code</label>
              <input id="bankIfscInput" maxlength="11" placeholder="Please enter IFSC code" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;text-transform:uppercase;" />
            </div>
            <button type="button" id="saveBankAccountBtn" style="width:100%;padding:13px;border:none;border-radius:999px;background:linear-gradient(90deg,#fb7185,#e11d48);color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Save</button>
          </div>
        </section>

        <section id="view-upi-methods" class="view hidden" style="min-height:100vh;background:#f5f6f8;color:#111827;padding-bottom:84px;">
          <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:#fff;border-bottom:1px solid #e5e7eb;">
            <button type="button" id="upiMethodsBackBtn" style="border:none;background:none;font-size:20px;cursor:pointer;">‹</button>
            <strong style="font-size:16px;">Payment Method</strong>
          </div>
          <div id="savedUpiMethodsList" style="padding:14px;display:flex;flex-direction:column;gap:12px;"></div>
          <div style="position:fixed;left:0;right:0;bottom:0;padding:12px 14px;background:#fff;border-top:1px solid #e5e7eb;">
            <button type="button" id="openAddUpiBtn" style="width:100%;padding:13px;border:none;border-radius:999px;background:linear-gradient(90deg,#fb7185,#e11d48);color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Add payment method</button>
          </div>
        </section>

        <section id="view-add-upi" class="view hidden" style="min-height:100vh;background:#f5f6f8;color:#111827;padding-bottom:28px;">
          <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:#fff;border-bottom:1px solid #e5e7eb;">
            <button type="button" id="addUpiBackBtn" style="border:none;background:none;font-size:20px;cursor:pointer;">‹</button>
            <strong style="font-size:16px;">Payment Method</strong>
          </div>
          <div style="margin:14px;background:#fff;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px;">
            <div style="font-weight:700;font-size:14px;">Information UPI</div>
            <div>
              <label style="font-size:12px;color:#6b7280;">UPI Name</label>
              <input id="upiNameInput" placeholder="Enter UPI Name" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <div>
              <label style="font-size:12px;color:#6b7280;">Phone Number</label>
              <input id="upiPhoneInput" inputmode="tel" maxlength="10" placeholder="Please enter the phone number" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <div>
              <label style="font-size:12px;color:#6b7280;">UPI ID</label>
              <input id="upiIdInput" placeholder="Please enter your UPI ID" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <div>
              <label style="font-size:12px;color:#6b7280;">Confirm UPI ID</label>
              <input id="upiIdConfirmInput" placeholder="Please enter your UPI ID" style="width:100%;padding:11px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-top:6px;" />
            </div>
            <button type="button" id="saveUpiMethodBtn" style="width:100%;padding:13px;border:none;border-radius:999px;background:linear-gradient(90deg,#fb7185,#e11d48);color:#fff;font-size:14px;font-weight:700;cursor:pointer;">Save</button>
          </div>
        </section>

        <div id="bankPickerModal" class="hidden" style="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.55);display:flex;align-items:flex-end;justify-content:center;">
          <div style="width:100%;max-width:480px;max-height:80vh;background:#fff;border-radius:16px 16px 0 0;display:flex;flex-direction:column;overflow:hidden;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #e5e7eb;">
              <strong>Choose a bank</strong>
              <button type="button" id="bankPickerCloseBtn" style="border:none;background:none;font-size:20px;cursor:pointer;">×</button>
            </div>
            <div style="padding:10px 14px;border-bottom:1px solid #e5e7eb;">
              <input id="bankSearchInput" placeholder="Search bank" style="width:100%;padding:10px 12px;border:1px solid #e5e7eb;border-radius:10px;" />
            </div>
            <div id="bankPickerList" style="overflow-y:auto;display:flex;flex-direction:column;"></div>
          </div>
        </div>
      `;
      while (wrapper.firstElementChild) container.appendChild(wrapper.firstElementChild);
    },

    hijackLegacyBankModal() {
      const legacySave = document.getElementById('saveBankCardBtn') || document.getElementById('updateBankSaveBtn');
      if (legacySave) legacySave.style.display = 'none';
      const legacyModal = document.getElementById('bankCardModal') || document.getElementById('updateBankModal');
      if (legacyModal) legacyModal.classList.add('hidden');
    },

    toast(msg, type = 'info') {
      if (window.Club19?.showToast) return window.Club19.showToast(msg, type);
      alert(msg);
    },

    fmtINR(val) {
      if (window.Club19?.formatINR) return window.Club19.formatINR(val);
      return `₹${Number(val || 0).toFixed(2)}`;
    },

    esc(val) {
      if (window.Club19?.escapeHtml) return window.Club19.escapeHtml(val);
      return String(val ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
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
        this.renderTransactionHistoryView();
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
      const wds = (data.withdrawals || []).map((w) => {
        const amt = Number(w.amount || 0);
        const feeAmt = Number(w.fee_amount ?? Number((amt * WITHDRAW_FEE_RATE).toFixed(2)));
        const payAmt = Number(w.payout_amount ?? Number((amt - feeAmt).toFixed(2)));
        return {
          id: w.id,
          type: 'withdraw',
          channel: String(w.payout_upi || '').includes('@') ? 'UPI' : 'BANK CARD',
          amount: amt,
          feeAmount: feeAmt,
          payoutAmount: payAmt,
          status: w.status || 'pending',
          utr: w.payout_utr || '',
          remarks: w.admin_note || '',
          createdAt: w.created_at
        };
      });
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
      if (qrEl) qrEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(intentUrl)}`;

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
          this.toast('Deposit timer expired. Please create a new order.', 'error');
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
        this.toast('UPI copied', 'success');
      });

      document.getElementById('checkoutPasteUtrBtn')?.addEventListener('click', async () => {
        try {
          const text = (await navigator.clipboard.readText()) || '';
          const digits = text.replace(/\D/g, '').slice(0, 12);
          if (utrInput) utrInput.value = digits;
          this.updateCheckoutSubmitState();
          this.toast(
            digits.length === 12 ? 'UTR pasted' : 'Clipboard me 12-digit UTR nahi mila',
            digits.length === 12 ? 'success' : 'error'
          );
        } catch {
          this.toast('Clipboard permission denied', 'error');
        }
      });

      document.getElementById('checkoutCancelBtn')?.addEventListener('click', () => this.closeCheckoutModal());

      document.getElementById('checkoutSubmitUtrBtn')?.addEventListener('click', async () => {
        const user = window.Club19?.state?.user;
        const utr = (utrInput?.value || '').replace(/\D/g, '');
        if (!user || utr.length !== 12) return;

        const btn = document.getElementById('checkoutSubmitUtrBtn');
        btn.disabled = true;
        btn.textContent = 'Verifying...';

        try {
          const data = await window.Club19.api('/api/deposit', {
            method: 'POST',
            body: JSON.stringify({ amount: this.activeDepositAmount, utr })
          });
          if (data.user) window.Club19.setUser(data.user);
          await this.refreshWalletHistory();
          this.closeCheckoutModal();
          this.toast(data.message || 'UTR submitted. Waiting for credit confirmation.', 'success');
        } catch (err) {
          this.toast(err.message, 'error');
          this.updateCheckoutSubmitState();
        }
      });
    },

    updateWithdrawPreview() {
      const rawAmt = Math.max(0, Number(document.getElementById('wdAmountInput')?.value || 0));
      const fee = Number((rawAmt * WITHDRAW_FEE_RATE).toFixed(2));
      const net = Math.max(0, Number((rawAmt - fee).toFixed(2)));
      const recv = document.getElementById('wdReceivedAmount');
      if (recv) recv.textContent = this.fmtINR(net);
      const feeEl = document.getElementById('wdFeeAmount');
      if (feeEl) feeEl.textContent = this.fmtINR(fee);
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
          title.textContent = 'Add a bank account number';
          mask.textContent = 'Tap to bind your bank account';
        }
      }
    },

    renderBankAccountsList() {
      const listEl = document.getElementById('savedBankAccountsList');
      if (!listEl) return;
      const banks = this.getBanks();
      if (!banks.length) {
        listEl.innerHTML = '<div style="padding:20px;text-align:center;color:#6b7280;background:#fff;border-radius:12px;">No payment method</div>';
        return;
      }
      listEl.innerHTML = banks
        .map(
          (b) => `
          <div style="background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;cursor:pointer;" data-method-id="${this.esc(b.id)}">
            <div style="display:flex;justify-content:space-between;align-items:center;background:#f95959;color:#fff;padding:10px 12px;">
              <strong>${this.esc(b.bank_name)}</strong>
              <span style="font-size:12px;">${b.id === this.selectedPayoutMethodId ? '✓ Select' : 'Select'}</span>
            </div>
            <div style="padding:10px 12px;font-size:13px;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;"><span>Bank name</span><strong>${this.esc(b.bank_name)}</strong></div>
              <div style="display:flex;justify-content:space-between;"><span>Bank account number</span><strong>${this.esc(this.maskAccount(b.account_number))}</strong></div>
              <div style="display:flex;justify-content:space-between;"><span>Phone number</span><strong>${this.esc(b.phone || '-')}</strong></div>
              <div style="display:flex;justify-content:space-between;"><span>IFSC code</span><strong>${this.esc(b.ifsc_code || '-')}</strong></div>
            </div>
          </div>`
        )
        .join('');

      listEl.querySelectorAll('[data-method-id]').forEach((card) => {
        card.addEventListener('click', () => {
          this.selectedPayoutMethodId = card.dataset.methodId;
          this.selectedWdMethod = 'BANK CARD';
          this.updateLinkedAccountDisplay();
          window.Club19?.navigate?.('withdraw');
        });
      });
    },

    renderUpiMethodsList() {
      const listEl = document.getElementById('savedUpiMethodsList');
      if (!listEl) return;
      const upis = this.getUpis();
      if (!upis.length) {
        listEl.innerHTML = '<div style="padding:36px 16px;text-align:center;color:#6b7280;">No payment method</div>';
        return;
      }
      listEl.innerHTML = upis
        .map(
          (u) => `
          <div style="background:#fff;border-radius:12px;padding:12px;border:1px solid #e5e7eb;cursor:pointer;" data-method-id="${this.esc(u.id)}">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
              <strong>UPI</strong>
              <span style="color:#16a34a;font-size:12px;">${u.id === this.selectedPayoutMethodId ? '✓ Selected' : 'Select'}</span>
            </div>
            <div style="font-size:13px;">UPI Name: <strong>${this.esc(u.holder_name)}</strong></div>
            <div style="font-size:13px;">UPI ID: <strong>${this.esc(u.upi_id)}</strong></div>
          </div>`
        )
        .join('');

      listEl.querySelectorAll('[data-method-id]').forEach((card) => {
        card.addEventListener('click', () => {
          this.selectedPayoutMethodId = card.dataset.methodId;
          this.selectedWdMethod = 'UPI';
          this.updateLinkedAccountDisplay();
          window.Club19?.navigate?.('withdraw');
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
            `<button type="button" data-bank-name="${this.esc(name)}" style="text-align:left;padding:12px 16px;border:none;border-bottom:1px solid #f1f5f9;background:#fff;font-size:13px;font-weight:600;cursor:pointer;color:#111827;">${this.esc(name)}</button>`
        )
        .join('');

      list.querySelectorAll('[data-bank-name]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedBankChoice = btn.dataset.bankName;
          const label = document.getElementById('selectedBankName');
          if (label) label.textContent = `${this.selectedBankChoice} ›`;
          document.getElementById('bankPickerModal')?.classList.add('hidden');
        });
      });
    },

    bindBankAndUpiViews() {
      document.getElementById('bankAccBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('withdraw'));
      document.getElementById('openAddBankBtn')?.addEventListener('click', () => {
        this.selectedBankChoice = 'Please select a bank';
        const label = document.getElementById('selectedBankName');
        if (label) label.textContent = 'Please select a bank ›';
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
        const phone = (document.getElementById('bankPhoneInput')?.value || '').replace(/\D/g, '').slice(-10);
        const ifsc_code = (document.getElementById('bankIfscInput')?.value || '').trim().toUpperCase();

        if (!bank_name || bank_name === 'Please select a bank') return this.toast('Please select a bank', 'error');
        if (!holder_name || !/^\d{9,18}$/.test(account_number) || !/^\d{10}$/.test(phone) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc_code)) {
          return this.toast('Enter valid recipient name, 9-18 digit account, 10-digit phone & IFSC', 'error');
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
          this.toast('Bank account saved', 'success');
          this.showSubView('view-bank-accounts');
        } catch (err) {
          this.toast(err.message, 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });

      document.getElementById('upiMethodsBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('withdraw'));
      document.getElementById('openAddUpiBtn')?.addEventListener('click', () => this.showSubView('view-add-upi'));
      document.getElementById('addUpiBackBtn')?.addEventListener('click', () => {
        this.renderUpiMethodsList();
        this.showSubView('view-upi-methods');
      });

      document.getElementById('saveUpiMethodBtn')?.addEventListener('click', async () => {
        const holder_name = (document.getElementById('upiNameInput')?.value || '').trim();
        const phone = (document.getElementById('upiPhoneInput')?.value || '').replace(/\D/g, '').slice(-10);
        const upi_id = (document.getElementById('upiIdInput')?.value || '').trim().toLowerCase();
        const confirm_upi_id = (document.getElementById('upiIdConfirmInput')?.value || '').trim().toLowerCase();

        if (!holder_name || !/^\d{10}$/.test(phone) || !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(upi_id)) {
          return this.toast('Enter valid UPI name, 10-digit phone and UPI ID', 'error');
        }
        if (upi_id !== confirm_upi_id) return this.toast('UPI ID and Confirm UPI ID do not match', 'error');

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
          this.toast('UPI method saved', 'success');
          this.showSubView('view-upi-methods');
        } catch (err) {
          this.toast(err.message, 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    },

    bindDeposit() {
      document.getElementById('depBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('account'));
      document.getElementById('depRefreshBtn')?.addEventListener('click', () => window.Club19?.refreshUser?.(false));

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
        const user = window.Club19?.state?.user;
        if (!user) return;
        const amount = Number(amtInput?.value || 0);
        if (!Number.isFinite(amount) || amount < 100) return this.toast('Minimum deposit amount is ₹100', 'error');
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
      document.getElementById('wdBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('account'));
      document.getElementById('wdRefreshBtn')?.addEventListener('click', () => window.Club19?.refreshUser?.(false));
      document.getElementById('howToWithdrawBtn')?.addEventListener('click', () => document.getElementById('withdrawGuideModal')?.classList.remove('hidden'));
      document.getElementById('wdGuideOkBtn')?.addEventListener('click', () => document.getElementById('withdrawGuideModal')?.classList.add('hidden'));

      document.querySelectorAll('#wdMethodGrid .wd-method-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#wdMethodGrid .wd-method-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedWdMethod = btn.dataset.method === 'UPI' ? 'UPI' : 'BANK CARD';
          this.updateLinkedAccountDisplay();
        });
      });

      document.getElementById('linkedAccountRow')?.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        await this.refreshPayoutMethods().catch(() => {});
        if (this.selectedWdMethod === 'UPI') {
          this.renderUpiMethodsList();
          this.showSubView('view-upi-methods');
        } else {
          this.renderBankAccountsList();
          this.showSubView('view-bank-accounts');
        }
      }, true);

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
        const bal = Math.floor(Number(window.Club19?.state?.user?.balance || 0));
        if (wdInput) wdInput.value = String(Math.min(100000, bal));
        this.updateWithdrawPreview();
      });

      document.getElementById('wdSubmitBtn')?.addEventListener('click', async () => {
        const user = window.Club19?.state?.user;
        if (!user) return;
        const amount = Number(wdInput?.value || 0);
        if (!Number.isFinite(amount) || amount < 50 || amount > 100000) return this.toast('Withdrawal must be between ₹50 and ₹1,00,000', 'error');
        if (amount > Number(user.balance || 0)) return this.toast('Insufficient wallet balance', 'error');

        const activeMethod = this.getSelectedMethod();
        if (!activeMethod) return this.toast('Please bind a Bank Account or UPI ID first', 'error');

        const btn = document.getElementById('wdSubmitBtn');
        btn.disabled = true;
        btn.textContent = 'Submitting...';
        try {
          const data = await window.Club19.api('/api/withdrawals', {
            method: 'POST',
            body: JSON.stringify({ amount, payout_method_id: activeMethod.id })
          });
          if (typeof data.remaining_balance === 'number') window.Club19.setUser({ ...user, balance: data.remaining_balance });
          else await window.Club19.refreshUser?.(false);
          await this.refreshWalletHistory();
          this.syncWalletView();
          this.toast(`Submitted! Fee ${this.fmtINR(data.fee_amount || 0)}, Payout ${this.fmtINR(data.payout_amount || 0)}`, 'success');
        } catch (err) {
          this.toast(err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Withdraw';
        }
      });
    },

    bindHistoryViews() {
      document.getElementById('depHistoryBtn')?.addEventListener('click', () => window.Club19?.navigate?.('deposit-history'));
      document.getElementById('wdHistoryBtn')?.addEventListener('click', () => window.Club19?.navigate?.('withdraw-history'));
      document.getElementById('wdAllHistoryBtn')?.addEventListener('click', () => window.Club19?.navigate?.('withdraw-history'));
      document.getElementById('featDepositHistory')?.addEventListener('click', () => window.Club19?.navigate?.('deposit-history'));
      document.getElementById('featWithdrawHistory')?.addEventListener('click', () => window.Club19?.navigate?.('withdraw-history'));
      document.getElementById('featTransaction')?.addEventListener('click', () => window.Club19?.navigate?.('transactions'));
      document.getElementById('featGameHistory')?.addEventListener('click', () => window.Club19?.navigate?.('game-history'));
      document.getElementById('depHistBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('account'));
      document.getElementById('wdHistBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('account'));
      document.getElementById('gameHistBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('account'));
      document.getElementById('txHistBackBtn')?.addEventListener('click', () => window.Club19?.navigate?.('account'));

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
          this.toast('Copied to clipboard', 'success');
        }
      });
    },

    renderDepositCard(t) {
      const isOk = /success|complete|approved/i.test(t.status);
      const stCls = isOk ? 'status-ok' : /fail|reject/i.test(t.status) ? 'status-fail' : 'status-wait';
      return `<div class="record-card"><div class="record-head"><span class="record-badge">Deposit</span><span class="record-status ${stCls}">${this.esc(t.status)} ›</span></div><div class="record-grid-row"><span>Balance</span><strong class="amt-amber">${this.fmtINR(t.amount)}</strong></div><div class="record-grid-row"><span>Type</span><strong>${this.esc(t.channel || 'UPI-QR')}</strong></div><div class="record-grid-row"><span>Time</span><strong>${this.esc(this.formatTs(t.createdAt))}</strong></div></div>`;
    },

    renderWithdrawCard(t) {
      const isOk = /complete|paid|success/i.test(t.status);
      const stCls = isOk ? 'status-ok' : /fail|reject/i.test(t.status) ? 'status-fail' : 'status-wait';
      const feeAmt = Number(t.feeAmount ?? Number((t.amount || 0) * WITHDRAW_FEE_RATE).toFixed(2));
      const payAmt = Number(t.payoutAmount ?? Number((t.amount || 0) - feeAmt).toFixed(2));
      return `<div class="record-card"><div class="record-head"><span class="record-badge badge-withdraw">Withdraw</span><span class="record-status ${stCls}">${this.esc(t.status)}</span></div><div class="record-grid-row"><span>Requested</span><strong class="amt-amber">${this.fmtINR(t.amount)}</strong></div><div class="record-grid-row"><span>Fee (2%)</span><strong>${this.fmtINR(feeAmt)}</strong></div><div class="record-grid-row"><span>Payout</span><strong class="amt-green">${this.fmtINR(payAmt)}</strong></div><div class="record-grid-row"><span>Time</span><strong>${this.esc(this.formatTs(t.createdAt))}</strong></div></div>`;
    },

    renderDepositHistoryLists() {
      const deps = this.realTransactions.filter((t) => t.type === 'deposit');
      const inlineEl = document.getElementById('inlineDepositHistory');
      if (inlineEl) inlineEl.innerHTML = deps.length ? deps.slice(0, 3).map((t) => this.renderDepositCard(t)).join('') : '<div class="empty-no-data">No deposit records yet.</div>';
      const fullEl = document.getElementById('fullDepositHistoryList');
      if (fullEl) {
        const filtered = deps.filter((t) => this.depHistFilter === 'all' ? true : String(t.channel || '').toUpperCase().includes(this.depHistFilter.toUpperCase()));
        fullEl.innerHTML = filtered.length ? filtered.map((t) => this.renderDepositCard(t)).join('') : '<div class="empty-no-data">No deposit records found.</div>';
      }
    },

    renderWithdrawHistoryLists() {
      const wds = this.realTransactions.filter((t) => t.type === 'withdraw');
      const inlineEl = document.getElementById('inlineWithdrawHistory');
      if (inlineEl) inlineEl.innerHTML = wds.length ? wds.slice(0, 4).map((t) => this.renderWithdrawCard(t)).join('') : '<div class="empty-no-data">No withdrawal records yet.</div>';
      const fullEl = document.getElementById('fullWithdrawHistoryList');
      if (fullEl) {
        const statusFilter = document.getElementById('wdHistStatusSelect')?.value || 'all';
        const filtered = wds.filter((t) => (this.wdHistFilter === 'all' || String(t.channel || '').toUpperCase() === this.wdHistFilter) && (statusFilter === 'all' || String(t.status || '').toLowerCase() === statusFilter.toLowerCase()));
        fullEl.innerHTML = filtered.length ? filtered.map((t) => this.renderWithdrawCard(t)).join('') : '<div class="empty-no-data">No matching withdrawal records.</div>';
      }
    },

    renderGameHistoryView() {
      const list = document.getElementById('fullGameHistoryList');
      if (!list) return;
      const bets = window.Club19?.state?.user?.bets || [];
      list.innerHTML = bets.length ? bets.map((b) => `<div class="record-card"><div class="record-head"><span class="record-badge badge-game">${this.esc(b.game || 'Game')}</span><span class="record-status">${this.esc(b.status)}</span></div><div class="record-grid-row"><span>Bet</span><strong>${this.fmtINR(b.betAmount)}</strong></div></div>`).join('') : '<div class="empty-no-data">No rounds played yet.</div>';
    },

    renderTransactionHistoryView() {
      const list = document.getElementById('fullTransactionHistoryList');
      if (!list) return;
      list.innerHTML = this.realTransactions.length ? this.realTransactions.map((t) => `<div class="record-card"><div class="record-head"><span class="record-badge">${this.esc(t.type)}</span><span class="record-status">${this.esc(t.status)}</span></div><div class="record-grid-row"><span>Amount</span><strong>${this.fmtINR(t.amount)}</strong></div></div>`).join('') : '<div class="empty-no-data">No transactions recorded yet.</div>';
    },

    openGameHistoryModal() {
      const bets = window.Club19?.state?.user?.bets || [];
      const html = bets.length ? bets.map((b) => `<div>${this.esc(b.game)} - ${this.fmtINR(b.betAmount)}</div>`).join('') : '<p>No rounds played yet.</p>';
      window.Club19?.openModal?.('🎮 My Game History', html);
    }
  };

  window.WalletModule = WalletModule;
})();