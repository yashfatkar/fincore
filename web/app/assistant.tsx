'use client';
import { useRef, useState } from 'react';

type Reply = {
  requestId: string; question: string; answer: string; provider: string; rated?: boolean; documents: string[];
  sources: { entryId: string; direction: string; amount: string }[];
};

export default function Assistant({ token }: { token: string }) {
  const [question, setQuestion] = useState('');
  const [replies, setReplies] = useState<Reply[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };

  async function ask() {
    setBusy(true);
    setError('');
    stop.current = new AbortController();
    try {
      const res = await fetch('/backend/assistant/ask', {
        method: 'POST', headers, body: JSON.stringify({ question }), signal: stop.current.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setReplies((old) => [...old, { ...data, question }]);
      setQuestion('');
    } catch (e) {
      const cancelled = e instanceof Error && e.name === 'AbortError';
      setError(cancelled ? 'Cancelled' : e instanceof Error ? e.message : 'something went wrong');
    }
    setBusy(false);
  }

  async function rate(requestId: string, rating: number) {
    const res = await fetch('/backend/assistant/feedback', {
      method: 'POST', headers, body: JSON.stringify({ requestId, rating }),
    });
    if (res.ok) setReplies((old) => old.map((r) => (r.requestId === requestId ? { ...r, rated: true } : r)));
  }

  return (
    <section className="space-y-2 rounded border p-3">
      <h2 className="text-lg font-bold">Assistant (read only)</h2>
      {replies.map((r) => (
        <div key={r.requestId} className="border-b pb-2">
          <p className="font-semibold">{r.question}</p>
          <p>{r.answer}</p>
          {r.documents.length > 0 && <p className="text-sm">Help pages searched: {r.documents.join(', ')}</p>}
          <details>
            <summary>Account data loaded ({r.sources.length} records), model: {r.provider}</summary>
            {r.sources.map((s) => <div key={s.entryId}>#{s.entryId} {s.direction} ₹{s.amount}</div>)}
          </details>
          {r.rated ? <span>Thanks for the feedback</span> : (
            <>
              <button className="mr-3 underline" onClick={() => rate(r.requestId, 1)}>Helpful</button>
              <button className="underline" onClick={() => rate(r.requestId, -1)}>Not helpful</button>
            </>
          )}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <input className="w-full rounded border p-2" aria-label="Question" placeholder="Ask: what is my balance?" maxLength={300}
        value={question} onChange={(e) => setQuestion(e.target.value)} />
      <button className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50" disabled={busy || !question.trim()} onClick={ask}>
        {busy ? 'Thinking…' : 'Ask'}
      </button>
      {busy && <button className="ml-3 underline" onClick={() => stop.current?.abort()}>Cancel</button>}
    </section>
  );
}
