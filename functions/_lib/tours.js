// 360 Panorama tours on novakgs.com/clients/<job>/ (360 Panorama program, Dec 23, 2026). Goes in functions/_lib/tours.js.
//   <job>/_page.json   { kind: '360', title, ends, open, novak, form_to }, written by the program at Publish, never served
// What it adds, only for pages that have that file: a hosting end date, an open link with no password (needed for the embed
// code on a client's own website), and the contact form. Every other client page works exactly as before.
import { graphToken, graphCall } from '../api/quote.js';

const TZ = 'America/Chicago', kept = new Map();

/** The tour's settings, or null for any other page. Kept for a minute, because every image tile asks. */
export async function tourOf(bucket, job) {
  const k = kept.get(job);
  if (k && Date.now() - k.at < 60e3) return k.tour;
  let tour = null;
  try { const o = await bucket.get(`${job}/_page.json`); const j = o ? await o.json() : null; if (j && j.kind === '360') tour = j; } catch { return k ? k.tour : null; }
  if (kept.size > 500) kept.clear();
  kept.set(job, { at: Date.now(), tour });
  return tour;
}

/** True once the last day of hosting is over, by Wisconsin time. */
export function tourOver(tour, now = Date.now()) {
  if (!tour || !/^\d{4}-\d\d-\d\d$/.test(tour.ends || '')) return false;
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)) > tour.ends;
}

const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The page a visitor sees after the end date. No Novak name on it, so it also suits white-label tours. */
export function overPage(tour) {
  const d = new Date(`${tour.ends}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(tour.title)}</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f8;color:#1F3444;font:17px/1.5 Arial,sans-serif;text-align:center"><p style="padding:24px;max-width:520px">This 360 tour was hosted until ${d}. Please contact whoever sent you the link if you still need it.</p>`,
  { status: 410, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}

/** An open tour has no password. This stands in for its password record. */
export const openAccess = (tour) => ({ json: async () => ({ title: tour.title, hash: 'open', salt: 'open', open: true }) });

/** A visit cookie that also works while the tour sits in a frame on another website. */
export const frameCookie = (c) => c.replace('SameSite=Lax', 'SameSite=None; Partitioned');

/** The contact form. A copy is kept in the bucket first, then it is emailed to the address set in the program. The address
 *  never comes from the form, so nobody can use this to send mail anywhere else. */
export async function tourMessage({ request, env, bucket, job, tour, iph, log }) {
  const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  if (request.method !== 'POST') return out({ ok: false }, 405);
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(tour.form_to || '')) return out({ ok: false }, 404);
  let fd; try { fd = await request.formData(); } catch { return out({ ok: false }, 400); }
  if (String(fd.get('website') || '').trim()) return out({ ok: true });      // a robot filled in the hidden box
  const line = (k, n) => String(fd.get(k) || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);
  const m = { name: line('name', 120), phone: line('phone', 40), email: line('email', 120), message: String(fd.get('message') || '').trim().slice(0, 2000) };
  if (!m.name || !m.message || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(m.email)) return out({ ok: false, error: 'Please fill in your name, email, and message.' }, 400);
  const day = new Date().toISOString().slice(0, 10), pre = `_messages/${job}/${day}/`;
  const today = (await bucket.list({ prefix: pre, limit: 200 })).objects || [];
  if (today.length >= 100 || today.filter((o) => o.key.startsWith(`${pre}${iph}-`)).length >= 5) return out({ ok: false, error: 'Too many messages today.' }, 429);
  const key = `${pre}${iph}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.json`, rec = { at: new Date().toISOString(), job, title: tour.title, ...m, sent: false }, put = () => bucket.put(key, JSON.stringify(rec), { httpMetadata: { contentType: 'application/json' } });
  await put();
  try {
    const from = String(env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim(), text = [m.message, '', `Name: ${m.name}`, m.phone && `Phone: ${m.phone}`, `Email: ${m.email}`, '', `Sent from the 360 tour "${tour.title}".`].filter((x) => x !== '' || true).filter((x) => x !== undefined && x !== false).join('\n');
    const res = await graphCall(await graphToken(env), 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message: { subject: `${tour.title}: message from ${m.name}`, body: { contentType: 'Text', content: text },
      toRecipients: [{ emailAddress: { address: tour.form_to } }], replyTo: [{ emailAddress: { address: m.email, name: m.name } }] }, saveToSentItems: false });
    if (res && res.ok === false) throw new Error('mail ' + res.status);
    rec.sent = true; await put(); log([['click', 'Contact Form: delivered']]); return out({ ok: true });
  } catch (e) { console.error('tour message not emailed:', String(e && e.message || e).slice(0, 200)); return out({ ok: false }, 502); }
}
