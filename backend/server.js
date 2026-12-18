const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
} catch (_) {}
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret';

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[Server] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend/.env');
  process.exit(1);
}

const supabase = createClient(
  process.env.SUPABASE_URL.replace(/\/rest\/v1\/?$/, ''),
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

let club19DevRound = null;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many requests, try again later.' }
});

const walletLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: { error: 'Too many wallet requests, slow down.' }
});

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function formatUserPayload(user) {
  if (!user) return null;
  const uid = String(user.id || '').replace(/-/g, '').slice(-7) || '5006779';
  return {
    ...user,
    uid,
    username: user.username || `MEMBER_${String(user.phone || '').slice(-4) || uid}`
  };
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Login required' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, role')
        .eq('id', req.user.id)
        .single();

      if (error || !data || data.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
      }
      next();
    } catch (err) {
      console.error('[Admin] Role check error:', err.message);
      return res.status(500).json({ error: 'Server error' });
    }
  });
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: '19° CLUB' });
});

app.post('/api/dev/round', (req, res) => {
  const crashAt = Number(req.body?.crashAt);
  if (!Number.isFinite(crashAt) || crashAt < 1) {
    return res.status(400).json({ ok: false, error: 'Invalid crashAt' });
  }

  const next5 = Array.isArray(req.body?.next5)
    ? req.body.next5
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v) && v >= 1)
        .slice(0, 5)
        .map((v) => Number(v.toFixed(2)))
    : [];

  club19DevRound = {
    roundId: String(req.body?.roundId || 'LIVE'),
    phase: ['waiting', 'flying', 'crashed'].includes(req.body?.phase) ? req.body.phase : 'waiting',
    crashAt: Number(crashAt.toFixed(2)),
    waitEndsAt: Number.isFinite(Number(req.body?.waitEndsAt)) ? Number(req.body.waitEndsAt) : 0,
    next5,
    updatedAt: Date.now()
  };

  return res.json({ ok: true, devRound: club19DevRound });
});

app.get('/api/dev/round', (_req, res) => {
  return res.json({ ok: true, devRound: club19DevRound });
});

app.get('/api/settings', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('upi_id, qr_note, updated_at')
      .eq('id', 1)
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error('[Settings] Fetch error:', err.message || err);
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const password = String(req.body.password || '');

    if (!/^\d{10}$/.test(phone)) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const { data, error } = await supabase
      .from('users')
      .insert([{ phone, password_hash, role: 'user', balance: 0 }])
      .select('id, phone, role, balance')
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'Phone number already registered' });
      }
      throw error;
    }

    const token = jwt.sign({ id: data.id, phone: data.phone, role: data.role }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: formatUserPayload(data) });
  } catch (err) {
    console.error('[Auth] Register error:', err.message || err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const password = String(req.body.password || '');

    if (!/^\d{10}$/.test(phone)) {
      return res.status(401).json({ error: 'Invalid phone or password' });
    }

    const { data: user, error } = await supabase
      .from('users')
      .select('id, phone, password_hash, role, balance')
      .eq('phone', phone)
      .single();

    if (error || !user) {
      return res.status(401).json({ error: 'Invalid phone or password' });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid phone or password' });
    }

    const token = jwt.sign({ id: user.id, phone: user.phone, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      token,
      user: formatUserPayload({ id: user.id, phone: user.phone, role: user.role, balance: user.balance })
    });
  } catch (err) {
    console.error('[Auth] Login error:', err.message || err);
    res.status(500).json({ error: 'Login failed' });
  }
});

app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('id, phone, role, balance, created_at')
      .eq('id', req.user.id)
      .single();

    if (error) throw error;
    res.json({ user: formatUserPayload(data) });
  } catch (err) {
    console.error('[Auth] /me error:', err.message || err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

app.post('/api/deposits', requireAuth, walletLimiter, async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const utr = String(req.body.utr || '').replace(/\s+/g, '');

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid deposit amount' });
    }
    if (!/^\d{12}$/.test(utr)) {
      return res.status(400).json({ error: 'Enter valid 12-digit UTR number' });
    }

    const { data, error } = await supabase
      .from('deposits')
      .insert([{ user_id: req.user.id, amount, utr, status: 'pending' }])
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'This UTR has already been submitted' });
      }
      throw error;
    }

    res.status(201).json({ message: 'Deposit submitted for verification', deposit: data });
  } catch (err) {
    console.error('[Wallet] Deposit error:', err.message || err);
    res.status(500).json({ error: 'Deposit submission failed' });
  }
});

app.post('/api/withdrawals', requireAuth, walletLimiter, async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const payout_upi = String(req.body.payout_upi || '').trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid withdrawal amount' });
    }
    if (!payout_upi.includes('@')) {
      return res.status(400).json({ error: 'Enter a valid UPI ID' });
    }

    const { data, error } = await supabase.rpc('request_withdrawal_tx', {
      p_user_id: req.user.id,
      p_amount: amount,
      p_payout_upi: payout_upi
    });

    if (error) {
      if (error.message.includes('INSUFFICIENT_BALANCE')) {
        return res.status(400).json({ error: 'Insufficient wallet balance' });
      }
      throw error;
    }

    res.status(201).json({ message: 'Withdrawal request submitted', result: data[0] });
  } catch (err) {
    console.error('[Wallet] Withdrawal error:', err.message || err);
    res.status(500).json({ error: 'Withdrawal request failed' });
  }
});

app.get('/api/wallet/history', requireAuth, async (req, res) => {
  try {
    const [deps, wds] = await Promise.all([
      supabase.from('deposits').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('withdrawals').select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(50)
    ]);

    if (deps.error) throw deps.error;
    if (wds.error) throw wds.error;

    res.json({ deposits: deps.data, withdrawals: wds.data });
  } catch (err) {
    console.error('[Wallet] History error:', err.message || err);
    res.status(500).json({ error: 'Failed to load history' });
  }
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const upi_id = String(req.body.upi_id || '').trim();
    const qr_note = String(req.body.qr_note || '').trim();

    const { data, error } = await supabase
      .from('app_settings')
      .update({ upi_id, qr_note, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select('*')
      .single();

    if (error) throw error;
    res.json({ message: 'Settings updated', settings: data });
  } catch (err) {
    console.error('[Admin] Settings update error:', err.message || err);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

app.get('/api/admin/deposits', requireAdmin, async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    const { data, error } = await supabase
      .from('deposits')
      .select('*, users(phone)')
      .eq('status', status)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ deposits: data });
  } catch (err) {
    console.error('[Admin] List deposits error:', err.message || err);
    res.status(500).json({ error: 'Failed to load deposits' });
  }
});

app.post('/api/admin/deposits/:id/approve', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.rpc('approve_deposit_tx', {
      p_deposit_id: req.params.id,
      p_admin_id: req.user.id
    });

    if (error) {
      if (error.message.includes('ALREADY_REVIEWED') || error.message.includes('NOT_FOUND')) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    res.json({ message: 'Deposit approved', result: data[0] });
  } catch (err) {
    console.error('[Admin] Approve deposit error:', err.message || err);
    res.status(500).json({ error: 'Approval failed' });
  }
});

app.post('/api/admin/deposits/:id/reject', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('deposits')
      .update({ status: 'rejected', reviewed_by: req.user.id, reviewed_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('status', 'pending')
      .select('*')
      .single();

    if (error || !data) {
      return res.status(400).json({ error: 'Deposit not found or already reviewed' });
    }
    res.json({ message: 'Deposit rejected', deposit: data });
  } catch (err) {
    console.error('[Admin] Reject deposit error:', err.message || err);
    res.status(500).json({ error: 'Reject failed' });
  }
});

app.get('/api/admin/withdrawals', requireAdmin, async (req, res) => {
  try {
    const status = req.query.status || 'pending';
    const { data, error } = await supabase
      .from('withdrawals')
      .select('*, users(phone)')
      .eq('status', status)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ withdrawals: data });
  } catch (err) {
    console.error('[Admin] List withdrawals error:', err.message || err);
    res.status(500).json({ error: 'Failed to load withdrawals' });
  }
});

app.post('/api/admin/withdrawals/:id/paid', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('withdrawals')
      .update({ status: 'paid', reviewed_by: req.user.id, reviewed_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('status', 'pending')
      .select('*')
      .single();

    if (error || !data) {
      return res.status(400).json({ error: 'Withdrawal not found or already reviewed' });
    }
    res.json({ message: 'Withdrawal marked as paid', withdrawal: data });
  } catch (err) {
    console.error('[Admin] Mark paid error:', err.message || err);
    res.status(500).json({ error: 'Failed to mark paid' });
  }
});

app.post('/api/admin/withdrawals/:id/reject', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.rpc('reject_withdrawal_tx', {
      p_withdrawal_id: req.params.id,
      p_admin_id: req.user.id
    });

    if (error) {
      if (error.message.includes('ALREADY_REVIEWED') || error.message.includes('NOT_FOUND')) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }

    res.json({ message: 'Withdrawal rejected and refunded', result: data[0] });
  } catch (err) {
    console.error('[Admin] Reject withdrawal error:', err.message || err);
    res.status(500).json({ error: 'Reject/refund failed' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Server] 19° CLUB running at http://localhost:${PORT}`);
});