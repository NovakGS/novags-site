// SignWell embedded signing for quotes under In Progress on a company portal (Gregg, Dec 22: he picked SignWell so agents
// sign the Land Access Consent and SOW-Quote inside the portal). NOT LIVE YET: everything here does nothing until Gregg
// has a SignWell API account and adds its key in Cloudflare Pages (Settings > Variables and Secrets):
//
//   SIGNWELL_API_KEY      secret. From SignWell: Settings > API. With it set, the card shows Review and Sign.
//   SIGNWELL_WEBHOOK_ID   secret. The id of the webhook pointed at https://novakgs.com/api/signwell; used to check that an
//                         event really came from SignWell (HMAC-SHA256 of "<type>@<time>", keyed with this id).
//   SIGNWELL_LIVE         on = real, legally binding documents (count toward the 25 free a month). Anything else = test
//                         documents (free, unlimited, marked as tests by SignWell). Starts in test.
//
// How it works:
//   1. The first time someone who may sign opens Review and Sign on the card, <portal>/_sign/<request> sends the SOW's PDF
//      (the one Make SOW kept, R2 _sowpdf/<job>/<request>.pdf) to SignWell as a new document with embedded signing, one
//      signer: the contact on Gregg's review. SignWell adds a signature page at the end (with_signature_page) until the
//      fields are placed on the PDF's own signature lines (see SIGNING FIELDS below). Kept in R2 _sign/<job>/<request>.json.
//   2. The card opens SignWell's signing window in the page (https://static.signwell.com/assets/embedded.js).
//   3. SignWell posts document_completed to /api/signwell; the signed PDF is saved to R2 _signedpdf/<job>/<request>.pdf
//      and the card reads Signed. Making the SOW again after that doesn't change the signed copy.
//   Making the SOW again before it's signed starts a fresh document the next time Review and Sign is opened.
//
// Who may sign: the agent who sent the request; or, for a request sent with the portal's shared password (no agent),
// anyone who sees the card. Gregg's admin view can open it to check it, in test mode only.
//
// SIGNING FIELDS: SignWell can place the signature and date on the PDF's own lines with `fields` (x, y, page,
// recipient_id, type). client-order/sow/sow-pdf.js knows where those lines are; once there's a key to test with, it can
// save their positions with the PDF and this file can send them in place of the extra signature page.
const API = 'https://www.signwell.com/api/v1';
export const signwellOn = (env) => !!String(env.SIGNWELL_API_KEY || '').trim();
const live = (env) => String(env.SIGNWELL_LIVE || '').trim().toLowerCase() === 'on';
export const signKey = (job, ref) => `_sign/${job}/${ref}.json`;
export const signedPdfKey = (job, ref) => `_signedpdf/${job}/${ref}.pdf`;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function api(env, method, path, body) {
  const res = await fetch(API + path, { method, headers: { 'X-Api-Key': String(env.SIGNWELL_API_KEY).trim(), Accept: 'application/json',
    ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

// The signing state of one request: null (not started), or { id, url, test, made, status: 'sent' | 'completed', ... }
export async function signState(bucket, job, ref) {
  const o = await bucket.get(signKey(job, ref)); return o ? o.json().catch(() => null) : null;
}

// Starts (or reuses) the SignWell document for a request and returns { ok, url } for the signing window, or
// { ok: true, done: true } when it's already signed, or { ok: false, error }.
export async function startSigning(env, bucket, { job, ref, review, rec, admin = false }) {
  if (!signwellOn(env)) return { ok: false, error: 'Signing isn’t set up yet.' };
  if (admin && live(env)) return { ok: false, error: 'Your admin view opens signing in test mode only.' };
  const s = await signState(bucket, job, ref);
  if (s && s.status === 'completed') return { ok: true, done: true };
  // reuse the document while it's for the same SOW (Make SOW again changes review.made)
  if (s && s.id && s.made === review.made && s.test === !live(env)) {
    const g = await api(env, 'GET', `/documents/${encodeURIComponent(s.id)}`);
    const r = g.ok && g.data && Array.isArray(g.data.recipients) ? g.data.recipients[0] : null;
    if (g.ok && g.data && g.data.status && /complete/i.test(g.data.status)) return { ok: true, done: true };
    if (r && r.embedded_signing_url) return { ok: true, url: r.embedded_signing_url };
  }
  const pdf = await bucket.get(`_sowpdf/${job}/${ref}.pdf`);
  if (!pdf) return { ok: false, error: 'The quote’s PDF isn’t saved yet, so it can’t be signed here. Gregg can make the SOW again to add it.' };
  const v = (review && review.review) || {}, o = (rec && rec.order) || {};
  const email = EMAIL_OK.test(String(v.email || '').trim()) ? String(v.email).trim() : String(o.email || '').trim();
  const name = String(v.name || o.name || '').trim();
  if (!EMAIL_OK.test(email) || !name) return { ok: false, error: 'The quote has no signer name and email yet. Call or text Gregg at 608-820-0224.' };
  const fileName = String(review.pdf || 'Land Access Consent and SOW-Quote.pdf').replace(/[^\w .,()-]/g, '').slice(0, 120) || 'Quote.pdf';
  const c = await api(env, 'POST', '/documents', {
    test_mode: !live(env),
    name: `${(review.card && review.card.name) || 'Quote'}: Land Access Consent and SOW-Quote`.slice(0, 200),
    files: [{ name: fileName, file_base64: b64(await pdf.arrayBuffer()) }],
    recipients: [{ id: '1', name, email }],
    embedded_signing: true,
    embedded_signing_notifications: true,    // so the signer gets SignWell's copy of the signed document (check in test mode)
    with_signature_page: true,               // until the fields go on the PDF's own lines (SIGNING FIELDS above)
    reminders: false,
    allow_decline: false,
    custom_requester_name: 'Gregg, Novak Geospatial Solutions',
    metadata: { job, ref },
  });
  const r = c.ok && c.data && Array.isArray(c.data.recipients) ? c.data.recipients[0] : null;
  if (!c.ok || !c.data || !c.data.id || !r || !r.embedded_signing_url) {
    console.error('SignWell create failed:', c.status, JSON.stringify(c.data).slice(0, 500));
    return { ok: false, error: 'Signing couldn’t start just now. Please try again in a minute.' };
  }
  await bucket.put(signKey(job, ref), JSON.stringify({ id: c.data.id, test: !live(env), made: review.made, status: 'sent', at: new Date().toISOString(), signer: email }, null, 2),
    { httpMetadata: { contentType: 'application/json' } });
  return { ok: true, url: r.embedded_signing_url };
}

// checks that a webhook event came from SignWell
export async function eventOk(env, event) {
  const id = String(env.SIGNWELL_WEBHOOK_ID || '').trim();
  if (!id || !event || !event.type || !event.time || typeof event.hash !== 'string') return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(id), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${event.type}@${event.time}`)));
  const want = [...mac].map((b) => b.toString(16).padStart(2, '0')).join(''), got = event.hash.toLowerCase();
  if (want.length !== got.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}

// document_completed: marks the request signed and keeps the signed PDF
export async function onCompleted(env, bucket, doc) {
  const md = (doc && doc.metadata) || {}, job = String(md.job || ''), ref = String(md.ref || '');
  if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(job) || !/^[\w-]{10,80}$/.test(ref)) return false;
  const s = await signState(bucket, job, ref);
  if (!s || s.id !== doc.id) return false;   // only the document this site started for that request
  const p = await fetch(`${API}/documents/${encodeURIComponent(doc.id)}/completed_pdf?url_only=false`, { headers: { 'X-Api-Key': String(env.SIGNWELL_API_KEY).trim() } });
  if (p.ok) await bucket.put(signedPdfKey(job, ref), await p.arrayBuffer(), { httpMetadata: { contentType: 'application/pdf' } });
  await bucket.put(signKey(job, ref), JSON.stringify({ ...s, status: 'completed', completed: new Date().toISOString(), signedPdf: p.ok }, null, 2),
    { httpMetadata: { contentType: 'application/json' } });
  return true;
}
