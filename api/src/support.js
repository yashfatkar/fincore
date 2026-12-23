// Saved receivers, disputes, and staff actions
import { Router } from 'express';
import { requireUser } from './auth.js';

const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
const safe = (fn) => (req, res, next) => fn(req, res).catch(next);
const audit = (c, actor, action, details) =>
  c.query('INSERT INTO audit_log (actor_id, action, details) VALUES ($1,$2,$3)', [actor, action, details]);

export function cleanText(value, min, max) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= min && text.length <= max ? text : null;
}

function readId(value) {
  if (!/^\d{1,15}$/.test(String(value))) throw fail(400, 'invalid id');
  return String(value);
}

async function inTransaction(db, work) {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const result = await work(c);
    await c.query('COMMIT');
    return result;
  } catch (err) {
    await c.query('ROLLBACK');
    throw err;
  } finally {
    c.release();
  }
}

// The old entries stay. We add opposite entries.
async function reverse(c, originalId, staffId, reason) {
  const found = await c.query('SELECT status FROM transactions WHERE id=$1 FOR UPDATE', [originalId]);
  if (!found.rows[0]) throw fail(404, 'transaction not found');
  if (found.rows[0].status !== 'posted') throw fail(409, 'transaction cannot be reversed');
  const { rows } = await c.query(`SELECT e.account_id, e.direction, e.amount, a.type
    FROM ledger_entries e JOIN accounts a ON a.id=e.account_id WHERE e.transaction_id=$1 ORDER BY e.account_id`, [originalId]);
  // Whoever received the money must still have it
  for (const e of rows.filter((r) => r.direction === 'credit' && r.type === 'wallet')) {
    await c.query('SELECT id FROM accounts WHERE id=$1 FOR NO KEY UPDATE', [e.account_id]);
    const enough = await c.query(`SELECT COALESCE(SUM(CASE WHEN direction='credit' THEN amount ELSE -amount END),0) >= $2::numeric AS ok
      FROM ledger_entries WHERE account_id=$1`, [e.account_id, e.amount]);
    if (!enough.rows[0].ok) throw fail(422, 'receiver does not have enough balance');
  }
  const key = `reversal-${originalId}`.padEnd(101, '.');
  const made = await c.query(`INSERT INTO transactions (created_by, idempotency_key, status)
    VALUES ($1,$2,'posted') RETURNING id`, [staffId, key]);
  const id = made.rows[0].id;
  for (const e of rows) {
    await c.query(`INSERT INTO ledger_entries (transaction_id, account_id, currency, direction, amount)
      VALUES ($1,$2,'INR',$3,$4)`, [id, e.account_id, e.direction === 'debit' ? 'credit' : 'debit', e.amount]);
  }
  await c.query(`UPDATE transactions SET status='reversed' WHERE id=$1`, [originalId]);
  await c.query('INSERT INTO reversals (original_id, reversal_id, reason) VALUES ($1,$2,$3)', [originalId, id, reason]);
  await c.query(`UPDATE disputes SET status='refunded', resolved_by=$2 WHERE transaction_id=$1 AND status='open'`, [originalId, staffId]);
  await audit(c, staffId, 'reversal', { originalId, reversalId: id });
  return id;
}

export function customerRoutes(db) {
  const router = Router();
  router.use(requireUser(db, 'customer'));

  router.get('/beneficiaries', safe(async (req, res) => {
    const { rows } = await db.query(`SELECT b.id, b.nickname, u.email FROM beneficiaries b
      JOIN users u ON u.id=b.beneficiary_user_id WHERE b.user_id=$1 ORDER BY b.nickname`, [req.user.id]);
    res.json(rows);
  }));

  router.post('/beneficiaries', safe(async (req, res) => {
    const nickname = cleanText(req.body?.nickname, 1, 50);
    const email = cleanText(req.body?.email, 3, 254)?.toLowerCase();
    if (!nickname || !email) throw fail(400, 'email and nickname required');
    const target = await db.query(`SELECT id FROM users WHERE email=$1 AND role='customer'`, [email]);
    if (!target.rows[0]) throw fail(404, 'customer not found');
    if (target.rows[0].id === req.user.id) throw fail(400, 'cannot add yourself');
    const { rows } = await db.query(`INSERT INTO beneficiaries (user_id, beneficiary_user_id, nickname) VALUES ($1,$2,$3)
      ON CONFLICT (user_id, beneficiary_user_id) DO UPDATE SET nickname=$3 RETURNING id`, [req.user.id, target.rows[0].id, nickname]);
    await audit(db, req.user.id, 'beneficiary_saved', { id: rows[0].id });
    res.status(201).json({ id: rows[0].id });
  }));

  router.delete('/beneficiaries/:id', safe(async (req, res) => {
    const done = await db.query('DELETE FROM beneficiaries WHERE id=$1 AND user_id=$2', [readId(req.params.id), req.user.id]);
    if (!done.rowCount) throw fail(404, 'not found');
    res.status(204).end();
  }));

  router.get('/disputes', safe(async (req, res) => {
    const { rows } = await db.query(
      'SELECT id, transaction_id, reason, status FROM disputes WHERE raised_by=$1 ORDER BY id DESC LIMIT 50', [req.user.id]);
    res.json(rows);
  }));

  router.post('/disputes', safe(async (req, res) => {
    const reason = cleanText(req.body?.reason, 5, 300);
    if (!reason) throw fail(400, 'reason must be 5 to 300 characters');
    const transactionId = readId(req.body?.transactionId);
    // Only the sender can dispute a payment
    const mine = await db.query(`SELECT 1 FROM ledger_entries e JOIN accounts a ON a.id=e.account_id
      JOIN transactions t ON t.id=e.transaction_id
      WHERE e.transaction_id=$1 AND e.direction='debit' AND a.user_id=$2 AND t.status='posted'`, [transactionId, req.user.id]);
    if (!mine.rows[0]) throw fail(404, 'payment not found');
    try {
      const { rows } = await db.query('INSERT INTO disputes (transaction_id, raised_by, reason) VALUES ($1,$2,$3) RETURNING id',
        [transactionId, req.user.id, reason]);
      await audit(db, req.user.id, 'dispute_raised', { id: rows[0].id });
      res.status(201).json({ id: rows[0].id });
    } catch (err) {
      if (err.code === '23505') throw fail(409, 'a dispute is already open');
      throw err;
    }
  }));

  return router;
}

export function staffRoutes(db) {
  const router = Router();
  const anyStaff = requireUser(db, 'support_agent', 'operations_analyst', 'finance_admin');

  router.get('/disputes', anyStaff, safe(async (req, res) => {
    const { rows } = await db.query(
      `SELECT id, transaction_id, reason, status, created_at FROM disputes ORDER BY id DESC LIMIT 100`);
    res.json(rows);
  }));

  router.post('/disputes/:id/reject', anyStaff, safe(async (req, res) => {
    const id = readId(req.params.id);
    const done = await db.query(`UPDATE disputes SET status='rejected', resolved_by=$2 WHERE id=$1 AND status='open'`, [id, req.user.id]);
    if (!done.rowCount) throw fail(409, 'dispute is not open');
    await audit(db, req.user.id, 'dispute_rejected', { id });
    res.status(204).end();
  }));

  // Only finance admin can move money back
  router.post('/transactions/:id/reverse', requireUser(db, 'finance_admin'), safe(async (req, res) => {
    const reason = cleanText(req.body?.reason, 5, 300);
    if (!reason) throw fail(400, 'reason must be 5 to 300 characters');
    const id = readId(req.params.id);
    const reversalId = await inTransaction(db, (c) => reverse(c, id, req.user.id, reason));
    res.status(201).json({ reversalId });
  }));

  return router;
}
