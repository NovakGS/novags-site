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
//      signer: the contact on Gregg's review, signing on the PDF's own signature and date lines (SIGNING FIELDS below).
//      Kept in R2 _sign/<job>/<request>.json.
//   2. The card opens SignWell's signing window in the page (https://static.signwell.com/assets/embedded.js).
//   3. SignWell posts document_completed to /api/signwell; the signed PDF is saved to R2 _signedpdf/<job>/<request>.pdf
//      and the card reads Signed. Making the SOW again after that doesn't change the signed copy.
//   Making the SOW again before it's signed starts a fresh document the next time Review and Sign is opened.
//
// Who may sign: the agent who sent the request; or, for a request sent with the portal's shared password (no agent),
// anyone who sees the card. Gregg's admin view can open it to check it, in test mode only.
//
// SIGNING FIELDS (Gregg, Dec 22: "On the SOW's own lines"): the signature and date go on the PDF's own Signature and
// Date lines, on the Land Access Consent and on the Acceptance. client-order/sow/sow-pdf.js records where those lines are
// (PDF points, origin bottom left), Make SOW keeps them with the review as `signLines`, and signFields() turns them into
// SignWell `fields` (pixels, origin top left). SignWell's docs give field positions in pixels without saying how many
// pixels make a PDF point; this assumes 96 per inch (4/3 of a point), the usual for letter pages. If the test document
// shows the boxes off their lines, set SIGNWELL_PX_PER_PT (Pages > Settings > Variables) to the right number; no code
// change. A quote made before this change has no signLines and gets SignWell's extra signature page instead.
const API = 'https://www.signwell.com/api/v1';
export const signwellOn = (env) => !!String(env.SIGNWELL_API_KEY || '').trim();
const live = (env) => String(env.SIGNWELL_LIVE || '').trim().toLowerCase() === 'on';
export const signKey = (job, ref) => `_sign/${job}/${ref}.json`;
export const signedPdfKey = (job, ref) => `_signedpdf/${job}/${ref}.pdf`;
// signLines (PDF points) -> SignWell fields for recipient 1: a signature on each Signature line and the signing date,
// filled in by SignWell, on each Date line
export function signFields(env, lines) {
  const k = Number(env.SIGNWELL_PX_PER_PT) > 0 ? Number(env.SIGNWELL_PX_PER_PT) : 96 / 72;
  const px = (v) => Math.round(v * k);
  const out = [];
  (Array.isArray(lines) ? lines : []).forEach((l, i) => {
    const w = l.x1 - l.x0;
    out.push({ api_id: `sig_${i + 1}`, type: 'signature', recipient_id: '1', required: true, page: l.page,
      x: px(l.x0 + 2), y: px(l.pageH - l.sigY - (l.sh - 2)), width: px(w - 4), height: px(l.sh - 3) });
    out.push({ api_id: `date_${i + 1}`, type: 'date', recipient_id: '1', required: true, lock_sign_date: true, page: l.page,
      x: px(l.x0 + 2), y: px(l.pageH - l.dateY - (l.rh - 3)), width: px(Math.min(w - 4, 150)), height: px(l.rh - 4) });
  });
  return out;
}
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
  const fields = signFields(env, review.signLines);
  const fileName = String(review.pdf || 'Land Access Consent and SOW-Quote.pdf').replace(/[^\w .,()-]/g, '').slice(0, 120) || 'Quote.pdf';
  const c = await api(env, 'POST', '/documents', {
    test_mode: !live(env),
    name: `${(review.card && review.card.name) || 'Quote'}: Land Access Consent and SOW-Quote`.slice(0, 200),
    files: [{ name: fileName, file_base64: b64(await pdf.arrayBuffer()) }],
    recipients: [{ id: '1', name, email }],
    embedded_signing: true,
    embedded_signing_notifications: true,    // so the signer gets SignWell's copy of the signed document (check in test mode)
    // on the PDF's own lines when Make SOW saved where they are; otherwise SignWell's extra page (SIGNING FIELDS above)
    ...(fields.length ? { fields: [fields], with_signature_page: false } : { with_signature_page: true }),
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

// The admin page's check for a quote whose webhook may not have come (Gregg, Dec 22: QR-7 was signed, SignWell emailed
// that it was completed, and the admin page didn't say so). For a document this site started that is still marked sent, it
// asks SignWell; once SignWell says it's completed, it does what the webhook would have (onCompleted). Returns the state.
export async function syncSigned(env, bucket, job, ref, s) {
  if (!s || s.status !== 'sent' || !s.id || !signwellOn(env)) return s;
  try {
    const g = await api(env, 'GET', `/documents/${encodeURIComponent(s.id)}`);
    if (!g.ok || !g.data || !/complete/i.test(String(g.data.status || ''))) return s;
    if (await onCompleted(env, bucket, { ...g.data, id: s.id, metadata: { job, ref } })) return (await signState(bucket, job, ref)) || s;
  } catch (e) { console.error('SignWell check:', e && e.message ? e.message : e); }
  return s;
}

// The signing page, its own tab (Gregg, Dec 22: "can the pdf open in its own window for signing?"; inside the portal the
// signing frame landed under the listing cards and wouldn't scroll). GET <portal>/_sign/<request> serves this page; it asks
// the same address (POST) for the document and shows SignWell's signing window filling the rest of the screen. When it's
// signed it says so, refreshes the portal tab it came from, and links back to the quote's card.
const escH = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function signPage({ title = 'Quote', back = '/', message = '', status = 200, backLabel = 'Back to the Portal' } = {}) {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Review and Sign: ${escH(title)} | Novak Geospatial Solutions</title><link rel="icon" href="/favicon.ico" sizes="any">
<style>
  *{box-sizing:border-box} html,body{margin:0;height:100%;background:#f4f5f7;color:#1d232a;font:15px/1.45 Roboto,Arial,Helvetica,sans-serif}
  .bar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:14px;min-height:58px;padding:8px 16px;background:#fff;border-bottom:2px solid #e8711a}
  .bar img{height:34px;width:auto} .bar .t{flex:1;min-width:0} .bar .t b{display:block;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .bar .t small{color:#5f6b76;font-size:12.5px} .bar a{flex:none;color:#1d232a;text-decoration:none;border:1px solid #cfd6dd;border-radius:999px;padding:8px 14px;font-size:14px;font-weight:600}
  .bar a:hover{border-color:#e8711a;color:#c25a0c}
  #sw{height:calc(100vh - 60px);height:calc(100dvh - 60px);width:100%;background:#fff}
  #sw iframe{width:100%!important;height:100%!important;border:0}
  .msg{max-width:560px;margin:48px auto;padding:24px;background:#fff;border:1px solid #e1e5ea;border-radius:14px;text-align:center}
  .msg h1{font-size:22px;margin:0 0 8px} .msg p{margin:0 0 16px;color:#3d4650}
  .msg a{display:inline-block;background:#e8711a;color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:11px 20px}
  @media (max-width:600px){.bar img{display:none}.bar{gap:10px;padding:8px 10px}.bar a{padding:8px 12px}}
</style></head><body>
<div class="bar"><img src="/logo-light-v2.png?v=20261203" alt="Novak Geospatial Solutions"><div class="t"><b>Review and Sign: ${escH(title)}</b><small>Land Access Consent and Scope of Work and Quote</small></div><a href="${escH(back)}">${escH(backLabel)}</a></div>
${message ? `<div class="msg"><h1>${escH(message)}</h1><p><a href="${escH(back)}">${escH(backLabel)}</a></p></div>` : `<div id="sw"><div class="msg" id="wait"><h1>Opening the document…</h1><p>This takes a few seconds.</p></div></div>
<script src="https://static.signwell.com/assets/embedded.js"></script>
<script>
(function () {
  var back = ${JSON.stringify(back).replace(/</g, '\\u003c')}, backLabel = ${JSON.stringify(backLabel).replace(/</g, '\\u003c')}, box = document.getElementById('sw');
  function say(h, p) { box.innerHTML = '<div class="msg"><h1></h1><p></p><p><a></a></p></div>'; box.querySelector('h1').textContent = h; box.querySelectorAll('p')[0].textContent = p || ''; var a = box.querySelector('a'); a.href = back; a.textContent = backLabel; }
  function done() {
    say('Signed. Thank you!', 'Your signed copy opens from the quote\\u2019s PDF link once it\\u2019s ready. Gregg will be in touch to schedule the flights.');
    try { if (window.opener && window.opener.location.host === location.host) window.opener.location.reload(); } catch (e) {}
  }
  fetch(location.pathname, { method: 'POST', credentials: 'same-origin' })
    .then(function (r) { return r.json().catch(function () { return {}; }); })
    .then(function (j) {
      if (j.done) return done();
      if (!j.ok || !j.url) return say('Signing couldn\\u2019t open.', j.error || 'Please try again, or call or text Gregg at 608-820-0224.');
      if (!window.SignWellEmbed) return say('Signing couldn\\u2019t load.', 'Please reload this page.');
      box.innerHTML = '';
      new window.SignWellEmbed({ url: j.url, containerId: 'sw', allowClose: false, allowDecline: false, showHeader: true,
        events: { completed: done, error: function () { say('Signing couldn\\u2019t open.', 'Please reload this page.'); } } }).open();
    })
    .catch(function () { say('Signing couldn\\u2019t open.', 'Check your connection and reload this page.'); });
})();
</script>`}
</body></html>`;
  return new Response(page, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}
