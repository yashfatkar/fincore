// Checks the practice OTP against the running API
import { randomUUID } from 'node:crypto';
import pg from 'pg';

async function call(path, body, token) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`http://localhost:4000${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
}
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) process.exitCode = 1; };
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const login = { email: `otp-${randomUUID()}@example.com`, password: 'DemoPass12345' };
await call('/auth/register', login);
const { token } = (await call('/auth/login', login)).data;
check('wrong password cannot turn it on', (await call('/auth/mfa', { enabled: true, password: 'wrong-password' }, token)).status === 403);
check('turned on', (await call('/auth/mfa', { enabled: true, password: login.password }, token)).status === 204);
const step = (await call('/auth/login', login)).data;
check('password alone gives no token', step.mfaRequired === true && !step.token);
const { rows } = await db.query(`SELECT n.message FROM notifications n JOIN users u ON u.id=n.user_id
  WHERE u.email=$1 ORDER BY n.id DESC LIMIT 1`, [login.email]);
const code = rows[0].message.slice(-6);
const wrong = code === '000000' ? '111111' : '000000';
check('wrong code refused', (await call('/auth/login/otp', { challengeId: step.challengeId, code: wrong })).status === 401);
check('right code logs in', Boolean((await call('/auth/login/otp', { challengeId: step.challengeId, code })).data.token));
check('code cannot be used twice', (await call('/auth/login/otp', { challengeId: step.challengeId, code })).status === 401);
await db.end();
