// Cloudflare Pages Function: POST /api/job-numbers, for New-Job.ps1 and the New Job helper on Gregg's PC.
// Body: { action, ... }. Actions and what they return are in functions/_lib/job-numbers.js (pc).
// Needs the header x-jobs-key, the same key as /api/jobs (JOBS_KEY). The phone never comes here: it uses /ops/api/, which
// needs the registered fingerprint. Test copies of the site are refused, because they share the live database.
import { authed } from './jobs.js';
import { pc } from '../_lib/job-numbers.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function onRequest({ request, env }) {
  if (new URL(request.url).hostname !== 'novakgs.com') return json({ error: 'Not on this copy of the site.' }, 404);
  if (!authed(request, env)) return json({ error: 'Missing or wrong key.' }, 401);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ error: 'Bad request.' }, 400);
  try { const { status = 200, ...r } = await pc(env, b); return json(r, status); }
  catch (e) { console.warn('job numbers', String((e && e.message) || e)); return json({ error: 'The site couldn’t reach its job list. Try again in a minute.' }, 503); }
}
