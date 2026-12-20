// Talks to /app/api/ (functions/app/api/[[path]].js). Every answer is JSON; a 401 means "sign in again".
export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
async function call(method, path, body) {
  let r;
  try {
    r = await fetch(`/app/api/${path}`, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('No connection. Check your signal and try again.', 0);
  }
  let j = {};
  try { j = await r.json(); } catch {}
  if (!r.ok || j.error) throw new ApiError(j.error || 'Something went wrong. Please try again.', r.status);
  return j;
}
export const get = (path) => call('GET', path);
export const post = (path, body = {}) => call('POST', path, body);
