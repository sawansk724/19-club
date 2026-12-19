const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
} catch (_) {}
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret';
const DEV_MONITOR_KEY = String(process.env.DEV_MONITOR_KEY || '').trim();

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
const roundSeedStore = new Map();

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

function normalizeCrashValue(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1.0) return null;
  return Number(n.toFixed(2));
}

function generateCrashPoint(mode = 'classic') {
  const r = crypto.randomInt(0, 10000) / 10000;
  const houseEdge = mode === 'turbo' ? 0.96 : 0.97;
  const raw = Math.max(1.0, houseEdge / Math.max(0.01, 1 - r));
  const cap = mode === 'turbo' ? 50 : 100;
  return Number(Math.min(raw, cap).toFixed(2));
}

function ensureDevRound(mode = 'classic') {
  const now = Date.now();
  if (!club19DevRound || !Array.isArray(club19DevRound.next5) || club19DevRound.next5.length !== 5) {
    const crashAt = generateCrashPoint(mode);
    const next5 = Array.from({ length: 5 }, () => generateCrashPoint(mode));
    club19DevRound = {
      roundId: `R-${now}`,
      phase: 'waiting',
      crashAt,
      waitEndsAt: now + 4200,
      next5,
      updatedAt: now
    };
  }
  return club19DevRound;
}

function hasPrivateDevAccess(req) {
  if (!DEV_MONITOR_KEY) return true;
  const providedKey = String(req.headers['x-dev-key'] || req.query?.key || '').trim();
  if (providedKey && providedKey === DEV_MONITOR_KEY) return true;

  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded?.role === 'admin';
  } catch (_) {
    return false;
  }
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

app.get('/favicon.ico', (_req, res) => res.status(204).end());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: '19° CLUB' });
});

app.post('/api/dev/round', (req, res) => {
  if (!hasPrivateDevAccess(req)) {
    return res.status(403).json({ ok: false, error: 'Private monitor access denied' });
  }

  const crashAt = normalizeCrashValue(req.body?.crashAt);
  if (crashAt === null) {
    return res.status(400).json({ ok: false, error: 'Invalid crashAt' });
  }

  const base = ensureDevRound('classic');
  const next5 = Array.isArray(req.body?.next5)
    ? req.body.next5.map(normalizeCrashValue).filter((v) => v !== null).slice(0, 5)
    : base.next5;

  const roundId = String(req.body?.roundId || base.roundId || `R-${Date.now()}`);
  const phase = ['waiting', 'flying', 'crashed'].includes(req.body?.phase) ? req.body.phase : 'waiting';
  const waitEndsAt = Number.isFinite(Number(req.body?.waitEndsAt))
    ? Number(req.body.waitEndsAt)
    : phase === 'waiting'
      ? Date.now() + 4200
      : 0;

  club19DevRound = {
    roundId,
    phase,
    crashAt,
    waitEndsAt,
    next5: next5.length === 5 ? next5 : base.next5,
    updatedAt: Date.now()
  };

  roundSeedStore.set(roundId, { crashPoint: crashAt, updatedAt: Date.now() });
  return res.json({ ok: true, devRound: club19DevRound });
});

app.get('/api/dev/round', (req, res) => {
  if (!hasPrivateDevAccess(req)) {
    return res.status(403).json({ ok: false, error: 'Private monitor access denied' });
  }
  return res.json({ ok: true, devRound: club19DevRound });
});

app.post('/api/game/crash-point', (req, res) => {
  const mode = req.body?.mode === 'turbo' ? 'turbo' : 'classic';
  const now = Date.now();
  const roundId = `R-${now}`;

  let crashPoint;
  let next5;

  if (club19DevRound && Array.isArray(club19DevRound.next5) && club19DevRound.next5.length === 5) {
    crashPoint = normalizeCrashValue(club19DevRound.next5[0]) ?? generateCrashPoint(mode);
    next5 = [...club19DevRound.next5.slice(1), generateCrashPoint(mode)];
  } else {
    crashPoint = generateCrashPoint(mode);
    next5 = Array.from({ length: 5 }, () => generateCrashPoint(mode));
  }

  club19DevRound = {
    roundId,
    phase: 'waiting',
    crashAt: crashPoint,
    waitEndsAt: now + 4200,
    next5,
    updatedAt: now
  };

  roundSeedStore.set(roundId, { crashPoint, updatedAt: now });
  if (roundSeedStore.size > 200) {
    const oldestKey = roundSeedStore.keys().next().value;
    roundSeedStore.delete(oldestKey);
  }

  return res.json({ ok: true, roundId, crashPoint, next5 });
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

async function handleDepositCreate(req, res) {
  try {
    const amount = Number(req.body.amount);
    const utr = String(req.body.utr || req.body.utr_number || '').replace(/\s+/g, '');

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid deposit amount' });
    }
    if (utr && !/^\d{12}$/.test(utr)) {
      return res.status(400).json({ error: 'Enter valid 12-digit UTR number' });
    }

    const row = {
      user_id: req.user.id,
      amount,
      status: 'pending'
    };
    if (utr) row.utr = utr;

    const { data, error } = await supabase
      .from('deposits')
      .insert([row])
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'This UTR has already been submitted' });
      }
      throw error;
    }

    return res.status(201).json({ message: 'Deposit submitted for verification', deposit: data });
  } catch (err) {
    console.error('[Wallet] Deposit error:', err.message || err);
    return res.status(500).json({ error: 'Deposit submission failed' });
  }
}

app.post('/api/deposit', requireAuth, walletLimiter, handleDepositCreate);
app.post('/api/deposits', requireAuth, walletLimiter, handleDepositCreate);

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