'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

type Receiver = { id: string; nickname: string; email: string };
type Dispute = { id: string; transaction_id: string; reason: string; status: string };
export type Sent = { transaction_id: string; amount: string; direction: string; status: string };

const input = 'w-full rounded border p-2';
const button = 'rounded bg-blue-700 px-3 py-1 text-white';

export default function CustomerTools({ token, history, onPick }:
  { token: string; history: Sent[]; onPick: (email: string) => void }) {
  const [receivers, setReceivers] = useState<Receiver[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [payment, setPayment] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setReceivers(await api('/customer/beneficiaries', token));
    setDisputes(await api('/customer/disputes', token));
  }, [token]);

  useEffect(() => { load().catch((e) => setMessage(e.message)); }, [load]);

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      await load();
      setMessage(done);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'something went wrong');
    }
  }

  const sent = history.filter((h) => h.direction === 'debit' && h.status === 'posted');

  return (
    <>
      {message && <p role="status" className="font-semibold">{message}</p>}
      <section className="space-y-2 rounded border p-3">
        <h2 className="text-lg font-bold">Beneficiaries</h2>
        {receivers.map((r) => (
          <div key={r.id} className="flex justify-between">
            <span>{r.nickname} ({r.email})</span>
            <span>
              <button className="mr-3 underline" onClick={() => onPick(r.email)}>Use</button>
              <button className="underline" onClick={() => run(() => api(`/customer/beneficiaries/${r.id}`, token, 'DELETE'), 'Removed')}>Remove</button>
            </span>
          </div>
        ))}
        <input className={input} aria-label="Beneficiary email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={input} aria-label="Nickname" placeholder="Nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        <button className={button} onClick={() => run(async () => {
          await api('/customer/beneficiaries', token, 'POST', { email, nickname });
          setEmail(''); setNickname('');
        }, 'Saved')}>Save receiver</button>
      </section>
      <section className="space-y-2 rounded border p-3">
        <h2 className="text-lg font-bold">Disputes</h2>
        <select className={input} aria-label="Payment" value={payment} onChange={(e) => setPayment(e.target.value)}>
          <option value="">Choose a payment you sent</option>
          {sent.map((s) => <option key={s.transaction_id} value={s.transaction_id}>#{s.transaction_id}: ₹{s.amount}</option>)}
        </select>
        <input className={input} aria-label="Reason" placeholder="Reason (5 or more characters)" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button className={button} onClick={() => run(async () => {
          await api('/customer/disputes', token, 'POST', { transactionId: payment, reason });
          setPayment(''); setReason('');
        }, 'Dispute raised')}>Raise dispute</button>
        {disputes.map((d) => <div key={d.id} className="border-b">Payment #{d.transaction_id}: {d.reason} · <b>{d.status}</b></div>)}
      </section>
    </>
  );
}
