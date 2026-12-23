// Keyword search (PostgreSQL full text). Not embeddings.
export function searchWords(question) {
  return [...new Set(question.toLowerCase().match(/[a-z]{3,}/g) ?? [])].slice(0, 20).join(' | ');
}

// The audience filter comes from the logged-in role, never from the question
export async function searchDocuments(db, question, role) {
  const words = searchWords(question);
  if (!words) return [];
  const audiences = role === 'customer' ? ['customer'] : ['customer', 'staff'];
  const { rows } = await db.query(`SELECT d.title, c.content FROM chunks c JOIN documents d ON d.slug = c.slug
    WHERE d.deleted_at IS NULL AND d.audience = ANY($2) AND c.search @@ to_tsquery('english', $1)
    ORDER BY ts_rank(c.search, to_tsquery('english', $1)) DESC, c.id LIMIT 3`, [words, audiences]);
  return rows;
}
