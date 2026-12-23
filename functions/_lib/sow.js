// Quote requests on the admin page (Gregg, Dec 20: "each portal quote request should open as an editable review form").
//
//   /clients/admin/requests/                 every order sent from a client page or portal, newest first
//   /clients/admin/requests/<job>/<order>/   one order as an editable form, with Make SOW: the Land Access Consent and the
//                                            Scope of Work and Quote as one PDF, made in the browser (client-order/sow/)
//   POST .../<order>/save                    keeps the edited form in R2 as _sow/<job>/<order>.json. Make SOW also keeps the
//                                            request's In Progress card for its company portal there (Gregg, Dec 21: "can we
//                                            build it in that it then goes directly into the 'in progress' listings (left pane)
//                                            on it's company portal?"); functions/_lib/agents.js shows it. Save Without Making
//                                            keeps the card from the last Make SOW, if there was one.
//   POST .../<order>/pdf                     keeps the PDF Make SOW just made in R2 as _sowpdf/<job>/<order>.pdf, so its portal card
//                                            gets a View the Quote PDF link (Gregg, Dec 22: "when it creates the SOW, just have a
//                                            link to it populate on the quotes panel"). Making the SOW again replaces it.
//   POST .../<order>/delete                  takes the request off these pages (Gregg, Dec 21: "add a delete function so i can
//                                            delete certain quotes"): its order copy and saved review move to _deleted/<job>/<order>.json,
//                                            which no page reads, so one deleted by mistake can still be brought back by hand.
//                                            The SharePoint Quote Requests row is left as it is.
//
// Orders are the copies the order form keeps in R2 (_orders/<job>/<order>.json). They are only read here, never changed,
// except by Delete.
// Nothing on these pages is sent to a client: Gregg downloads the PDF and sends it with Dropbox Sign himself. The PDF on the
// company portal's quote card can only be opened by the people who see that card.
// Prices are the portal's (portal_pricing.json, a copy of 99_Tools\RE_Forms\portal_pricing.json). The portal's own prices are in
// client-order/order-hub.js: change all three together.
import PRICES from './portal_pricing.json';
import { PORTAL_PROJECTS, cardRequest, isSowCard, sowPdfKey } from './agents.js';
import { PORTAL_BY_JOB } from './company-portals.js';
import { sendReviewEmail, reviewEmailNote } from './sow-email.js';
import { signwellOn } from './signwell.js';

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
const parts = (k) => { const [, job, f] = k.split('/'); return { job, ref: String(f || '').replace(/\.json$/, '') }; };
// Which requests fill a quote card on a company portal right now (functions/_lib/agents.js projectCards: the newest request of
// that portal whose details mention the card's words). Deleting one of these changes or empties that card, so Delete says so.
async function cardFeeds(bucket, list) {
  const out = new Map();
  await Promise.all(Object.entries(PORTAL_PROJECTS).map(async ([job, cards]) => {
    const want = cards.filter((p) => p.order && !p.quote);
    if (!want.length) return;
    const recs = (await Promise.all(list.filter((x) => x.job === job).map(async (x) => ({ ...x, rec: await readJson(bucket, `_orders/${job}/${x.ref}.json`) }))))
      .filter((x) => x.rec && x.rec.order).sort((a, b) => String(b.rec.at).localeCompare(String(a.rec.at)));
    want.forEach((p) => {
      const hit = cardRequest(p, recs);
      if (hit) out.set(`${job}/${hit.ref}`, p.name);
    });
  }));
  return out;
}
async function newest(bucket, n) {
  const [orders, reviews] = await Promise.all([keysUnder(bucket, '_orders/'), keysUnder(bucket, '_sow/')]), saved = new Set(reviews.map((k) => k.slice(5)));
  const list = orders.map(parts).filter((x) => JOB_RE.test(x.job || '') && REF_RE.test(x.ref)).sort((a, b) => b.ref.localeCompare(a.ref));
  const [rows, feeds] = await Promise.all([Promise.all(list.slice(0, n).map(async (x) => ({ ...x, rec: await readJson(bucket, `_orders/${x.job}/${x.ref}.json`),
    review: saved.has(`${x.job}/${x.ref}.json`) ? await readJson(bucket, `_sow/${x.job}/${x.ref}.json`) : null }))), cardFeeds(bucket, list).catch(() => new Map())]);
  return { rows: rows.filter((x) => x.rec && x.rec.order).map((x) => ({ ...x, card: feeds.get(`${x.job}/${x.ref}`) || '' })), total: list.length };
}
const number = (rec) => (rec.sharepoint && rec.sharepoint.ok && rec.sharepoint.id ? `QR-${rec.sharepoint.id}` : `QR-${String(rec.at).slice(5, 16).replace(/\D/g, '')}`);
const title = (o) => o.landowner || o.address || o.name;
// the In Progress card a made SOW puts on its company portal (none when a hand-written card already reads this request)
const sowCardName = (job, review, card) => (!card && PORTAL_BY_JOB[job] && isSowCard(review) ? review.card.name : '');
// the Delete button: the confirm box reads what to say from these. card: the hand-written portal card this request fills;
// made: the portal card its SOW put there
const delBtn = (job, ref, rec, card, back, made = '') => `<button type="button" class="pill del" data-del="${reviewPath(job, ref)}delete" data-back="${back}"
  data-name="${esc(title(rec.order))}" data-no="${esc(number(rec))}" data-when="${esc(when(rec.at))}" data-card="${esc(card || '')}" data-made="${esc(made)}">Delete</button>`;
// one confirm box per page, opened by any Delete button on it
const DELETE_UI = `<style>
  .pill.del:hover { border-color:#c0392b; color:#c0392b; } .pill.red { background:#c0392b; border-color:#c0392b; color:#fff; font-weight:600; } .pill.red:hover { filter:brightness(1.08); color:#fff; }
  dialog.nv-del { border:0; border-radius:14px; padding:22px; max-width:460px; width:calc(100% - 32px); box-shadow:0 18px 50px rgba(0,0,0,.25); color:var(--ink); }
  dialog.nv-del::backdrop { background:rgba(12,16,20,.55); } dialog.nv-del h2 { margin:0 0 10px; font-size:20px; } dialog.nv-del p { margin:0 0 10px; font-size:15px; line-height:1.45; }
  dialog.nv-del .card-warn { background:#fff6ee; border:1px solid #f6c9a4; border-radius:10px; padding:10px 12px; font-size:14px; }
  dialog.nv-del .go { display:flex; gap:10px; justify-content:flex-end; margin-top:16px; } dialog.nv-del .go .pill { padding:9px 16px; font-size:14px; }
  @media (max-width:760px) { dialog.nv-del .go .pill { flex:1; text-align:center; min-height:44px; } }
</style>
<dialog class="nv-del" id="nv-del"><form method="post"><input type="hidden" name="back"><h2>Delete This Quote Request?</h2>
  <p><b data-f="name"></b><br><span class="muted" data-f="line"></span></p>
  <p>It comes off your Quote Requests list and its saved review goes with it. This can’t be undone from here.</p>
  <p class="card-warn" data-f="card" hidden></p>
  <p class="muted">The row in your SharePoint Quote Requests list stays as it is.</p>
  <div class="go"><button type="button" class="pill" value="keep" data-f="keep">Keep It</button><button type="submit" class="pill red">Delete Request</button></div></form></dialog>
<script>(()=>{const d=document.getElementById('nv-del');if(!d)return;const f=d.querySelector('form'),q=(n)=>d.querySelector('[data-f="'+n+'"]');
document.addEventListener('click',(e)=>{const b=e.target.closest('button[data-del]');if(!b)return;f.action=b.dataset.del;f.back.value=b.dataset.back;
q('name').textContent=b.dataset.name;q('line').textContent=b.dataset.no+' · sent '+b.dataset.when;const c=q('card');
c.hidden=!b.dataset.card&&!b.dataset.made;c.textContent=b.dataset.card?'This request fills the '+b.dataset.card+' quote card on the company portal. Once it’s gone, the card shows the next newest request that matches, or no quote if there isn’t one.':b.dataset.made?'Its SOW put the '+b.dataset.made+' card under In Progress on the company portal. Deleting the request takes that card off.':'';
d.showModal();});q('keep').addEventListener('click',()=>d.close());
f.addEventListener('submit',()=>{f.querySelectorAll('button').forEach((x)=>{x.disabled=true;});});})();</script>`;
function table(rows, back = 'list') {
  return `<div class="card"><table><thead><tr><th>Request</th><th>Package</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(({ job, ref, rec, review, card }) => {
    const o = rec.order;
    return `<tr><td><b>${esc(title(o))}</b><div class="muted">${esc([o.name, o.company].filter(Boolean).join(', '))}</div><div class="muted">${esc(number(rec))} · ${when(rec.at)}${rec.admin ? ' · sent from your admin view' : ''}</div></td>
      <td>${esc(String(o.pkg || '').split(' (')[0])}${o.addOn3d ? ' + 3D' : ''}<div class="muted">${[o.acres && `${esc(o.acres)} acres`, o.estimate && `estimate ${esc(o.estimate)}`].filter(Boolean).join(' · ')}</div>${signedText(o) ? `<div class="muted">Listing signed: ${esc(signedText(o))}</div>` : ''}</td>
      <td>${review ? (review.made ? `PDF made ${when(review.made)}` : `Review saved ${when(review.saved)}`) : 'New'}${sowCardName(job, review, card) ? '<div class="muted">In Progress on the portal</div>' : ''}${rec.sharepoint && rec.sharepoint.ok ? '' : '<div class="muted">Not in SharePoint</div>'}</td>
      <td><div class="acts"><a class="pill o" href="${reviewPath(job, ref)}">Review</a>${delBtn(job, ref, rec, card, back, sowCardName(job, review, card))}</div></td></tr>`;
  }).join('') || '<tr><td colspan="4" class="muted">No requests yet.</td></tr>'}</tbody></table></div>${rows.length ? DELETE_UI : ''}`;
}

// the block at the top of the admin home page
export async function requestsBlock(bucket, flash = '') {
  const { rows, total } = await newest(bucket, 5);
  return `<h2 style="margin-top:0">Quote Requests</h2>${flash}<p class="sub">Orders sent from client pages and portals. Review one to fix the details and make its Consent and SOW PDF.${total > rows.length ? ` <a href="/clients/admin/requests/">See all ${total}</a>` : ''}</p><div style="margin-bottom:34px">${table(rows, 'home')}</div>`;
}
// the line shown after a delete (?deleted=QR-5)
export function deletedNote(url) {
  const no = String(url.searchParams.get('deleted') || '');
  return /^QR-\d{1,12}$/.test(no) ? `<p class="note">${esc(no)} was deleted.</p>` : '';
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
// Listing status and timing from the Step 1 form, for flight planning (Gregg, Dec 22: "asks if the listing agent already has
// the listing signed to them, or if not, what the estimated timeline would be")
const signedText = (o) => (o.listingSigned === 'Yes, Signed' ? 'Yes' : o.listingSigned === 'Not Yet' ? `Not yet${o.signTimeline ? `, expected ${o.signTimeline.toLowerCase()}` : ''}` : '');
function timingCard(o) {
  const rows = [['Listing signed to the agent', signedText(o) || 'Not asked (sent before Dec 22)'], ['Listing status', o.listStatus], ['Target listing date', o.listDate]].filter(([, v]) => v);
  return `<div class="card" style="max-width:900px;margin-bottom:16px;padding:16px"><h2 style="margin-top:0">Listing and Timing</h2><table><tbody>${rows.map(([k, v]) => `<tr><td class="muted" style="width:40%">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</tbody></table></div>`;
}
function reviewPage(job, ref, rec, review, card, env = {}) {
  const o = rec.order, today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const discount = PRICES.agreed_discounts.find((x) => x.source === `client:${job}` && today <= x.through) || null;
  const { agreed_discounts, _source, ...prices } = PRICES;
  const data = { order: o, review: review ? review.review : null, prices, discount, quoteNo: number(rec), saveUrl: reviewPath(job, ref) + 'save', pdfUrl: reviewPath(job, ref) + 'pdf',
    portal: PORTAL_BY_JOB[job] ? `${PORTAL_BY_JOB[job].admin}’s company` : '' };
  return `${CSS}<p class="muted"><a href="/clients/admin/requests/">← All Quote Requests</a></p><h1>${esc(title(o))}</h1>
  <p class="sub">${esc(number(rec))} · sent ${when(rec.at)}${rec.admin ? ' from your admin view' : ''} · client saw ${esc(o.estimate || 'no estimate')}${review ? ` · review saved ${when(review.saved)}` : ''}</p>
  ${timingCard(o)}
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
      <div class="w" id="dealrow">${tick('exp_at_read', 'First listing deal: ‘Experience’ the Land Package for ‘Read’ the Land Package price')}</div>
      ${inp('list_price', 'Listing price', 'inputmode="decimal"')}${inp('miles', 'Round-trip miles (blank = included up to 50)', 'inputmode="decimal"')}
      ${inp('delivery', 'Target delivery (optional)', 'placeholder="January 4, 2027"')}${inp('job', 'Job number (optional)', 'placeholder="26-247"')}</div>
      <table style="margin-top:14px"><tbody id="lines"></tbody></table></div>
    <div class="card"><h2>4. Make the PDF</h2><ul class="checks" id="checks"></ul>
      <div class="go"><button type="button" class="pill o" id="make" disabled>Make SOW</button><button type="button" class="pill" id="save">Save Without Making</button></div>
      <p class="muted" id="msg" role="status"></p><p id="done" hidden><a id="open" target="_blank" rel="noopener">Open the PDF</a> · <a id="file"></a></p>
      <p class="muted">One PDF: Land Access Consent, then Scope of Work and Quote. Nothing is sent to the client. Upload it to Dropbox Sign yourself.</p>${PORTAL_BY_JOB[job] ? `<p class="muted">Make SOW also puts this quote, with a View the Quote PDF link, under In Progress on ${esc(PORTAL_BY_JOB[job].admin)}’s company portal, where only you, the portal password, its agency admins and the agent who sent the request see it.${sowCardName(job, review, card) ? ' It’s there now.' : ''}</p><p class="muted">${esc(reviewEmailNote(review && review.emailed, env))}</p>` : ''}</div>
  </form>
  ${o.notes ? `<div class="card" style="max-width:900px;margin-top:16px;padding:16px"><h2 style="margin-top:0">Client’s Notes</h2><p style="white-space:pre-wrap;margin:0">${esc(o.notes)}</p></div>` : ''}
  <div class="card" style="max-width:900px;margin-top:16px;padding:16px"><h2 style="margin-top:0">Delete This Request</h2>
    <p class="muted" style="margin:0 0 12px">Takes it off your Quote Requests list, with its saved review${sowCardName(job, review, card) ? ' and its card under In Progress on the company portal' : ''}.</p>${delBtn(job, ref, rec, card, 'review', sowCardName(job, review, card))}</div>${DELETE_UI}
  <script type="application/json" id="sow-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script type="module" src="/client-order/sow/sow-form.js?v=20261223a"></script>`;
}

// The signature and date lines Make SOW sends (PDF points), checked: at most 4, numbers inside a letter page.
function cleanSignLines(a) {
  if (!Array.isArray(a)) return null;
  const n = (v, lo, hi) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? Math.round(+v * 100) / 100 : null);
  return a.slice(0, 4).map((l) => (l && typeof l === 'object' ? { page: n(l.page, 1, 40), x0: n(l.x0, 0, 612), x1: n(l.x1, 0, 612), sigY: n(l.sigY, 0, 792), dateY: n(l.dateY, 0, 792),
    sh: n(l.sh, 4, 80), rh: n(l.rh, 4, 60), pageH: n(l.pageH, 100, 2000), pageW: n(l.pageW, 100, 2000) } : null))
    .filter((l) => l && Object.values(l).every((v) => v !== null) && l.x1 > l.x0 && Number.isInteger(l.page));
}
// The portal card sent with Make SOW (client-order/sow/sow-form.js portalCard), kept to plain text, short lists and numbers.
function cleanCard(c) {
  if (!c || typeof c !== 'object') return null;
  const t = (v, n = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const q = c.quote && typeof c.quote === 'object' ? c.quote : {};
  const lines = (Array.isArray(q.lines) ? q.lines : []).slice(0, 14).filter((l) => Array.isArray(l) && t(l[0])).map((l) => [t(l[0], 80), t(l[1], 400)]);
  let left = 3000;   // points in the outline
  const shape = (Array.isArray(c.shape) ? c.shape : []).slice(0, 60).map((r) => (Array.isArray(r) ? r : [])
    .filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]) && Math.abs(+p[0]) <= 180 && Math.abs(+p[1]) <= 90)
    .map((p) => [Math.round(+p[0] * 1e5) / 1e5, Math.round(+p[1] * 1e5) / 1e5])).filter((r) => r.length >= 3 && (left -= r.length) >= 0);
  const d = q.discount && typeof q.discount === 'object' && t(q.discount.label) ? { label: t(q.discount.label, 120), amount: t(q.discount.amount, 30) } : null;
  const name = t(c.name, 120);
  if (!name) return null;
  return { name, where: t(c.where), ac: t(c.ac), shape,
    quote: { lines, estimate: t(q.estimate, 30), estimateLabel: t(q.estimateLabel, 60), ...(d ? { discount: d } : {}), total: t(q.total, 30), totalLabel: t(q.totalLabel, 60), note: t(q.note, 300) } };
}

// rest: the path after /clients/admin/requests. Only called once the admin sign-in has been checked.
export async function requestsRoute(request, bucket, rest, { shell, cookie, redirect, plain, env = {} }) {
  const url = new URL(request.url), [job, ref, act] = rest;
  if (rest.length === 0) {
    if (request.method !== 'GET') return plain(405, 'Not allowed.');
    if (!url.pathname.endsWith('/')) return redirect('/clients/admin/requests/', [cookie]);
    const { rows, total } = await newest(bucket, 100);
    return shell('Quote Requests', `<p class="muted"><a href="/clients/admin/">← All Projects</a></p><h1>Quote Requests</h1>${deletedNote(url)}<p class="sub">${total > rows.length ? `The newest ${rows.length} of ${total} orders` : 'Every order'} sent from client pages and portals.</p>${table(rows)}`, cookie);
  }
  if (!JOB_RE.test(job) || !REF_RE.test(ref || '') || rest.length > 3) return plain(404, 'Not found.');
  const rec = await readJson(bucket, `_orders/${job}/${ref}.json`);
  if (!rec || !rec.order) return plain(404, 'That request was not found.');
  const key = `_sow/${job}/${ref}.json`;
  if (act === 'delete') {
    if (request.method !== 'POST') return plain(405, 'Not allowed.');
    if (request.headers.get('Origin') !== url.origin) return plain(403, 'Not allowed.');
    let back = 'list'; try { back = String((await request.formData()).get('back') || 'list'); } catch {}
    const review = await readJson(bucket, key), now = new Date().toISOString();
    // keep a copy where no page looks, then take it off the list
    await bucket.put(`_deleted/${job}/${ref}.json`, JSON.stringify({ deleted: now, order: rec, review }, null, 2), { httpMetadata: { contentType: 'application/json' } });
    const pdf = await bucket.get(sowPdfKey(job, ref));   // its SOW's PDF goes with it
    if (pdf) await bucket.put(`_deleted/${job}/${ref}.pdf`, await pdf.arrayBuffer(), { httpMetadata: { contentType: 'application/pdf' } });
    await bucket.delete([`_orders/${job}/${ref}.json`, key, sowPdfKey(job, ref)]);
    const q = `?deleted=${encodeURIComponent(number(rec))}`;
    return redirect(back === 'home' ? `/clients/admin/${q}` : `/clients/admin/requests/${q}`, [cookie]);
  }
  if (act === 'pdf' && request.method === 'POST') {
    const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    if (request.headers.get('Origin') !== url.origin) return out({ ok: false }, 403);
    if (!/^application\/pdf\b/i.test(request.headers.get('Content-Type') || '')) return out({ ok: false }, 415);
    const buf = await request.arrayBuffer();
    if (buf.byteLength > 15 * 1024 * 1024) return out({ ok: false }, 413);
    if (buf.byteLength < 100 || new TextDecoder().decode(new Uint8Array(buf, 0, 5)) !== '%PDF-') return out({ ok: false }, 400);
    await bucket.put(sowPdfKey(job, ref), buf, { httpMetadata: { contentType: 'application/pdf' } });
    return out({ ok: true });
  }
  if (act === 'save' && request.method === 'POST') {
    const out = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    const origin = request.headers.get('Origin'); if (origin !== url.origin) return out({ ok: false }, 403);
    const text = await request.text(); if (text.length > 120000) return out({ ok: false }, 413);
    let j; try { j = JSON.parse(text); } catch { return out({ ok: false }, 400); }
    if (!j || typeof j.review !== 'object' || !j.review) return out({ ok: false }, 400);
    const review = Object.fromEntries(Object.entries(j.review).slice(0, 40).map(([k, v]) => [String(k).slice(0, 40), typeof v === 'boolean' ? v : String(v ?? '').slice(0, 6000)]));
    const now = new Date().toISOString(), old = await readJson(bucket, key);
    const card = j.made ? cleanCard(j.card) : (old && old.card) || null;
    // the PDF this Make SOW kept (POST .../pdf just before); one from an earlier SOW no longer matches, so it goes
    let pdf = j.made ? String(j.pdf || '').replace(/[^\w .,()-]/g, '').slice(0, 120) : (old && old.pdf) || '';
    if (j.made && pdf && !(await bucket.head(sowPdfKey(job, ref)))) pdf = '';
    if (j.made && !pdf) await bucket.delete(sowPdfKey(job, ref));
    // where the PDF's signature and date lines are, for SignWell (client-order/sow/sow-pdf.js signLines); they go with the PDF
    const signLines = j.made && pdf ? cleanSignLines(j.signLines) : !j.made && old ? old.signLines : null;
    const saved = { review, saved: now, made: j.made ? now : (old && old.made) || '', ...(card ? { card } : {}), ...(pdf ? { pdf } : {}),
      ...(signLines && signLines.length ? { signLines } : {}), ...(old && old.emailed ? { emailed: old.emailed } : {}) };
    await bucket.put(key, JSON.stringify(saved, null, 2), { httpMetadata: { contentType: 'application/json' } });
    // the "quote is ready" email to the agent, once its card is on the company portal (functions/_lib/sow-email.js; off
    // until SOW_REVIEW_EMAIL is set)
    let email = '';
    if (j.made && card && PORTAL_BY_JOB[job]) {
      const e = await sendReviewEmail(env, { origin: url.origin, job, ref, rec, review: saved, signing: signwellOn(env) });
      // a real send stays on record (a later test or failed send doesn't replace it), so it never goes twice
      if (!e.again && !(saved.emailed && saved.emailed.sent && saved.emailed.mode === 'on')) {
        saved.emailed = e;
        try { await bucket.put(key, JSON.stringify(saved, null, 2), { httpMetadata: { contentType: 'application/json' } }); } catch {}
      }
      email = e.again ? `The “quote is ready” email already went to ${e.to}, so it wasn’t sent again.` : reviewEmailNote(e, env);
    }
    return out({ ok: true, ...(email ? { email } : {}) });
  }
  if (act || request.method !== 'GET') return plain(404, 'Not found.');
  if (!url.pathname.endsWith('/')) return redirect(reviewPath(job, ref), [cookie]);
  const feeds = await cardFeeds(bucket, (await keysUnder(bucket, `_orders/${job}/`)).map(parts)).catch(() => new Map());
  return shell('Quote Request', reviewPage(job, ref, rec, await readJson(bucket, key), feeds.get(`${job}/${ref}`), env), cookie);
}

// The alert email's link when you aren't signed in: the page is remembered for 15 minutes and opens right after sign-in.
const NEXT = 'nv_next';
export const rememberRequest = (rest) => (rest.length === 3 && rest[0] === 'requests' && JOB_RE.test(rest[1]) && REF_RE.test(rest[2])
  ? [`${NEXT}=${rest[1]}/${rest[2]}; Path=/clients/; Max-Age=900; HttpOnly; Secure; SameSite=Lax`] : []);
export function rememberedRequest(value) {
  const [job, ref] = String(value || '').split('/');
  return JOB_RE.test(job || '') && REF_RE.test(ref || '') ? { to: reviewPath(job, ref), clear: `${NEXT}=; Path=/clients/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } : null;
}
