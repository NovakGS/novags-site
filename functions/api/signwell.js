// SignWell webhook (functions/_lib/signwell.js): POST https://novakgs.com/api/signwell. Only events whose hash checks out
// against SIGNWELL_WEBHOOK_ID are used; everything else is answered 200 and ignored, so SignWell doesn't keep retrying.
import { eventOk, onCompleted, signwellOn } from '../_lib/signwell.js';

export async function onRequestPost({ request, env }) {
  const ok = () => new Response('ok', { status: 200, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  if (!signwellOn(env) || !env.CLIENT_DATA) return ok();
  let j; try { j = await request.json(); } catch { return ok(); }
  if (!(await eventOk(env, j && j.event))) return new Response('bad hash', { status: 401 });
  if (j.event.type === 'document_completed') {
    try { await onCompleted(env, env.CLIENT_DATA, j.data && j.data.object); } catch (e) { console.error('SignWell completed:', e && e.message ? e.message : e); }
  }
  return ok();
}
