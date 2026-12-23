import { Router } from 'express';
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

    const { rows } = await db.query('SELECT id, password_hash FROM users WHERE email = $1', [input.email]);
    const user = rows[0];
    if (!user?.password_hash || !(await verifyPassword(input.password, user.password_hash))) {
      await audit(db, user?.id ?? null, 'login_failed');
      return res.status(401).json({ error: 'wrong email or password' });
    }
    attempts.delete(input.email);
    const token = newToken();
    await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES ($1, $2, now() + interval '30 minutes')`, [hashToken(token), user.id]);
    await audit(db, user.id, 'login');
    res.json({ token });
  }));

  router.get('/me', requireUser(db), (req, res) => res.json(req.user));

  router.post('/logout', requireUser(db), safe(async (req, res) => {
    await db.query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [req.tokenHash]);
    await audit(db, req.user.id, 'logout');
    res.status(204).end();
  }));

  return router;
}
