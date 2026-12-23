import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { requireUser } from './auth.js';
import { searchDocuments } from './retrieval.js';

const PROMPT_VERSION = 'assistant.v1';
const PROMPT = readFileSync(new URL(`./prompts/${PROMPT_VERSION}.txt`, import.meta.url), 'utf8');
const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
const safe = (fn) => (req, res, next) => fn(req, res).catch(next);

// Data is picked by the logged-in user's id, never by anything typed in the question
async function loadData(db, userId) {
  const { rows } = await db.query(`SELECT e.id, e.direction, e.amount, e.created_at
    FROM ledger_entries e JOIN accounts a ON a.id = e.account_id
    WHERE a.user_id = $1 AND a.type = 'wallet' ORDER BY e.id DESC LIMIT 10`, [userId]);
  const total = await db.query(`SELECT COALESCE(SUM(CASE WHEN e.direction='credit' THEN e.amount ELSE -e.amount END),0)::numeric(18,2) AS b
    FROM ledger_entries e JOIN accounts a ON a.id = e.account_id WHERE a.user_id = $1 AND a.type = 'wallet'`, [userId]);
  return { balance: total.rows[0].b, transactions: rows };
}

export function assistantRoutes(db, provider, enabled) {
  const router = Router();
  router.use(requireUser(db, 'customer'));
  const recent = new Map(); // simple rate limit: 10 questions a minute

  router.post('/ask', safe(async (req, res) => {
    if (!enabled) throw fail(503, 'assistant is switched off');
    const question = req.body?.question;
    if (typeof question !== 'string' || !question.trim() || question.length > 300)
      throw fail(400, 'question must be 1 to 300 characters');
    const now = Date.now();
    const times = (recent.get(req.user.id) ?? []).filter((t) => now - t < 60000);
    if (times.length >= 10) throw fail(429, 'too many questions, wait a minute');
    recent.set(req.user.id, [...times, now]);

    const requestId = randomUUID();
    const data = await loadData(db, req.user.id);
    data.documents = await searchDocuments(db, question, req.user.role);
    const log = (status) => db.query(`INSERT INTO ai_requests (id, user_id, provider, prompt_version, status, latency_ms)
      VALUES ($1,$2,$3,$4,$5,$6)`, [requestId, req.user.id, provider.name, PROMPT_VERSION, status, Date.now() - now]);
    let answer;
    try {
      answer = await provider.answer(PROMPT, question, data);
    } catch (err) {
      console.error(requestId, err.message);
      await log('error');
      throw fail(503, 'assistant is unavailable, your wallet still works');
    }
    await log('ok');
    res.json({ requestId, answer, provider: provider.name,
      documents: [...new Set(data.documents.map((d) => d.title))],
      sources: data.transactions.map((t) => ({ entryId: t.id, direction: t.direction, amount: t.amount })) });
  }));

  router.post('/feedback', safe(async (req, res) => {
    const { requestId, rating } = req.body ?? {};
    if (!/^[0-9a-f-]{36}$/.test(requestId ?? '') || ![1, -1].includes(rating)) throw fail(400, 'invalid feedback');
    const done = await db.query('UPDATE ai_requests SET feedback=$3 WHERE id=$1 AND user_id=$2', [requestId, req.user.id, rating]);
    if (!done.rowCount) throw fail(404, 'answer not found');
    res.status(204).end();
  }));

  return router;
}
