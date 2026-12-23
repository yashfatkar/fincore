// MOCK payment provider integration: no real money or messages
import express, { Router } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { requireUser } from './auth.js';
import { validAmount } from './wallet.js';

const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
const safe = (fn) => (req, res, next) => fn(req, res).catch(next);

export const sign = (secret, time, body) => createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');

// Header looks like: t=1700000000,v1=<signature>. Old messages (over 5 minutes) are refused.
export function validSignature(secret, header, body, now = Date.now() / 1000) {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!secret || !match || Math.abs(now - Number(match[1])) > 300) return false;
  return timingSafeEqual(Buffer.from(match[2], 'hex'), Buffer.from(sign(secret, match[1], body), 'hex'));
}

export function paymentRoutes(db) {
  const router = Router();
  router.use(requireUser(db, 'customer'));

  router.post('/intents', safe(async (req, res) => {
    const amount = req.body?.amount;
    if (!validAmount(amount)) throw fail(400, 'amount must be text like "100.50"');
    const { rows } = await db.query(
      'INSERT INTO payment_intents (user_id, amount) VALUES ($1,$2) RETURNING id, amount, status', [req.user.id, amount]);
    res.status(201).json(rows[0]);
  }));

  router.get('/notifications', safe(async (req, res) => {
    const { rows } = await db.query(
      'SELECT channel, message FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [req.user.id]);
    res.json(rows);
  }));

  return router;
}

async function settle(c, event) {
  const found = await c.query('SELECT * FROM payment_intents WHERE id=$1 FOR UPDATE', [event.intentId]);
  const intent = found.rows[0];
  if (!intent) throw fail(404, 'payment not found');
  const saved = await c.query(`INSERT INTO webhook_events (event_id, intent_id, type) VALUES ($1,$2,$3)
    ON CONFLICT (event_id) DO NOTHING`, [event.id, intent.id, event.type]);
  if (!saved.rowCount) return 'duplicate';
  if (intent.status !== 'pending') return 'ignored';
  // Reconcile: the provider amount must match our amount
  const same = await c.query('SELECT $1::numeric = $2::numeric AS ok', [intent.amount, event.amount]);
  if (!same.rows[0].ok) throw fail(422, 'amount does not match');

  const ok = event.type === 'payment.succeeded';
  if (ok) {
    // Longer than the 100 characters users may send, so users cannot take this key
    const key = `provider-payment-${intent.id}`.padEnd(101, '.');
    const tx = await c.query(`INSERT INTO transactions (created_by, idempotency_key, status)
      VALUES ($1,$2,'posted') RETURNING id`, [intent.user_id, key]);
    const system = await c.query(`SELECT id FROM accounts WHERE type='system' ORDER BY id LIMIT 1`);
    const wallet = await c.query(`SELECT id FROM accounts WHERE user_id=$1 AND type='wallet'`, [intent.user_id]);
    if (!wallet.rows[0]) throw fail(404, 'wallet not found');
    await c.query(`INSERT INTO ledger_entries (transaction_id, account_id, currency, direction, amount)
      VALUES ($1,$2,'INR','debit',$4), ($1,$3,'INR','credit',$4)`,
      [tx.rows[0].id, system.rows[0].id, wallet.rows[0].id, intent.amount]);
    await c.query(`INSERT INTO settlements (transaction_id, provider_event_id, status) VALUES ($1,$2,'settled')`,
      [tx.rows[0].id, event.id]);
  }
  const status = ok ? 'succeeded' : 'failed';
  await c.query('UPDATE payment_intents SET status=$2 WHERE id=$1', [intent.id, status]);
  await c.query(`INSERT INTO notifications (user_id, channel, message)
    SELECT $1, channel, $2 FROM unnest(ARRAY['email','sms']) AS channel`,
    [intent.user_id, `Simulated payment of INR ${intent.amount} ${status}`]);
  await c.query('INSERT INTO audit_log (actor_id, action, details) VALUES ($1,$2,$3)',
    [intent.user_id, `payment_${status}`, { intentId: intent.id, eventId: event.id }]);
  return status;
}

function readEvent(text) {
  const e = JSON.parse(text);
  const okId = typeof e?.id === 'string' && e.id.length > 0 && e.id.length <= 100;
  const okType = ['payment.succeeded', 'payment.failed'].includes(e?.type);
  const okIntent = typeof e?.intentId === 'string' && /^\d{1,15}$/.test(e.intentId);
  if (!okId || !okType || !okIntent || !validAmount(e.amount)) throw fail(400, 'invalid event');
  return e;
}

export function webhookRoutes(db, secret) {
  const router = Router();
  // The signature is checked on the exact bytes received
  router.post('/payment', express.raw({ type: 'application/json', limit: '10kb' }), safe(async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    if (!validSignature(secret, req.get('x-signature'), body)) throw fail(401, 'bad signature');
    let event;
    try {
      event = readEvent(body);
    } catch {
      throw fail(400, 'invalid event');
    }
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      const result = await settle(c, event);
      await c.query('COMMIT');
      res.json({ result });
    } catch (err) {
      await c.query('ROLLBACK');
      throw err;
    } finally {
      c.release();
    }
  }));
  return router;
}
