import { Router } from 'express';
import { randomInt, randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword, newToken, hashToken } from './security.js';

const audit = (db, actor, action) =>
  db.query('INSERT INTO audit_log (actor_id, action) VALUES ($1, $2)', [actor, action]);

// Pass async errors to the error handler
const safe = (fn) => (req, res, next) => fn(req, res, next).catch(next);

function readLogin(body) {
  const { email, password } = body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return null;
  if (password.length < 10 || password.length > 128) return null;
  return { email: email.toLowerCase(), password };
}

export function requireUser(db, ...roles) {
  return safe(async (req, res, next) => {
    const token = req.get('authorization')?.replace(/^Bearer /, '');
    if (!token) return res.status(401).json({ error: 'login required' });
    const { rows } = await db.query(
      `SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
      [hashToken(token)]);
    if (!rows[0]) return res.status(401).json({ error: 'login required' });
    if (roles.length && !roles.includes(rows[0].role)) return res.status(403).json({ error: 'not allowed' });
    req.user = rows[0];
    req.tokenHash = hashToken(token);
    next();
  });
}

export function authRoutes(db) {
  const router = Router();
  const attempts = new Map(); // simple limit, resets when the server restarts

  async function startSession(userId) {
    const token = newToken();
    await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES ($1, $2, now() + interval '30 minutes')`, [hashToken(token), userId]);
    await audit(db, userId, 'login');
    return token;
  }

  router.post('/register', safe(async (req, res) => {
    const input = readLogin(req.body);
    if (!input) return res.status(400).json({ error: 'valid email and password (10+ characters) required' });
    try {
      // Public registration can only create customers
      const { rows } = await db.query(
        `INSERT INTO users (email, role, password_hash) VALUES ($1, 'customer', $2) RETURNING id`,
        [input.email, await hashPassword(input.password)]);
      await audit(db, rows[0].id, 'register');
      res.status(201).json({ id: rows[0].id });
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'email already registered' });
      throw err;
    }
  }));

  router.post('/login', safe(async (req, res) => {
    const input = readLogin(req.body);
    if (!input) return res.status(400).json({ error: 'valid email and password required' });
    const now = Date.now();
    let entry = attempts.get(input.email);
    if (!entry || now - entry.start > 15 * 60000) entry = { start: now, count: 0 };
    if (entry.count >= 5) return res.status(429).json({ error: 'too many attempts, try later' });
    entry.count += 1;
    attempts.set(input.email, entry);

    const { rows } = await db.query('SELECT id, password_hash, mfa_enabled FROM users WHERE email = $1', [input.email]);
    const user = rows[0];
    if (!user?.password_hash || !(await verifyPassword(input.password, user.password_hash))) {
      await audit(db, user?.id ?? null, 'login_failed');
      return res.status(401).json({ error: 'wrong email or password' });
    }
    if (user.mfa_enabled) {
      // The attempt count is cleared only after the code is correct
      const challengeId = randomUUID();
      const code = String(randomInt(0, 1000000)).padStart(6, '0');
      await db.query(`INSERT INTO otp_challenges (id, user_id, code_hash, expires_at)
        VALUES ($1, $2, $3, now() + interval '5 minutes')`, [challengeId, user.id, hashToken(challengeId + code)]);
      // MOCK SMS: saved in the database, never sent
      await db.query(`INSERT INTO notifications (user_id, channel, message) VALUES ($1, 'sms', $2)`,
        [user.id, `Your FinCore practice code is ${code}`]);
      return res.json({ mfaRequired: true, challengeId });
    }
    attempts.delete(input.email);
    res.json({ token: await startSession(user.id) });
  }));

  router.post('/login/otp', safe(async (req, res) => {
    const { challengeId, code } = req.body ?? {};
    if (!/^[0-9a-f-]{36}$/.test(challengeId ?? '') || !/^\d{6}$/.test(code ?? ''))
      return res.status(400).json({ error: 'enter the 6 digit code' });
    // Count the try first, so parallel guesses cannot pass the limit
    const { rows } = await db.query(`UPDATE otp_challenges SET attempts = attempts + 1
      WHERE id = $1 AND used_at IS NULL AND expires_at > now() AND attempts < 5 RETURNING user_id, code_hash`, [challengeId]);
    const found = rows[0];
    if (!found || found.code_hash !== hashToken(challengeId + code)) {
      if (found) await audit(db, found.user_id, 'otp_failed');
      return res.status(401).json({ error: 'wrong or expired code' });
    }
    const used = await db.query('UPDATE otp_challenges SET used_at = now() WHERE id = $1 AND used_at IS NULL', [challengeId]);
    if (!used.rowCount) return res.status(401).json({ error: 'wrong or expired code' });
    const user = await db.query('SELECT email FROM users WHERE id = $1', [found.user_id]);
    attempts.delete(user.rows[0].email);
    res.json({ token: await startSession(found.user_id) });
  }));

  // Changing this setting needs the password again
  router.post('/mfa', requireUser(db), safe(async (req, res) => {
    const { enabled, password } = req.body ?? {};
    if (typeof enabled !== 'boolean' || typeof password !== 'string' || password.length > 128)
      return res.status(400).json({ error: 'enabled and password required' });
    const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!(await verifyPassword(password, rows[0].password_hash)))
      return res.status(403).json({ error: 'wrong password' });
    await db.query('UPDATE users SET mfa_enabled = $2 WHERE id = $1', [req.user.id, enabled]);
    await audit(db, req.user.id, enabled ? 'mfa_on' : 'mfa_off');
    res.status(204).end();
  }));

  router.get('/me', requireUser(db), (req, res) => res.json(req.user));

  router.post('/logout', requireUser(db), safe(async (req, res) => {
    await db.query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [req.tokenHash]);
    await audit(db, req.user.id, 'logout');
    res.status(204).end();
  }));

  return router;
}
