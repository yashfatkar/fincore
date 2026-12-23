'use client';
import { useRef, useState } from 'react';
import { validAmount } from '../lib/amount';
import Assistant from './assistant';
import CustomerTools from './customer';
import StaffDashboard from './staff';

type Entry = { id: string; transaction_id: string; direction: string; amount: string; status: string; created_at: string };
const input = 'w-full rounded border p-2';
const button = 'rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50';

export default function Home() {
  const [token, setToken] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [amount, setAmount] = useState('');
  const [toEmail, setToEmail] = useState('');
  const [balance, setBalance] = useState('0.00');
  const [history, setHistory] = useState<Entry[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Same request keeps the same key, so a retry is not paid twice
  const pending = useRef({ request: '', key: '' });

  async function call(path: string, t: string, body?: object, key?: string) {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (t) headers.authorization = `Bearer ${t}`;
    if (key) headers['idempotency-key'] = key;
    const res = await fetch(`/backend${path}`, {
      method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
    });
    const data = res.status === 204 ? null : await res.json();
    if (!res.ok) throw new Error(data?.error ?? 'request failed');
    return data;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'something went wrong');
    }
    setBusy(false);
  }

  async function refresh(t: string) {
    setBalance((await call('/wallet', t)).balance);
    setHistory(await call('/wallet/history', t));
  }

  const login = (isNew: boolean) => run(async () => {
    if (isNew) await call('/auth/register', '', { email, password });
    const { token: t } = await call('/auth/login', '', { email, password });
    const me = await call('/auth/me', t);
    if (me.role === 'customer') {
      await call('/wallet', t, {});
      await refresh(t);
    }
    setRole(me.role);
    setPassword('');
    setToken(t);
  });

  const pay = (path: string, body: object) => run(async () => {
    if (!validAmount(amount)) throw new Error('Enter a correct amount');
    const request = path + JSON.stringify(body);
    if (pending.current.request !== request) pending.current = { request, key: crypto.randomUUID() };
    await call(path, token, body, pending.current.key);
    pending.current = { request: '', key: '' };
    setAmount('');
    setMessage('Done');
    await refresh(token);
  });

  const logout = () => run(async () => {
    await call('/auth/logout', token, {});
    setToken('');
    setHistory([]);
  });

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">FinCore</h1>
      <p className="rounded bg-yellow-100 p-2 text-yellow-900">Practice app. All money is simulated.</p>
      {message && <p role="status" className="font-semibold">{message}</p>}
      {!token ? (
        <section className="space-y-2">
          <input className={input} aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={input} aria-label="Password" placeholder="Password (10+ characters)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className={button} disabled={busy} onClick={() => login(false)}>Login</button>{' '}
          <button className={button} disabled={busy} onClick={() => login(true)}>Register</button>
        </section>
      ) : role !== 'customer' ? (
        <>
          <StaffDashboard token={token} role={role} />
          <button className="underline" onClick={logout}>Logout</button>
        </>
      ) : (
        <section className="space-y-2">
          <p className="text-xl">Simulated balance: ₹{balance}</p>
          <input className={input} aria-label="Amount" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button className={button} disabled={busy} onClick={() => pay('/wallet/deposit', { amount })}>Add fake money</button>
          <input className={input} aria-label="Receiver email" placeholder="Receiver email" value={toEmail} onChange={(e) => setToEmail(e.target.value)} />
          {Number(amount) > 10000 && (
            <input className={input} aria-label="Confirm password" placeholder="Confirm password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
          <button className={button} disabled={busy} onClick={() => pay('/wallet/transfer', { toEmail, amount, password })}>Send money</button>
          <h2 className="pt-2 text-lg font-bold">Last 20 transactions</h2>
          {history.length === 0 && <p>No transactions yet.</p>}
          <ul>
            {history.map((h) => (
              <li key={h.id} className="border-b py-1">
                {h.direction === 'credit' ? 'Received' : 'Sent'} ₹{h.amount} · {h.status} · {new Date(h.created_at).toLocaleString()}
              </li>
            ))}
          </ul>
          <CustomerTools token={token} history={history} onPick={setToEmail} />
          <Assistant token={token} />
          <button className="underline" onClick={logout}>Logout</button>
        </section>
      )}
    </main>
  );
}
