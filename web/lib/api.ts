export async function api(path: string, token: string, method = 'GET', body?: object) {
  const res = await fetch(`/backend${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(data?.error ?? 'request failed');
  return data;
}
