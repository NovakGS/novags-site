// Quote requests on the admin page (Gregg, Dec 20: "each portal quote request should open as an editable review form").
//
//   /clients/admin/requests/                 every order sent from a client page or portal, newest first
//   /clients/admin/requests/<job>/<order>/   one order as an editable form, with Make SOW: the Land Access Consent and the
//                                            Scope of Work and Quote as one PDF, made in the browser (client-order/sow/)
//   POST .../<order>/save                    keeps the edited form in R2 as _sow/<job>/<order>.json
//
// Orders are the copies the order form keeps in R2 (_orders/<job>/<order>.json). They are only read here, never changed.
// Nothing on these pages goes to a client: Gregg downloads the PDF and sends it with Dropbox Sign himself.
// Prices are the portal's (portal_pricing.json, a copy of 99_Tools\RE_Forms\portal_pricing.json). The portal's own prices are in
// client-order/order-hub.js: change all three together.
import PRICES from './portal_pricing.json';

const REF_RE = /^[\w-]{10,80}$/, JOB_RE = /^[a-z0-9][a-z0-9-]{2,80}$/;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (at) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
export const reviewPath = (job, ref) => `/clients/admin/requests/${job}/${ref}/`;

const readJson = async (bucket, key) => { const o = await bucket.get(key); return o ? o.json().catch(() => null) : null; };
async function keysUnder(bucket, prefix) {
  const out = []; let cursor;
  do { const l = await bucket.list({ prefix, limit: 1000, cursor }); (l.objects || []).forEach((o) => out.push(o.key)); cursor = l.truncated ? l.cursor : undefined; } while (cursor);
  return out;
}
async function newest(bucket, n) {
  const parts = (k) => { const [, job, f] = k.split('/'); return { job, ref: String(f || '').replace(/\.json$/, '') }; };
  const [orders, reviews] = await Promise.all([keysUnder(bucket, '_orders/'), keysUnder(bucket, '_sow/')]), saved = new Set(reviews.map((k) => k.slice(5)));
  const list = orders.map(parts).filter((x) => JOB_RE.test(x.job || '') && REF_RE.test(x.ref)).sort((a, b) => b.ref.localeCompare(a.ref));
  const rows = await Promise.all(list.slice(0, n).map(async (x) => ({ ...x, rec: await readJson(bucket, `_orders/${x.job}/${x.ref}.json`),
    review: saved.has(`${x.job}/${x.ref}.json`) ? await readJson(bucket, `_sow/${x.job}/${x.ref}.json`) : null })));
  return { rows: rows.filter((x) => x.rec && x.rec.order), total: list.length };
}
const number = (rec) => (rec.sharepoint && rec.sharepoint.ok && rec.sharepoint.id ? `QR-${rec.sharepoint.id}` : `QR-${String(rec.at).slice(5, 16).replace(/\D/g, '')}`);
function table(rows) {
  return `<div class="card"><table><thead><tr><th>Request</th><th>Package</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(({ job, ref, rec, review }) => {
    const o = rec.order;
    return `<tr><td><b>${esc(o.landowner || o.address || o.name)}</b><div class="muted">${esc([o.name, o.company].filter(Boolean).join(', '))}</div><div class="muted">${esc(number(rec))} · ${when(rec.at)}${rec.admin ? ' · sent from your admin view' : ''}</div></td>
      <td>${esc(String(o.pkg || '').split(' (')[0])}${o.addOn3d ? ' + 3D' : ''}<div class="muted">${[o.acres && `${esc(o.acres)} acres`, o.estimate && `estimate ${esc(o.estimate)}`].filter(Boolean).join(' · ')}</div></td>
      <td>${review ? (review.made ? `PDF made ${when(review.made)}` : `Review saved ${when(review.saved)}`) : 'New'}${rec.sharepoint && rec.sharepoint.ok ? '' : '<div class="muted">Not in SharePoint</div>'}</td>
      <td><div class="acts"><a class="pill o" href="${reviewPath(job, ref)}">Review</a></div></td></tr>`;
  }).join('') || '<tr><td colspan="4" class="muted">No requests yet.</td></tr>'}</tbody></table></div>`;
}

// the block at the top of the admin home page
export async function requestsBlock(bucket) {
  const { rows, total } = await newest(bucket, 5);
  return `<h2 style="margin-top:0">Quote Requests</h2><p class="sub">Orders sent from client pages and portals. Review one to fix the details and make its Consent and SOW PDF.${total > rows.length ? ` <a href="/clients/admin/requests/">See all ${total}</a>` : ''}</p><div style="margin-bottom:34px">${table(rows)}</div>`;
}

const CSS = `<style>
  .sow { display:grid; gap:16px; max-width:900px; } .sow .card { padding:16px; overflow:visible; } .sow h2 { margin:0 0 12px; }
  .sow .g { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; } .sow .w { grid-column:1 / -1; }
  .sow label { display:block; font-size:13px; color:var(--mut); } .sow label.t { display:flex; gap:8px; align-items:center; color:var(--ink); font-size:14px; min-height:32px; }
  .sow input:not([type=checkbox]), .sow select, .sow textarea { display:block; width:100%; margin-top:4px; min-height:40px; padding:8px 10px; border:1px solid #cfd6dd; border-radius:8px; background:#fff; color:var(--ink); font:15px Roboto, system-ui, sans-serif; }
  .sow textarea { min-height:84px; resize:vertical; } .sow input[type=checkbox] { width:18px; height:18px; accent-color:var(--o); margin:0; } .sow .ticks { display:flex; flex-wrap:wrap; gap:4px 18px; }
  .sow td { padding:8px 6px; } .sow tr.total td { font-weight:700; background:#fdf1e9; } .sow .found { font-weight:600; margin:12px 0 4px; font-size:14px; }
  .sow ul.checks { margin:0; padding:0; list-style:none; font-size:14px; } .sow ul.checks li { padding:4px 0; } .sow .must { color:#c0392b; } .sow .see { color:#a34404; } .sow .fine { color:#25734a; }
  .sow .go { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:14px; } .sow button:disabled { opacity:.45; cursor:default; } .sow [hidden] { display:none !important; } .sow #make { padding:10px 20px; font-size:15px; }
  @media (max-width:760px) { .sow .g { grid-template-columns:1fr; } .sow input:not([type=checkbox]), .sow select, .sow textarea { font-size:16px; min-height:44px; } .sow .go .pill { flex:1; text-align:center; } }
</style>`;
const inp = (id, label, extra = '', cls = '') => `<label class="${cls}">${label}<input id="${id}" autocomplete="off" ${extra}></label>`;
const tick = (id, label) => `<label class="t"><input type="checkbox" id="${id}">${label}</label>`;
function reviewPage(job, ref, rec, review) {
  const o = rec.order, today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const discount = PRICES.agreed_discounts.find((x) => x.source === `client:${job}` && today <= x.through) || null;
  const { agreed_discounts, _source, ...prices } = PRICES;
  const data = { order: o, review: review ? review.review : null, prices, discount, quoteNo: number(rec), saveUrl: reviewPath(job, ref) + 'save' };
  return `${CSS}<p class="muted"><a href="/clients/admin/requests/">← All Quote Requests</a></p><h1>${esc(o.landowner || o.address || o.name)}</h1>
  <p class="sub">${esc(number(rec))} · sent ${when(rec.at)}${rec.admin ? ' from your admin view' : ''} · client saw ${esc(o.estimate || 'no estimate')}${review ? ` · review saved ${when(review.saved)}` : ''}</p>
  <form id="review" class="sow" novalidate>
    <div class="card"><h2>1. Contact (Signs the PDF)</h2><div class="g">${inp('name', 'Contact name')}${inp('company', 'Company')}${inp('email', 'Email', 'type="email"')}${inp('phone', 'Phone', 'type="tel"')}</div></div>
    <div class="card"><h2>2. Property and Land Access</h2><div class="g">
      <label class="w">Tax parcel numbers<textarea id="parcels" spellcheck="false"></textarea></label>
      ${inp('county', 'County (only if a number is in more than one)')}<div style="align-self:end"><button type="button" class="pill" id="find">Look Up Again</button></div>
      <div class="w"><div class="found" id="found"></div><table><tbody id="ptable"></tbody></table></div>
      ${inp('owner', 'Landowner (owner of record)')}${inp('title', 'Property name for the PDF title (optional)')}
      <label class="w">Access notes (printed on the Consent)<textarea id="notes"></textarea></label></div></div>
    <div class="card"><h2>3. Package and Price</h2><div class="g">
      <label class="w">Package<select id="package"></select></label>
      <div class="w ticks">${tick('map3d', '3D Interactive Parcel Map')}${tick('skip_see', 'Leave out Listing Media')}${tick('no_ground', 'No ground-level photos')}</div>
      ${inp('acres', 'Acres for the price', 'inputmode="decimal"')}${inp('package_price', 'Package price (blank = portal price)', 'inputmode="decimal" placeholder="Portal price"')}
      ${inp('discount_pct', 'Discount %', 'inputmode="decimal"')}${inp('discount_label', 'Discount name')}
      <div class="w" id="dealrow">${tick('exp_at_read', 'First listing deal: ‘Experience’ for the ‘Read’ price')}</div>
      ${inp('list_price', 'Listing price', 'inputmode="decimal"')}${inp('miles', 'Round-trip miles (blank = included up to 50)', 'inputmode="decimal"')}
      ${inp('delivery', 'Target delivery (optional)', 'placeholder="January 4, 2027"')}${inp('job', 'Job number (optional)', 'placeholder="26-247"')}</div>
      <table style="margin-top:14px"><tbody id="lines"></tbody></table></div>
    <div class="card"><h2>4. Make the PDF</h2><ul class="checks" id="checks"></ul>
      <div class="go"><button type="button" class="pill o" id="make" disabled>Make SOW</button><button type="button" class="pill" id="save">Save Without Making</button></div>
      <p class="muted" id="msg" role="status"></p><p id="done" hidden><a id="open" target="_blank" rel="noopener">Open the PDF</a> · <a id="file"></a></p>
      <p class="muted">One PDF: Land Access Consent, then Scope of Work and Quote. Nothing is sent to the client. Upload it to Dropbox Sign yourself.</p></div>
  </form>
  ${o.notes ? `<div class="card" style="max-width:900px;margin-top:16px;padding:16px"><h2 style="margin-top:0">Client’s Notes</h2><p style="white-space:pre-wrap;margin:0">${esc(o.notes)}</p></div>` : ''}
  <script type="application/json" id="sow-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script type="module" src="/client-order/sow/sow-form.js?v=20261220a"></script>`;
}

// rest: the path after /clients/admin/requests. Only called once the admin sign-in has been checked.
export async function requestsRoute(request, bucket, rest, { shell, cookie, redirect, plain }) {
  const url = new URL(request.url), [job, ref, act] = rest;
  if (rest.length === 0) {
    if (request.method !== 'GET') return plain(405, 'Not allowed.');
    if (!url.pathname.endsWith('/')) return redirect('/clients/admin/requests/', [cookie]);
    const { rows, total } = await newest(bucket, 100);
    return shell('Quote Requests', `<p class="muted"><a href="/clients/admin/">← All Projects</a></p><h1>Quote Requests</h1><p class="sub">${total > rows.length ? `The newest ${rows.length} of ${total} orders` : 'Every order'} sent from client pages and portals.</p>${table(rows)}`, cookie);
  }
  if (!JOB_RE.test(job) || !REF_RE.test(ref || '') || rest.length > 3) return plain(404, 'Not found.');
  const rec = await readJson(bucket, `_orders/${job}/${ref}.json`);
  if (!rec || !rec.order) return plain(404, 'That request was not found.');
  const key = `_sow/${job}/${ref}.json`;
  if (act === 'save' && request.method === 'POST') {
    const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    const origin = request.headers.get('Origin'); if (origin !== url.origin) return out({ ok: false }, 403);
    const text = await request.text(); if (text.length > 40000) return out({ ok: false }, 413);
    let j; try { j = JSON.parse(text); } catch { return out({ ok: false }, 400); }
    if (!j || typeof j.review !== 'object' || !j.review) return out({ ok: false }, 400);
    const review = Object.fromEntries(Object.entries(j.review).slice(0, 40).map(([k, v]) => [String(k).slice(0, 40), typeof v === 'boolean' ? v : String(v ?? '').slice(0, 6000)]));
    const now = new Date().toISOString(), old = await readJson(bucket, key);
    await bucket.put(key, JSON.stringify({ review, saved: now, made: j.made ? now : (old && old.made) || '' }, null, 2), { httpMetadata: { contentType: 'application/json' } });
    return out({ ok: true });
  }
  if (act || request.method !== 'GET') return plain(404, 'Not found.');
  if (!url.pathname.endsWith('/')) return redirect(reviewPath(job, ref), [cookie]);
  return shell('Quote Request', reviewPage(job, ref, rec, await readJson(bucket, key)), cookie);
}

// The alert email's link when you aren't signed in: the page is remembered for 15 minutes and opens right after sign-in.
const NEXT = 'nv_next';
export const rememberRequest = (rest) => (rest.length === 3 && rest[0] === 'requests' && JOB_RE.test(rest[1]) && REF_RE.test(rest[2])
  ? [`${NEXT}=${rest[1]}/${rest[2]}; Path=/clients/; Max-Age=900; HttpOnly; Secure; SameSite=Lax`] : []);
export function rememberedRequest(value) {
  const [job, ref] = String(value || '').split('/');
  return JOB_RE.test(job || '') && REF_RE.test(ref || '') ? { to: reviewPath(job, ref), clear: `${NEXT}=; Path=/clients/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } : null;
}
