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
const UPI_WEBHOOK_SECRET = String(
  process.env.UPI_WEBHOOK_SECRET || process.env.SHORTCUT_WEBHOOK_SECRET || ''
).trim();
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[Server] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend/.env');
  process.exit(1);
}

const supabase = createClient(
  process.env.SUPABASE_URL.replace(/\/rest\/v1\/?$/, ''),
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

app.set('trust proxy', 1);

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.parse.failed' || err.status === 400)) {
    console.error('[BodyParser] Invalid JSON on', req.originalUrl, ':', err.message);
    return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  }
  return next(err);
});
app.use(express.static(path.join(__dirname, '../frontend')));

let club19DevRound = null;
const roundSeedStore = new Map();
const activeGameBets = new Map();

const WINGO_MODES = {
  30: { label: '30sec', seconds: 30 },
  60: { label: '1Min', seconds: 60 },
  180: { label: '3Min', seconds: 180 },
  300: { label: '5Min', seconds: 300 }
};
const wingoState = new Map();
const wingoBets = new Map();
const wingoSettlingLocks = new Set();

const BET_TTL_MS = 30 * 60 * 1000;
const WINGO_BET_TTL_MS = 60 * 60 * 1000;
const betCleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, bet] of activeGameBets.entries()) {
    if (now - Number(bet.createdAt || 0) > BET_TTL_MS) {
      activeGameBets.delete(id);
    }
  }
  for (const [id, bet] of wingoBets.entries()) {
    if (bet.status !== 'active' && now - Number(bet.settledAt || bet.createdAt || 0) > WINGO_BET_TTL_MS) {
      wingoBets.delete(id);
    }
  }
}, 5 * 60 * 1000);
if (typeof betCleanupTimer.unref === 'function') betCleanupTimer.unref();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, try again later.' }
});

const walletLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many wallet requests, slow down.' }
});

function timingSafeEqualStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeUtr(raw) {
  if (Array.isArray(raw)) raw = raw[0];
  return String(raw || '').replace(/\D/g, '').slice(0, 12);
}

function parseAmount(raw) {
  if (Array.isArray(raw)) raw = raw[0];
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw || '').replace(/[^0-9.]/g, '');
  if (!cleaned) return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function unwrapRpcResult(data) {
  return Array.isArray(data) ? (data[0] || null) : (data || null);
}

async function getActivePaymentSettings() {
  const { data, error } = await supabase
    .from('payment_settings')
    .select('upi_id, payee_name, fee_rate, is_active')
    .eq('id', 1)
    .maybeSingle();

  if (!error && data) {
    return {
      upi_id: String(data.upi_id || '').trim(),
      payee_name: String(data.payee_name || '19 Club').trim(),
      fee_rate: Number.isFinite(Number(data.fee_rate)) ? Number(data.fee_rate) : 0.02,
      is_active: data.is_active !== false
    };
  }

  return {
    upi_id: String(process.env.UPI_ID || '').trim(),
    payee_name: String(process.env.UPI_PAYEE_NAME || '19 Club').trim(),
    fee_rate: Number.isFinite(Number(process.env.DEPOSIT_FEE_RATE)) ? Number(process.env.DEPOSIT_FEE_RATE) : 0.02,
    is_active: true
  };
}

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

function getWingoPeriod(seconds, slot) {
  const d = new Date(slot * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  return `${ymd}${seconds}${String(slot % 100000).padStart(5, '0')}`;
}

function buildWingoResult(num) {
  const n = Number(num);
  const bigSmall = n >= 5 ? 'Big' : 'Small';
  const colors = n === 0 ? ['Green', 'Violet'] : n === 5 ? ['Red', 'Violet'] : (n % 2 === 0 ? ['Red'] : ['Green']);
  return { number: n, bigSmall, colors };
}

function computeWingoPayout(bet, result) {
  const amt = Number(bet.amount || 0);
  if (bet.pickType === 'number') {
    return Number(bet.pickValue) === result.number ? Number((amt * 9).toFixed(2)) : 0;
  }
  if (bet.pickType === 'size') {
    return bet.pickValue === result.bigSmall ? Number((amt * 1.96).toFixed(2)) : 0;
  }
  if (bet.pickType === 'color') {
    if (bet.pickValue === 'Violet') {
      return result.colors.includes('Violet') ? Number((amt * 4.5).toFixed(2)) : 0;
    }
    if (result.colors.includes(bet.pickValue)) {
      const mult = result.colors.includes('Violet') ? 1.5 : 1.96;
      return Number((amt * mult).toFixed(2));
    }
  }
  return 0;
}

async function settleWingoSlot(sec, slot, period, result) {
  const lockKey = `${sec}:${period}`;
  if (wingoSettlingLocks.has(lockKey)) return;
  wingoSettlingLocks.add(lockKey);
  try {
    const entry = wingoState.get(sec);
    if (!entry || entry.settledSlots.has(slot)) return;
    entry.settledSlots.add(slot);

    const betsToSettle = [...wingoBets.values()].filter(
      (b) => b.mode === sec && b.period === period && b.status === 'active'
    );

    for (const bet of betsToSettle) {
      if (bet.status !== 'active') continue;
      const winAmount = computeWingoPayout(bet, result);
      bet.status = winAmount > 0 ? 'won' : 'lost';
      bet.winAmount = winAmount;
      bet.result = result;
      bet.settledAt = Date.now();

      if (winAmount > 0) {
        try {
          await adjustUserBalance(bet.userId, winAmount);
        } catch (err) {
          console.error('[WinGo] Settlement credit failed for', bet.id, err.message);
        }
      }
    }
  } finally {
    wingoSettlingLocks.delete(lockKey);
  }
}

function ensureWingoMode(seconds = 30) {
  const sec = WINGO_MODES[seconds] ? seconds : 30;
  const nowSec = Math.floor(Date.now() / 1000);
  const slot = Math.floor(nowSec / sec);
  const period = getWingoPeriod(sec, slot);

  let entry = wingoState.get(sec);
  if (!entry) {
    const history = Array.from({ length: 120 }, (_, i) => {
      const s = slot - (i + 1);
      const num = crypto.randomInt(0, 10);
      return { period: getWingoPeriod(sec, s), ...buildWingoResult(num) };
    });
    entry = { currentPeriod: period, currentSlot: slot, history, settledSlots: new Set() };
    wingoState.set(sec, entry);
  }

  if (entry.currentPeriod !== period) {
    const prevSlot = entry.currentSlot;
    const prevPeriod = entry.currentPeriod;
    const prevNum = crypto.randomInt(0, 10);
    const prevResult = buildWingoResult(prevNum);

    entry.history.unshift({ period: prevPeriod, ...prevResult });
    if (entry.history.length > 500) entry.history.pop();
    entry.currentPeriod = period;
    entry.currentSlot = slot;

    settleWingoSlot(sec, prevSlot, prevPeriod, prevResult).catch((e) =>
      console.error('[WinGo] Settle error:', e.message)
    );
  }

  return { entry, sec, remaining: Math.max(1, (slot + 1) * sec - nowSec) };
}

function hasPrivateDevAccess(req) {
  if (!DEV_MONITOR_KEY) return true;
  const providedKey = String(req.headers['x-dev-key'] || req.query?.key || '').trim();
  if (providedKey && timingSafeEqualStr(providedKey, DEV_MONITOR_KEY)) return true;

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
    return next();
  } catch (_err) {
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
        if (!res.headersSent) return res.status(403).json({ error: 'Admin access required' });
        return;
      }
      return next();
    } catch (err) {
      console.error('[Admin] Role check error:', err.message);
      if (!res.headersSent) return res.status(500).json({ error: 'Server error' });
    }
  });
}

async function attachUserPhones(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
  if (!ids.length) return rows.map((r) => ({ ...r, phone: '—' }));
  const { data: users } = await supabase.from('users').select('id, phone').in('id', ids);
  const map = new Map((users || []).map((u) => [u.id, u.phone]));
  return rows.map((r) => ({ ...r, phone: r.users?.phone || map.get(r.user_id) || '—' }));
}

async function adjustUserBalance(userId, delta) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: user, error: uErr } = await supabase
      .from('users')
      .select('id, phone, role, balance')
      .eq('id', userId)
      .single();
    if (uErr || !user) throw new Error('User not found');

    const currentBal = Number(user.balance || 0);
    const nextBal = Number((currentBal + Number(delta)).toFixed(2));
    if (nextBal < 0) {
      const err = new Error('Insufficient wallet balance');
      err.status = 400;
      throw err;
    }

    const { data: updated, error: upErr } = await supabase
      .from('users')
      .update({ balance: nextBal })
      .eq('id', userId)
      .eq('balance', currentBal)
      .select('id, phone, role, balance')
      .maybeSingle();

    if (upErr) throw upErr;
    if (updated) return updated;
  }
  const err = new Error('Balance update conflict, please retry');
  err.status = 409;
  throw err;
}

async function tryAutoMatchDeposit({ deposit, utrLog }) {
  if (!deposit || !utrLog) return { matched: false };
  if (deposit.status === 'approved') return { matched: true, already_approved: true };
  if (deposit.status === 'rejected') return { matched: false, reason: 'rejected' };

  const settings = await getActivePaymentSettings();
  const expectedBase = Number(deposit.amount);
  const expectedWithFee = Number((expectedBase + Number((expectedBase * settings.fee_rate).toFixed(2))).toFixed(2));
  const paidAmount = Number(utrLog.amount);

  const amountMatches =
    Math.abs(expectedBase - paidAmount) <= 0.01 ||
    Math.abs(expectedWithFee - paidAmount) <= 0.01;

  if (!amountMatches) {
    await supabase
      .from('deposits')
      .update({ status: 'flagged' })
      .eq('id', deposit.id)
      .eq('status', 'pending');

    return { matched: false, flagged: true, expectedBase, expectedWithFee, paidAmount };
  }

  const { data: rpcData, error: rpcErr } = await supabase.rpc('approve_deposit_tx', {
    p_deposit_id: deposit.id,
    p_admin_id: null
  });
  if (rpcErr) throw rpcErr;

  await supabase
    .from('bank_utr_logs')
    .update({ matched_deposit_id: deposit.id })
    .eq('utr', utrLog.utr);

  return { matched: true, result: unwrapRpcResult(rpcData) };
}

app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: '19° CLUB' }));

// WinGo / Big-Small endpoints
app.get('/api/wingo/state', (req, res) => {
  const sec = Number(req.query.mode || 30);
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = 10;
  const { entry, remaining } = ensureWingoMode(sec);
  const totalPages = Math.max(1, Math.ceil(entry.history.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const rows = entry.history.slice((safePage - 1) * pageSize, safePage * pageSize);

  return res.json({
    ok: true,
    mode: sec,
    period: entry.currentPeriod,
    remaining,
    balls: entry.history.slice(0, 5).map((r) => r.number),
    history: rows,
    page: safePage,
    totalPages,
    chartHistory: entry.history.slice(0, 100)
  });
});

app.get('/api/wingo/my-bets', requireAuth, async (req, res) => {
  const mode = Number(req.query.mode || 30);
  ensureWingoMode(mode);
  const rows = [...wingoBets.values()]
    .filter((b) => b.userId === req.user.id && (!mode || b.mode === mode))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 40);

  let user = null;
  try {
    const { data } = await supabase.from('users').select('id, phone, role, balance').eq('id', req.user.id).single();
    user = formatUserPayload(data);
  } catch (_) {}

  return res.json({ ok: true, bets: rows, user });
});

app.post('/api/wingo/bet', requireAuth, async (req, res) => {
  try {
    const mode = Number(req.body?.mode || 30);
    const pickType = String(req.body?.pickType || '');
    const pickValue = String(req.body?.pickValue || '');
    const balanceUnit = Number(req.body?.balanceUnit || 1);
    const quantity = Math.max(1, Math.min(1000, Number(req.body?.quantity || 1)));

    if (!WINGO_MODES[mode]) return res.status(400).json({ error: 'Invalid WinGo mode' });
    if (!['color', 'number', 'size'].includes(pickType)) return res.status(400).json({ error: 'Invalid pick type' });
    if (![1, 10, 100, 1000].includes(balanceUnit)) return res.status(400).json({ error: 'Invalid balance unit' });

    const { entry, remaining } = ensureWingoMode(mode);
    if (remaining <= 5) {
      return res.status(409).json({ error: 'Betting closed for this period, wait for next round' });
    }

    const totalAmount = Number((balanceUnit * quantity).toFixed(2));
    const updatedUser = await adjustUserBalance(req.user.id, -totalAmount);

    const betId = `WG-${crypto.randomUUID()}`;
    const bet = {
      id: betId,
      userId: req.user.id,
      mode,
      period: entry.currentPeriod,
      pickType,
      pickValue,
      amount: totalAmount,
      winAmount: 0,
      status: 'active',
      createdAt: Date.now()
    };
    wingoBets.set(betId, bet);

    return res.status(201).json({ ok: true, bet, period: entry.currentPeriod, amount: totalAmount, user: formatUserPayload(updatedUser) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to place WinGo bet' });
  }
});

app.post('/api/dev/round', (req, res) => {
  if (!hasPrivateDevAccess(req)) return res.status(403).json({ ok: false, error: 'Private monitor access denied' });
  const crashAt = normalizeCrashValue(req.body?.crashAt);
  if (crashAt === null) return res.status(400).json({ ok: false, error: 'Invalid crashAt' });

  const base = ensureDevRound('classic');
  const next5 = Array.isArray(req.body?.next5)
    ? req.body.next5.map(normalizeCrashValue).filter((v) => v !== null).slice(0, 5)
    : base.next5;

  const roundId = String(req.body?.roundId || base.roundId || `R-${Date.now()}`);
  const phase = ['waiting', 'flying', 'crashed'].includes(req.body?.phase) ? req.body.phase : 'waiting';
  const waitEndsAt = Number.isFinite(Number(req.body?.waitEndsAt))
    ? Number(req.body.waitEndsAt)
    : phase === 'waiting' ? Date.now() + 4200 : 0;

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
  if (!hasPrivateDevAccess(req)) return res.status(403).json({ ok: false, error: 'Private monitor access denied' });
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

  club19DevRound = { roundId, phase: 'waiting', crashAt: crashPoint, waitEndsAt: now + 4200, next5, updatedAt: now };
  roundSeedStore.set(roundId, { crashPoint, mode, updatedAt: now });
  if (roundSeedStore.size > 200) roundSeedStore.delete(roundSeedStore.keys().next().value);
  return res.json({ ok: true, roundId, crashPoint, next5 });
});

// Aviator Bet / Cancel / Cashout / Loss endpoints
app.post('/api/game/bet', requireAuth, async (req, res) => {
  try {
    const amount = parseAmount(req.body?.amount);
    const game = String(req.body?.game || 'aviator');
    const mode = req.body?.mode === 'turbo' ? 'turbo' : 'classic';
    const deck = Number(req.body?.deck || 1);
    const roundId = String(req.body?.roundId || club19DevRound?.roundId || `R-${Date.now()}`);

    if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
      return res.status(400).json({ error: 'Invalid bet amount' });
    }

    const updatedUser = await adjustUserBalance(req.user.id, -amount);
    const betId = `BET-${crypto.randomUUID()}`;
    const bet = {
      id: betId,
      userId: req.user.id,
      game,
      mode,
      deck,
      roundId,
      amount: Number(amount.toFixed(2)),
      status: 'active',
      createdAt: Date.now()
    };
    activeGameBets.set(betId, bet);

    return res.json({ ok: true, bet, user: formatUserPayload(updatedUser) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to place bet' });
  }
});

app.post('/api/game/cancel-bet', requireAuth, async (req, res) => {
  try {
    const betId = String(req.body?.betId || '');
    const bet = activeGameBets.get(betId);
    if (!bet || bet.userId !== req.user.id || bet.status !== 'active') {
      return res.status(400).json({ error: 'Active bet not found' });
    }

    bet.status = 'cancelled';
    bet.settledAt = Date.now();
    const updatedUser = await adjustUserBalance(req.user.id, bet.amount);
    return res.json({ ok: true, bet, user: formatUserPayload(updatedUser) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to cancel bet' });
  }
});

app.post('/api/game/win', requireAuth, async (req, res) => {
  try {
    const betId = String(req.body?.betId || '');
    const multiplier = Number(req.body?.multiplier || 1);
    const bet = activeGameBets.get(betId);

    if (!bet || bet.userId !== req.user.id || bet.status !== 'active') {
      return res.status(400).json({ error: 'Active bet not found for cashout' });
    }
    if (!Number.isFinite(multiplier) || multiplier < 1.0) {
      return res.status(400).json({ error: 'Invalid multiplier' });
    }

    const winAmount = Number((bet.amount * multiplier).toFixed(2));
    bet.status = 'won';
    bet.multiplier = Number(multiplier.toFixed(2));
    bet.winAmount = winAmount;
    bet.settledAt = Date.now();

    const updatedUser = await adjustUserBalance(req.user.id, winAmount);
    return res.json({ ok: true, bet, winAmount, user: formatUserPayload(updatedUser) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Failed to credit cashout' });
  }
});

app.post('/api/game/loss', requireAuth, async (req, res) => {
  try {
    const betId = String(req.body?.betId || '');
    const bet = activeGameBets.get(betId);
    if (bet && bet.userId === req.user.id && bet.status === 'active') {
      bet.status = 'lost';
      bet.multiplier = Number(req.body?.multiplier || 1);
      bet.settledAt = Date.now();
    }
    return res.json({ ok: true });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to record loss' });
  }
});

app.get('/api/settings', async (_req, res) => {
  try {
    const { data, error } = await supabase.from('app_settings').select('upi_id, qr_note, updated_at').eq('id', 1).single();
    if (error) throw error;
    return res.json(data);
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load settings' });
  }
});

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const password = String(req.body.password || '');
    if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Valid 10-digit mobile number required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const password_hash = await bcrypt.hash(password, 10);
    const { data, error } = await supabase
      .from('users')
      .insert([{ phone, password_hash, role: 'user', balance: 0 }])
      .select('id, phone, role, balance')
      .single();

    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Phone number already registered' });
      throw error;
    }

    const token = jwt.sign({ id: data.id, phone: data.phone, role: data.role }, JWT_SECRET, { expiresIn: '7d' });
    return res.status(201).json({ token, user: formatUserPayload(data) });
  } catch (_err) {
    return res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const password = String(req.body.password || '');
    if (!/^\d{10}$/.test(phone)) return res.status(401).json({ error: 'Invalid phone or password' });

    const { data: user, error } = await supabase
      .from('users')
      .select('id, phone, password_hash, role, balance')
      .eq('phone', phone)
      .single();

    if (error || !user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid phone or password' });
    }

    const token = jwt.sign({ id: user.id, phone: user.phone, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    return res.json({ token, user: formatUserPayload({ id: user.id, phone: user.phone, role: user.role, balance: user.balance }) });
  } catch (_err) {
    return res.status(500).json({ error: 'Login failed' });
  }
});

app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase.from('users').select('id, phone, role, balance, created_at').eq('id', req.user.id).single();
    if (error) throw error;
    return res.json({ user: formatUserPayload(data) });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load profile' });
  }
});

app.get('/api/deposits/quote', requireAuth, async (req, res) => {
  try {
    const amount = Number(req.query.amount);
    if (!Number.isFinite(amount) || amount < 10 || amount > 100000) {
      return res.status(400).json({ error: 'Amount must be between 10 and 100000' });
    }
    const settings = await getActivePaymentSettings();
    if (!settings.is_active || !settings.upi_id) return res.status(503).json({ error: 'Deposits temporarily paused' });

    const credit = Number(amount.toFixed(2));
    const fee = Number((credit * settings.fee_rate).toFixed(2));
    const totalToPay = Number((credit + fee).toFixed(2));
    const upiUri = `upi://pay?pa=${encodeURIComponent(settings.upi_id)}&pn=${encodeURIComponent(settings.payee_name)}&am=${encodeURIComponent(totalToPay.toFixed(2))}&cu=INR`;

    return res.json({ credit, fee, totalToPay, feeRate: settings.fee_rate, upiId: settings.upi_id, payeeName: settings.payee_name, upiUri, expiresInSeconds: 900 });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to calculate deposit quote' });
  }
});

async function handleDepositCreate(req, res) {
  try {
    const amount = parseAmount(req.body.amount);
    const utr = normalizeUtr(req.body.utr || req.body.utr_number || '');
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Invalid deposit amount' });
    if (utr && !/^\d{12}$/.test(utr)) return res.status(400).json({ error: 'Enter valid 12-digit UTR number' });

    const row = { user_id: req.user.id, amount, status: 'pending' };
    if (utr) row.utr = utr;

    const { data, error } = await supabase.from('deposits').insert([row]).select('*').single();
    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'This UTR has already been submitted' });
      throw error;
    }

    if (utr) {
      const { data: utrLog } = await supabase.from('bank_utr_logs').select('utr, amount, matched_deposit_id').eq('utr', utr).maybeSingle();
      if (utrLog && !utrLog.matched_deposit_id) {
        const match = await tryAutoMatchDeposit({ deposit: data, utrLog });
        if (match.matched) {
          const { data: updatedUser } = await supabase.from('users').select('id, phone, role, balance').eq('id', req.user.id).single();
          return res.status(200).json({ message: 'Payment auto-verified and balance credited', autoApproved: true, deposit: { ...data, status: 'approved' }, user: formatUserPayload(updatedUser) });
        }
      }
    }

    return res.status(201).json({ message: 'Deposit submitted for verification', autoApproved: false, deposit: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Deposit submission failed' });
  }
}

app.post('/api/deposit', requireAuth, walletLimiter, handleDepositCreate);
app.post('/api/deposits', requireAuth, walletLimiter, handleDepositCreate);

app.get('/api/deposits/:id/status', requireAuth, async (req, res) => {
  try {
    const { data: dep, error } = await supabase.from('deposits').select('id, user_id, amount, utr, status, created_at, reviewed_at').eq('id', req.params.id).eq('user_id', req.user.id).maybeSingle();
    if (error) throw error;
    if (!dep) return res.status(404).json({ error: 'Deposit not found' });

    let user = null;
    if (dep.status === 'approved') {
      const { data: u } = await supabase.from('users').select('id, phone, role, balance').eq('id', req.user.id).single();
      user = formatUserPayload(u);
    }
    return res.json({ status: dep.status, deposit: dep, user });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to check deposit status' });
  }
});

async function handleShortcutUtrWebhook(req, res) {
  try {
    if (!UPI_WEBHOOK_SECRET) return res.status(503).json({ ok: false, error: 'Webhook secret not configured' });
    const incomingSecret = req.get('x-shortcut-secret') || req.get('x-webhook-secret') || '';
    if (!timingSafeEqualStr(incomingSecret, UPI_WEBHOOK_SECRET)) return res.status(401).json({ ok: false, error: 'Unauthorized webhook' });

    const body = {};
    if (req.body && typeof req.body === 'object') {
      for (const [k, v] of Object.entries(req.body)) body[String(k).trim().toLowerCase()] = v;
    }

    const rawText = String(body.message || body.sms || body.text || '');
    const rawUtr = body.utr ?? body.utr_number ?? (rawText.match(/\b\d{12}\b/)?.[0] || '');
    const rawAmount = body.amount ?? body.paid_amount ?? (rawText.match(/(?:rs\.?|inr|₹)\s*([0-9]+(?:\.[0-9]{1,2})?)/i)?.[1] || '');

    const utr = normalizeUtr(rawUtr);
    const paidAmount = parseAmount(rawAmount);
    if (!/^\d{12}$/.test(utr) || !Number.isFinite(paidAmount) || paidAmount <= 0) {
      return res.status(400).json({ ok: false, error: 'Invalid UTR or paid amount' });
    }

    await supabase.from('bank_utr_logs').upsert({ utr, amount: paidAmount, source: String(body.source || 'ios_shortcut') }, { onConflict: 'utr', ignoreDuplicates: true });
    const { data: utrLog } = await supabase.from('bank_utr_logs').select('utr, amount, matched_deposit_id').eq('utr', utr).maybeSingle();
    const { data: dep } = await supabase.from('deposits').select('id, user_id, amount, status, utr').eq('utr', utr).maybeSingle();

    if (!dep) return res.status(200).json({ ok: true, matched: false, message: 'UTR logged, waiting for matching deposit' });
    if (dep.status === 'approved') return res.status(200).json({ ok: true, matched: true, already_approved: true, depositId: dep.id });
    if (dep.status === 'rejected') return res.status(409).json({ ok: false, error: 'Deposit already rejected' });

    const match = await tryAutoMatchDeposit({ deposit: dep, utrLog: utrLog || { utr, amount: paidAmount, matched_deposit_id: null } });
    if (match.flagged) return res.status(409).json({ ok: false, error: 'Amount mismatch; marked as flagged', expectedBase: match.expectedBase, expectedWithFee: match.expectedWithFee, paidAmount });
    return res.status(200).json({ ok: true, matched: Boolean(match.matched), credited: Boolean(match.matched), depositId: dep.id, result: match.result || null });
  } catch (_err) {
    return res.status(500).json({ ok: false, error: 'Webhook processing failed' });
  }
}

app.post('/api/webhooks/utr', handleShortcutUtrWebhook);
app.post('/api/webhooks/upi-credit', handleShortcutUtrWebhook);

app.get('/api/payout-methods', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('user_payout_methods')
      .select('id, method_type, label, holder_name, phone, bank_name, account_number, ifsc_code, upi_id, is_default, created_at')
      .eq('user_id', req.user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;
    const methods = (data || []).map((m) => ({
      ...m,
      masked_account: m.account_number ? `${String(m.account_number).slice(0, 4)}****${String(m.account_number).slice(-3)}` : null
    }));
    return res.json({ methods });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load payout methods' });
  }
});

app.post('/api/payout-methods/bank', requireAuth, async (req, res) => {
  try {
    const bank_name = String(req.body?.bank_name || '').trim();
    const holder_name = String(req.body?.holder_name || '').trim();
    const account_number = String(req.body?.account_number || '').replace(/\D/g, '');
    const phone = normalizePhone(req.body?.phone);
    const ifsc_code = String(req.body?.ifsc_code || '').trim().toUpperCase();

    if (!bank_name || bank_name.length < 2) return res.status(400).json({ error: 'Please select a bank' });
    if (!holder_name || holder_name.length < 2) return res.status(400).json({ error: "Full recipient's name required" });
    if (!/^\d{9,18}$/.test(account_number)) return res.status(400).json({ error: 'Enter valid bank account number (9-18 digits)' });
    if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Enter valid 10-digit phone number' });
    if (!IFSC_REGEX.test(ifsc_code)) return res.status(400).json({ error: 'Enter valid 11-character IFSC code' });

    await supabase.from('user_payout_methods').update({ is_default: false }).eq('user_id', req.user.id);

    const { data, error } = await supabase
      .from('user_payout_methods')
      .insert([{
        user_id: req.user.id, method_type: 'bank', label: `${bank_name} (${account_number.slice(-3)})`,
        holder_name, phone, bank_name, account_number, ifsc_code, is_default: true
      }])
      .select('id, method_type, label, holder_name, phone, bank_name, account_number, ifsc_code, is_default, created_at')
      .single();

    if (error) throw error;
    return res.status(201).json({ ok: true, method: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to save bank account' });
  }
});

app.post('/api/payout-methods/upi', requireAuth, async (req, res) => {
  try {
    const holder_name = String(req.body?.holder_name || '').trim();
    const phone = normalizePhone(req.body?.phone);
    const upi_id = String(req.body?.upi_id || '').trim().toLowerCase();
    const confirm_upi_id = String(req.body?.confirm_upi_id ?? upi_id).trim().toLowerCase();

    if (!holder_name || holder_name.length < 2) return res.status(400).json({ error: 'UPI name is required' });
    if (!/^\d{10}$/.test(phone)) return res.status(400).json({ error: 'Enter valid 10-digit phone number' });
    if (!UPI_REGEX.test(upi_id)) return res.status(400).json({ error: 'Enter valid UPI ID (e.g. name@ybl)' });
    if (upi_id !== confirm_upi_id) return res.status(400).json({ error: 'UPI ID and Confirm UPI ID do not match' });

    await supabase.from('user_payout_methods').update({ is_default: false }).eq('user_id', req.user.id);

    const { data, error } = await supabase
      .from('user_payout_methods')
      .insert([{
        user_id: req.user.id, method_type: 'upi', label: upi_id,
        holder_name, phone, upi_id, is_default: true
      }])
      .select('id, method_type, label, holder_name, phone, upi_id, is_default, created_at')
      .single();

    if (error) throw error;
    return res.status(201).json({ ok: true, method: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to save UPI ID' });
  }
});

app.delete('/api/payout-methods/:id', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase.from('user_payout_methods').delete().eq('id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    return res.json({ ok: true });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to delete payout method' });
  }
});

app.post('/api/withdrawals', requireAuth, walletLimiter, async (req, res) => {
  try {
    const rawAmt = parseAmount(req.body.amount);
    const amount = Number.isFinite(rawAmt) ? Number(rawAmt.toFixed(2)) : NaN;
    let payout_upi = String(req.body.payout_upi || '').trim().toLowerCase();
    const payout_method_id = String(req.body.payout_method_id || '').trim();

    if (!Number.isFinite(amount) || amount < 50 || amount > 100000) {
      return res.status(400).json({ error: 'Withdrawal amount must be between ₹50 and ₹1,00,000' });
    }

    if (payout_method_id) {
      const { data: pm } = await supabase
        .from('user_payout_methods')
        .select('method_type, upi_id, bank_name, account_number, ifsc_code')
        .eq('id', payout_method_id)
        .eq('user_id', req.user.id)
        .maybeSingle();

      if (!pm) return res.status(400).json({ error: 'Selected payout method not found' });
      payout_upi = pm.method_type === 'upi'
        ? String(pm.upi_id || '').trim().toLowerCase()
        : `${pm.bank_name}:${pm.account_number}:${pm.ifsc_code}`;
    }

    if (!payout_upi) return res.status(400).json({ error: 'Select or enter a valid payout UPI/Bank' });

    const { data: existingPending, error: pendErr } = await supabase
      .from('withdrawals').select('id').eq('user_id', req.user.id).eq('status', 'pending').limit(1);
    if (pendErr) throw pendErr;
    if (existingPending && existingPending.length > 0) {
      return res.status(409).json({ error: 'You already have a pending withdrawal request' });
    }

    const { data, error } = await supabase.rpc('request_withdrawal_tx', {
      p_user_id: req.user.id, p_amount: amount, p_payout_upi: payout_upi
    });

    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('INSUFFICIENT_BALANCE')) return res.status(400).json({ error: 'Insufficient wallet balance' });
      if (msg.includes('INVALID_AMOUNT')) return res.status(400).json({ error: 'Invalid withdrawal amount' });
      throw error;
    }

    const row = unwrapRpcResult(data);
    const feeAmount = Number(row?.fee_amount ?? (amount * 0.02).toFixed(2));
    const payoutAmount = Number(row?.payout_amount ?? (amount - feeAmount).toFixed(2));

    return res.status(201).json({
      message: 'Withdrawal request submitted and balance locked',
      withdrawal_id: row?.withdrawal_id || null,
      remaining_balance: row?.remaining_balance ?? null,
      requested_amount: amount,
      fee_amount: feeAmount,
      payout_amount: payoutAmount
    });
  } catch (_err) {
    return res.status(500).json({ error: 'Withdrawal request failed' });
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
    return res.json({ deposits: deps.data, withdrawals: wds.data });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load history' });
  }
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const upi_id = String(req.body.upi_id || '').trim();
    const qr_note = String(req.body.qr_note || '').trim();
    const { data, error } = await supabase.from('app_settings').update({ upi_id, qr_note, updated_at: new Date().toISOString() }).eq('id', 1).select('*').single();
    if (error) throw error;
    return res.json({ message: 'Settings updated', settings: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to update settings' });
  }
});

app.get('/api/admin/payment-settings', requireAdmin, async (_req, res) => {
  try {
    return res.json({ settings: await getActivePaymentSettings() });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to fetch payment settings' });
  }
});

app.post('/api/admin/payment-settings', requireAdmin, async (req, res) => {
  try {
    const upi_id = String(req.body?.upi_id || '').trim();
    const payee_name = String(req.body?.payee_name || '19 Club').trim();
    const fee_rate = Number(req.body?.fee_rate ?? 0.02);
    const is_active = req.body?.is_active !== false;

    if (!UPI_REGEX.test(upi_id)) return res.status(400).json({ error: 'Valid UPI ID required (e.g. name@bank)' });
    if (!Number.isFinite(fee_rate) || fee_rate < 0 || fee_rate > 0.15) return res.status(400).json({ error: 'Fee rate must be between 0 and 0.15' });

    const { data, error } = await supabase
      .from('payment_settings')
      .upsert({ id: 1, upi_id, payee_name, fee_rate, is_active, updated_at: new Date().toISOString() })
      .select('upi_id, payee_name, fee_rate, is_active, updated_at').single();
    if (error) throw error;
    return res.json({ ok: true, message: 'Payment account updated', settings: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to update payment settings' });
  }
});

app.get('/api/admin/deposits', requireAdmin, async (req, res) => {
  try {
    const status = String(req.query.status || 'pending');
    let query = supabase.from('deposits').select('*').order('created_at', { ascending: false }).limit(200);
    if (status !== 'all') query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    return res.json({ deposits: await attachUserPhones(data || []) });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load deposits' });
  }
});

app.post('/api/admin/deposits/:id/approve', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.rpc('approve_deposit_tx', { p_deposit_id: req.params.id, p_admin_id: req.user.id });
    if (error) return res.status(400).json({ error: error.message });
    return res.json({ message: 'Deposit approved', result: unwrapRpcResult(data) });
  } catch (_err) {
    return res.status(500).json({ error: 'Approval failed' });
  }
});

app.post('/api/admin/deposits/:id/reject', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.from('deposits').update({ status: 'rejected', reviewed_by: req.user.id, reviewed_at: new Date().toISOString() }).eq('id', req.params.id).eq('status', 'pending').select('*').single();
    if (error || !data) return res.status(400).json({ error: 'Deposit not found or already reviewed' });
    return res.json({ message: 'Deposit rejected', deposit: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Reject failed' });
  }
});

app.get('/api/admin/withdrawals', requireAdmin, async (req, res) => {
  try {
    const status = String(req.query.status || 'pending');
    let query = supabase.from('withdrawals').select('*').order('created_at', { ascending: false }).limit(200);
    if (status !== 'all') query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    return res.json({ withdrawals: await attachUserPhones(data || []) });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load withdrawals' });
  }
});

app.post('/api/admin/withdrawals/:id/paid', requireAdmin, async (req, res) => {
  try {
    const payoutUtr = normalizeUtr(req.body?.payout_utr || req.body?.utr || '');
    const adminNote = String(req.body?.note || '').trim().slice(0, 200);
    const updatePayload = { status: 'paid', reviewed_by: req.user.id, reviewed_at: new Date().toISOString() };
    if (payoutUtr) updatePayload.payout_utr = payoutUtr;
    if (adminNote) updatePayload.admin_note = adminNote;

    const { data, error } = await supabase.from('withdrawals').update(updatePayload).eq('id', req.params.id).eq('status', 'pending').select('*').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(409).json({ error: 'Withdrawal already processed or not found' });
    return res.json({ message: 'Withdrawal marked as paid', withdrawal: data });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to mark paid' });
  }
});

app.post('/api/admin/withdrawals/:id/reject', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase.rpc('reject_withdrawal_tx', { p_withdrawal_id: req.params.id, p_admin_id: req.user.id });
    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('ALREADY_REVIEWED')) return res.status(409).json({ error: 'Withdrawal already reviewed' });
      if (msg.includes('NOT_FOUND')) return res.status(404).json({ error: 'Withdrawal not found' });
      throw error;
    }
    return res.json({ message: 'Withdrawal rejected and refunded', result: unwrapRpcResult(data) });
  } catch (_err) {
    return res.status(500).json({ error: 'Reject/refund failed' });
  }
});

app.get('/api/admin/utr-logs', requireAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('bank_utr_logs').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return res.json({ logs: data || [] });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load UTR logs' });
  }
});

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  try {
    const { data, error } = await supabase.from('users').select('id, phone, role, balance, created_at').order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return res.json({ users: data || [] });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to load users' });
  }
});

app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, '../frontend/admin.html')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Server] 19° CLUB running at http://localhost:${PORT}`);
});