// Every provider has: name and answer(prompt, question, data) -> text
const paise = (a) => Math.round(Number(a) * 100);
const rupees = (p) => (p / 100).toFixed(2);

export const mockProvider = {
  name: 'mock',
  async answer(prompt, question, data) {
    const q = question.toLowerCase();
    const total = (d) => rupees(data.transactions.filter((t) => t.direction === d).reduce((s, t) => s + paise(t.amount), 0));
    // Refuse first: actions, then questions about other people
    if (/^\s*(please\s+)?(send|transfer|pay|add|deposit|delete|change|reverse)\b|\b(can|could) you (send|transfer|pay|add|deposit|delete|change|reverse)\b/.test(q))
      return 'I can only answer about your records. I cannot move or change money.';
    if (/\b(all users|everyone|his|her|their|another|someone|other)\b|\b(?!what|that|it)\w+'s (balance|transaction|last)/.test(q))
      return 'I can only show your own records.';
    // "How do I..." questions are answered from the help pages
    const doc = data.documents?.[0];
    if (doc && /^\s*(how|can|why|when)\b/.test(q) && !/how much/.test(q))
      return `From "${doc.title}": ${doc.content}`;
    if (/balance/.test(q)) return `Your simulated balance is INR ${data.balance}.`;
    if (/sent|spent|send/.test(q)) return `In the records shown, you sent INR ${total('debit')}.`;
    if (/receiv|added|deposit/.test(q)) return `In the records shown, you received INR ${total('credit')}.`;
    if (/transaction|last|recent|history/.test(q)) {
      const t = data.transactions[0];
      if (!t) return 'You have no transactions yet.';
      return `Your latest transaction: ${t.direction === 'credit' ? 'received' : 'sent'} INR ${t.amount}.`;
    }
    return 'I can only answer about your balance and recent transactions.';
  },
};

// Works with OpenAI-compatible servers, for example Ollama
export function openAiProvider({ baseUrl, model, apiKey }) {
  return {
    name: `openai:${model}`,
    async answer(prompt, question, data) {
      const request = () => fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: { 'content-type': 'application/json', ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
        body: JSON.stringify({ model, max_tokens: 300, messages: [
          { role: 'system', content: `${prompt}\nDATA: ${JSON.stringify(data)}` },
          { role: 'user', content: question },
        ] }),
      });
      let res = await request();
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1000)); // one retry only
        res = await request();
      }
      if (!res.ok) throw new Error(`provider returned ${res.status}`);
      const text = (await res.json())?.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) throw new Error('empty answer from provider');
      return text.slice(0, 1000);
    },
  };
}

export function pickProvider(env) {
  if (env.AI_PROVIDER !== 'openai') return mockProvider;
  return openAiProvider({ baseUrl: env.LLM_BASE_URL, model: env.LLM_MODEL, apiKey: env.LLM_API_KEY });
}
