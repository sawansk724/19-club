(function () {
  const BANKS = [
    'State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Punjab National Bank',
    'Bank of Baroda', 'Canara Bank', 'Union Bank of India', 'Axis Bank',
    'Kotak Mahindra Bank', 'Bank of India', 'Indian Bank', 'Yes Bank', 'IDBI Bank'
  ];

  let savedPayoutMethods = [];
  let selectedPayoutMethodId = null;

  function getAuthToken() {
    return localStorage.getItem('club19_token') || localStorage.getItem('token') || '';
  }

  function ensureModal() {
    if (document.getElementById('bindModal')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div id="bindModal" style="display:none; position:fixed; inset:0; z-index:9999; background:rgba(0,0,0,0.65); align-items:center; justify-content:center; padding:12px;">
        <div style="width:100%; max-width:420px; background:#fff; color:#1c1917; border-radius:16px; overflow:hidden; font-family:system-ui,sans-serif;">
          <div style="display:flex; align-items:center; justify-content:space-between; padding:14px 16px; border-bottom:1px solid #f1f5f9;">
            <strong id="bindModalTitle">Add a bank account number</strong>
            <button type="button" id="bindCloseBtn" style="border:none; background:none; font-size:20px; cursor:pointer;">×</button>
          </div>
          <form id="bankBindForm" style="padding:16px; display:none;">
            <label style="font-size:12px; color:#64748b;">Choose a bank</label>
            <input id="bankSearchInput" placeholder="Search bank (SBI, HDFC, PNB)..." style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0;" />
            <select id="bankSelect" required style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:10px;"></select>
            <label style="font-size:12px; color:#64748b;">Full recipient's name</label>
            <input id="bankHolder" required placeholder="SAWAN" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 10px;" />
            <label style="font-size:12px; color:#64748b;">Bank account number</label>
            <input id="bankAccNo" required inputmode="numeric" placeholder="Enter 9-18 digit account number" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 10px;" />
            <label style="font-size:12px; color:#64748b;">Phone number</label>
            <input id="bankPhone" required inputmode="tel" placeholder="10-digit mobile number" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 10px;" />
            <label style="font-size:12px; color:#64748b;">IFSC code</label>
            <input id="bankIfsc" required maxlength="11" placeholder="e.g. SBIN0050095" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 14px; text-transform:uppercase;" />
            <button type="submit" style="width:100%; padding:12px; border:none; border-radius:999px; background:linear-gradient(90deg,#fb7185,#e11d48); color:#fff; font-weight:700; cursor:pointer;">Save</button>
          </form>
          <form id="upiBindForm" style="padding:16px; display:none;">
            <label style="font-size:12px; color:#64748b;">UPI Name</label>
            <input id="upiHolder" required placeholder="SAWAN" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 10px;" />
            <label style="font-size:12px; color:#64748b;">Phone number</label>
            <input id="upiPhone" required inputmode="tel" placeholder="10-digit mobile number" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 10px;" />
            <label style="font-size:12px; color:#64748b;">UPI ID</label>
            <input id="upiIdInput" required placeholder="name@ybl" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 10px;" />
            <label style="font-size:12px; color:#64748b;">Confirm UPI ID</label>
            <input id="upiConfirmInput" required placeholder="Re-enter UPI ID" style="width:100%; padding:10px; border:1px solid #e2e8f0; border-radius:10px; margin:6px 0 14px;" />
            <button type="submit" style="width:100%; padding:12px; border:none; border-radius:999px; background:linear-gradient(90deg,#fb7185,#e11d48); color:#fff; font-weight:700; cursor:pointer;">Save</button>
          </form>
        </div>
      </div>`;
    document.body.appendChild(wrap.firstElementChild);

    document.getElementById('bindCloseBtn').addEventListener('click', window.closeBindModal);
    document.getElementById('bankSearchInput').addEventListener('input', (e) => populateBanks(e.target.value));
    document.getElementById('bankBindForm').addEventListener('submit', submitBank);
    document.getElementById('upiBindForm').addEventListener('submit', submitUpi);
  }

  function populateBanks(filter = '') {
    const q = filter.trim().toLowerCase();
    const sel = document.getElementById('bankSelect');
    const list = BANKS.filter((b) => !q || b.toLowerCase().includes(q));
    sel.innerHTML = list.map((b) => `<option value="${b}">${b}</option>`).join('');
  }

  window.openBindModal = function (type = 'bank') {
    ensureModal();
    populateBanks('');
    document.getElementById('bindModal').style.display = 'flex';
    document.getElementById('bindModalTitle').textContent = type === 'upi' ? 'Add UPI ID' : 'Add a bank account number';
    document.getElementById('bankBindForm').style.display = type === 'bank' ? 'block' : 'none';
    document.getElementById('upiBindForm').style.display = type === 'upi' ? 'block' : 'none';
  };

  window.closeBindModal = function () {
    const m = document.getElementById('bindModal');
    if (m) m.style.display = 'none';
  };

  window.loadPayoutMethods = async function () {
    const token = getAuthToken();
    if (!token) return [];
    const res = await fetch('/api/payout-methods', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load payout methods');
    savedPayoutMethods = data.methods || [];
    const def = savedPayoutMethods.find((m) => m.is_default) || savedPayoutMethods[0];
    selectedPayoutMethodId = def ? def.id : null;
    window.dispatchEvent(
      new CustomEvent('payoutMethodsUpdated', {
        detail: { methods: savedPayoutMethods, selectedId: selectedPayoutMethodId }
      })
    );
    return savedPayoutMethods;
  };

  window.getSelectedPayoutMethodId = () => selectedPayoutMethodId;

  async function submitBank(e) {
    e.preventDefault();
    const token = getAuthToken();
    if (!token) return alert('Please login first');
    const res = await fetch('/api/payout-methods/bank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        bank_name: document.getElementById('bankSelect').value,
        holder_name: document.getElementById('bankHolder').value.trim(),
        account_number: document.getElementById('bankAccNo').value.trim(),
        phone: document.getElementById('bankPhone').value.trim(),
        ifsc_code: document.getElementById('bankIfsc').value.trim().toUpperCase()
      })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to save bank account');
    selectedPayoutMethodId = data.method.id;
    await window.loadPayoutMethods();
    window.closeBindModal();
    alert('Bank account saved');
  }

  async function submitUpi(e) {
    e.preventDefault();
    const token = getAuthToken();
    if (!token) return alert('Please login first');
    const res = await fetch('/api/payout-methods/upi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        holder_name: document.getElementById('upiHolder').value.trim(),
        phone: document.getElementById('upiPhone').value.trim(),
        upi_id: document.getElementById('upiIdInput').value.trim().toLowerCase(),
        confirm_upi_id: document.getElementById('upiConfirmInput').value.trim().toLowerCase()
      })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to save UPI ID');
    selectedPayoutMethodId = data.method.id;
    await window.loadPayoutMethods();
    window.closeBindModal();
    alert('UPI ID saved');
  }
})();