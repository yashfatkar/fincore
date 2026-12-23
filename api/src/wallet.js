import { Router } from 'express';
import { createHash } from 'node:crypto';
import { requireUser } from './auth.js';
import { verifyPassword } from './security.js';

const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
const safe = (fn) => (req, res, next) => fn(req, res).catch(next);

export function validAmount(a) {
  return typeof a === 'string' && /^\d{1,7}(\.\d{1,2})?$/.test(a) && Number(a) > 0;
}

const BALANCE = `SELECT COALESCE(SUM(CASE WHEN direction='credit' THEN amount ELSE -amount END),0)::numeric(18,2) AS b
  FROM ledger_entries WHERE account_id = $1`;

async function walletId(c, userId) {
  const { rows } = await c.query(`SELECT id FROM accounts WHERE user_id=$1 AND type='wallet'`, [userId]);
  if (!rows[0]) throw fail(404, 'wallet not found');
  return rows[0].id;
}

// One database transaction: everything is saved, or nothing is
async function post(db, userId, key, payload, work) {
  const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const made = await c.query(`INSERT INTO transactions (created_by, idempotency_key, request_hash)
      VALUES ($1,$2,$3) ON CONFLICT (created_by, idempotency_key) DO NOTHING RETURNING id`, [userId, key, hash]);
    if (!made.rows[0]) {
      const old = await c.query('SELECT id, request_hash FROM transactions WHERE created_by=$1 AND idempotency_key=$2', [userId, key]);
      if (old.rows[0].request_hash !== hash) throw fail(409, 'key already used for a different request');
      await c.query('ROLLBACK');
      return { transactionId: old.rows[0].id, repeated: true };
    }
    const id = made.rows[0].id;
    const { from, to, amount } = await work(c);
    await c.query(`INSERT INTO ledger_entries (transaction_id, account_id, currency, direction, amount)
      VALUES ($1,$2,'INR','debit',$4), ($1,$3,'INR','credit',$4)`, [id, from, to, amount]);
    await c.query(`UPDATE transactions SET status='posted' WHERE id=$1`, [id]);
    await c.query('INSERT INTO audit_log (actor_id, action, details) VALUES ($1,$2,$3)',
      [userId, payload.type, { transactionId: id }]);
    await c.query('COMMIT');
    return { transactionId: id, repeated: false };
  } catch (err) {
    await c.query('ROLLBACK');
    throw err;
  } finally {
    c.release();
  }
}

function readKey(req) {
  const key = req.get('idempotency-key');
  if (!key || key.length > 100) throw fail(400, 'Idempotency-Key header required');
  return key;
}

export function walletRoutes(db) {
  const router = Router();
  router.use(requireUser(db, 'customer'));

  router.post('/', safe(async (req, res) => {
    await db.query(`INSERT INTO accounts (user_id, type) VALUES ($1,'wallet')
      ON CONFLICT (user_id, currency) WHERE type='wallet' DO NOTHING`, [req.user.id]);
    res.status(201).json({ walletId: await walletId(db, req.user.id) });
  }));

  router.get('/', safe(async (req, res) => {
    const id = await walletId(db, req.user.id);
    const { rows } = await db.query(BALANCE, [id]);
    res.json({ balance: rows[0].b, currency: 'INR', simulated: true });
  }));

  router.get('/history', safe(async (req, res) => {
    const id = await walletId(db, req.user.id);
    const { rows } = await db.query(`SELECT e.id, e.transaction_id, e.direction, e.amount, e.created_at, t.status
      FROM ledger_entries e JOIN transactions t ON t.id = e.transaction_id
      WHERE e.account_id = $1 ORDER BY e.id DESC LIMIT 20`, [id]);
    res.json(rows);
  }));

  router.post('/deposit', safe(async (req, res) => {
    const amount = req.body?.amount;
    if (!validAmount(amount)) throw fail(400, 'amount must be text like "100.50"');
    res.json(await post(db, req.user.id, readKey(req), { type: 'deposit', amount }, async (c) => {
      const system = await c.query(`SELECT id FROM accounts WHERE type='system' LIMIT 1`);
      return { from: system.rows[0].id, to: await walletId(c, req.user.id), amount };
    }));
  }));

  router.post('/transfer', safe(async (req, res) => {
    const { toEmail, amount, password } = req.body ?? {};
    if (!validAmount(amount) || typeof toEmail !== 'string') throw fail(400, 'toEmail and amount required');
    // Ask for the password again for large transfers
    if (Number(amount) > 10000) {
      const u = await db.query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
      if (typeof password !== 'string' || !(await verifyPassword(password, u.rows[0].password_hash)))
        throw fail(403, 'password confirmation required');
    }
    const email = toEmail.toLowerCase();
    res.json(await post(db, req.user.id, readKey(req), { type: 'transfer', email, amount }, async (c) => {
      const from = await walletId(c, req.user.id);
      const target = await c.query(`SELECT a.id FROM accounts a JOIN users u ON u.id=a.user_id
        WHERE u.email=$1 AND a.type='wallet'`, [email]);
      const to = target.rows[0]?.id;
      if (!to) throw fail(404, 'receiver wallet not found');
      if (to === from) throw fail(400, 'cannot send to yourself');
      // Lock the sender, so parallel transfers wait in a queue
      await c.query('SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE', [from]);
      const enough = await c.query(`SELECT b >= $2::numeric AS ok FROM (${BALANCE}) x`, [from, amount]);
      if (!enough.rows[0].ok) throw fail(422, 'insufficient funds');
      return { from, to, amount };
    }));
  }));

  return router;
}
