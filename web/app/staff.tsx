'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

type Dispute = { id: string; transaction_id: string; reason: string; status: string };

export default function StaffDashboard({ token, role }: { token: string; role: string }) {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => setDisputes(await api('/staff/disputes', token)), [token]);
  useEffect(() => { load().catch((e) => setMessage(e.message)); }, [load]);

  async function run(path: string, body: object, done: string) {
    try {
      await api(path, token, 'POST', body);
      setMessage(done);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'something went wrong');
    }
    await load().catch(() => {});
  }

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">Staff dashboard ({role})</h2>
      {message && <p role="status" className="font-semibold">{message}</p>}
      {disputes.length === 0 && <p>No disputes.</p>}
      {disputes.map((d) => (
        <div key={d.id} className="rounded border p-2">
          <p>Payment #{d.transaction_id}: {d.reason}</p>
          <p>Status: <b>{d.status}</b></p>
          {d.status === 'open' && (
            <>
              <button className="mr-3 underline" onClick={() => run(`/staff/disputes/${d.id}/reject`, {}, 'Dispute rejected')}>Reject</button>
              {role === 'finance_admin' && (
                <button className="underline" onClick={() => {
                  if (window.confirm('Return this money to the sender?'))
                    run(`/staff/transactions/${d.transaction_id}/reverse`, { reason: 'Dispute accepted' }, 'Money returned');
                }}>Return money</button>
              )}
            </>
          )}
        </div>
      ))}
    </section>
  );
}
