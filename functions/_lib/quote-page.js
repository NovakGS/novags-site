// Quote pages for requests from the public Land Intelligence quote page (novakgs.com/land-intelligence/quote/), which
// have no company portal (Gregg, Dec 22: "Build it", for public requests: their own page with the stage badge and its
// date, the quote's PDF and Review and Sign, and the "quote is ready" email pointing there).
//
//   GET  /your-quote/<link>/        the requester's page: the property, the stage badge with the date it last changed
//                                   (functions/_lib/stages.js), and once Gregg makes the SOW, the quote, its PDF and
//                                   Review and Sign (functions/_lib/signwell.js, once SIGNWELL_API_KEY is set)
//   GET  /your-quote/<link>/pdf     the quote's PDF; the signed copy once it's signed
//   GET  /your-quote/<link>/sign    the signing page in its own tab (signwell.js signPage); POST asks for the document
//
// <link> is a random 32-character code made when the request comes in (functions/api/quote.js createLiQuote, shown on
// the thank-you screen) or, for a request sent before this, at its first Make SOW. Anyone with the link sees the page
// and can sign as the quote's contact, the same as a signing link in an email, so it is only ever given to the requester:
// on the thank-you screen and in the "quote is ready" email (functions/_lib/sow-email.js). R2 _qlink/<link>.json points to
// the request (_orders/li-quote/<request>.json). Deleting the request on the admin page takes the link down too.
import { STAGES, stageOf, stageDate, readStage } from './stages.js';
import { signwellOn, signState, syncSigned, startSigning, signedPdfKey, signPage } from './signwell.js';

export const PUBLIC_JOB = 'li-quote';
export const quoteLinkKey = (link) => `_qlink/${link}.json`;
export const quotePagePath = (link) => `/your-quote/${link}/`;
const LINK_RE = /^[A-Za-z0-9_-]{32}$/;
const readJson = async (bucket, key) => { const o = await bucket.get(key); return o ? o.json().catch(() => null) : null; };

// a new link for one request, kept in R2; returns the code
export async function newQuoteLink(bucket, job, ref) {
  const b = crypto.getRandomValues(new Uint8Array(24));
  const link = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await bucket.put(quoteLinkKey(link), JSON.stringify({ job, ref, at: new Date().toISOString() }, null, 2), { httpMetadata: { contentType: 'application/json' } });
  return link;
}
// the request's link: the one made with the request, else the one Make SOW made
export const linkOf = (rec, review) => (rec && LINK_RE.test(rec.link || '') ? rec.link : review && LINK_RE.test(review.link || '') ? review.link : '');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HDRS = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const TEL = '<a href="tel:+16088200224">608-820-0224</a>';
const pkgName = (v) => { const m = /^([^()]+?)\s*\(([^)]+)\)$/.exec(String(v || '')); return m ? `‘${m[1]}’ the Land Package: ${m[2]}` : String(v || ''); };

function shell(title, inner, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)} | Novak Geospatial Solutions</title><link rel="icon" href="/favicon.ico" sizes="any">
<style>
  *{box-sizing:border-box} html,body{margin:0;background:#f4f5f7;color:#1d232a;font:15px/1.5 Roboto,Arial,Helvetica,sans-serif}
  .bar{display:flex;align-items:center;gap:14px;min-height:64px;padding:10px 18px;background:#fff;border-bottom:2px solid #e8711a}
  .bar img{height:38px;width:auto} .bar span{color:#5f6b76;font-size:13px}
  main{max-width:720px;margin:0 auto;padding:22px 16px 48px}
  .card{background:#fff;border:1px solid #e1e5ea;border-left:4px solid #e8711a;border-radius:14px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,.05)}
  .kick{margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#c25a0c}
  h1{margin:0 0 6px;font-size:24px;line-height:1.25} .where{margin:0;color:#3d4650}
  .stg{display:inline-block;margin:12px 0 0;font-size:13px;font-weight:700;line-height:1.3;padding:4px 12px;border-radius:12px}
  .stg span{font-weight:500;white-space:nowrap} .stg-q{background:rgba(214,140,20,.16);color:#8a5300} .stg-w{background:rgba(31,95,168,.12);color:#1f5fa8} .stg-d{background:rgba(37,115,74,.14);color:#1e6b43}
  dl{margin:18px 0 0;display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;font-size:14px} dl div{min-width:0}
  dt{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#5d6873} dd{margin:2px 0 0;overflow-wrap:anywhere}
  .tot{margin-top:14px;border-top:1px solid #e3e6ea;padding-top:10px;display:flex;flex-direction:column;gap:4px}
  .tr{display:flex;justify-content:space-between;gap:12px;font-size:14px} .tr.big{font-size:16px} .tr.big b{font-size:20px;color:#e8711a}
  .pdf{display:flex;align-items:center;gap:12px;margin:16px 0 0;padding:10px 14px;border:1px solid #e3e6ea;border-radius:10px;background:rgba(232,113,26,.05);color:inherit;text-decoration:none}
  .pdf:hover{border-color:#e8711a} .pdf i{flex:none;font-style:normal;font-size:11px;font-weight:800;color:#fff;background:#c0392b;border-radius:6px;padding:6px 7px}
  .pdf small{display:block;color:#5d6873;font-size:12.5px}
  .sign{display:flex;align-items:center;justify-content:center;width:100%;min-height:46px;margin:14px 0 0;border-radius:999px;background:#e8711a;color:#fff;font-weight:700;text-decoration:none}
  .sign:hover{filter:brightness(1.06)} .note{margin:14px 0 0;font-size:14px;color:#3d4650} .wait{margin:16px 0 0;padding:12px 14px;border:1.5px dashed #c9ced5;border-radius:10px;color:#3d4650;font-size:14px}
  .help{margin:18px 0 0;font-size:13.5px;color:#5d6873} .help a{color:inherit;font-weight:600;white-space:nowrap}
  footer{max-width:720px;margin:0 auto;padding:0 16px 30px;font-size:12px;color:#6b6b6b}
  @media (max-width:560px){dl{grid-template-columns:1fr} h1{font-size:21px} .bar span{display:none}}
</style></head><body><div class="bar"><a href="/"><img src="/logo-light-v2.png?v=20261203" alt="Novak Geospatial Solutions"></a><span>Land Intelligence Quote</span></div>
<main>${inner}</main><footer>Novak Geospatial Solutions&trade;, a BUCK2NINETY LLC company</footer></body></html>`, { status, headers: HDRS });
}
const gone = () => shell('Quote', '<div class="card"><h1>This quote page isn’t available.</h1><p class="where">The link may be mistyped, or the request was removed. Call or text Gregg at ' + TEL + '.</p></div>', 404);

// the request behind a link, or null
async function lookUp(bucket, link) {
  if (!LINK_RE.test(link || '')) return null;
  const p = await readJson(bucket, quoteLinkKey(link)).catch(() => null);
  if (!p || p.job !== PUBLIC_JOB || !/^[\w-]{10,80}$/.test(p.ref || '')) return null;
  const [rec, review] = await Promise.all([readJson(bucket, `_orders/${p.job}/${p.ref}.json`).catch(() => null), readJson(bucket, `_sow/${p.job}/${p.ref}.json`).catch(() => null)]);
  if (!rec || !rec.order || linkOf(rec, review) !== link) return null;
  return { job: p.job, ref: p.ref, rec, review };
}
const madeQuote = (review) => !!(review && review.made && review.card && review.card.name);

function page(link, { job, ref, rec, review }, sign, set, env) {
  const o = rec.order, made = madeQuote(review), c = made ? review.card : null;
  const g = stageOf(made ? review : null, sign, set, rec.at), i = STAGES.indexOf(g.stage), d = stageDate(g.at);
  const signed = !!(sign && sign.status === 'completed');
  const name = (c && c.name) || o.landowner || o.address || 'Your Property';
  const where = c ? [c.where, c.ac].filter(Boolean).join(' · ') : [o.address !== name && o.address, o.acres && `About ${o.acres} acres`].filter(Boolean).join(' · ');
  const badge = `<p><span class="stg stg-${i < 2 ? 'q' : i < 6 ? 'w' : 'd'}" title="Stage ${i + 1} of ${STAGES.length}">${esc(g.stage)}${d ? `<span> · ${esc(d)}</span>` : ''}</span></p>`;
  let body;
  if (made) {
    const q = c.quote || {};
    const rows = (q.lines || []).map((l) => `<div><dt>${esc(l[0])}</dt><dd>${esc(l[1])}</dd></div>`).join('');
    let tot = '';
    if (q.estimate) tot += `<div class="tr${q.total ? '' : ' big'}"><span>${esc(q.estimateLabel || 'Total Before Discounts')}</span><b>${esc(q.estimate)}</b></div>`;
    if (q.discount) tot += `<div class="tr"><span>${esc(q.discount.label)}</span><b>${esc(q.discount.amount)}</b></div>`;
    if (q.total) tot += `<div class="tr big"><span>${esc(q.totalLabel === 'Your Price' || !q.totalLabel ? 'Quoted Price' : q.totalLabel)}</span><b>${esc(q.total)}</b></div>`;
    body = (rows ? `<dl>${rows}</dl>` : '') + (tot ? `<div class="tot">${tot}</div>` : '') + (q.note ? `<p class="note">${esc(q.note)}</p>` : '');
    if (review.pdf) body += `<a class="pdf" href="${quotePagePath(link)}pdf" target="_blank" rel="noopener"><i>PDF</i><span><b>View the ${signed ? 'Signed ' : ''}Quote PDF</b><small>Land Access Consent and Scope of Work and Quote</small></span></a>`;
    if (signed) body += `<p class="note"><b>Signed${sign.completed ? ` ${esc(stageDate(sign.completed))}` : ''}.</b> Thank you. Gregg will be in touch to schedule the flights.</p>`;
    else if (signwellOn(env) && review.pdf) body += `<a class="sign" href="${quotePagePath(link)}sign" target="_blank" rel="opener">Review and Sign</a>`;
  } else {
    const lines = [['Package', pkgName(o.pkg) + (o.addOn3d ? ' + 3D Interactive Parcel Map' : '') + (o.addOn360 ? ' + Novak360™' : '')], ['Total acres', o.acres], ['Address / location', o.address], ['Parcel number', o.parcel]].filter(([, v]) => v);
    body = `<dl>${lines.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <p class="wait">Gregg is reviewing your request. The quote and its PDF show up on this page once they’re ready, and you can review and sign them here.</p>`;
  }
  return shell(`Quote: ${name}`, `<div class="card"><p class="kick">Your Land Intelligence Quote</p><h1>${esc(name)}</h1>${where ? `<p class="where">${esc(where)}</p>` : ''}${badge}${body}
    <p class="help">Questions or changes? Call or text Gregg at ${TEL}. Keep this page’s link: it shows where your request stands.</p></div>`);
}

// /your-quote/<link>/<act>
export async function quotePageRoute({ request, env, rest }) {
  const bucket = env.CLIENT_DATA;
  if (!bucket) return shell('Quote', '<div class="card"><h1>This page isn’t available right now.</h1></div>', 503);
  const url = new URL(request.url), [link, act] = rest;
  if (rest.length > 2) return gone();
  const hit = await lookUp(bucket, link);
  if (!hit) return gone();
  const { job, ref, rec, review } = hit;
  if (!act) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed.', { status: 405 });
    if (!url.pathname.endsWith('/')) return Response.redirect(`${url.origin}${quotePagePath(link)}`, 302);
    const s = await signState(bucket, job, ref).catch(() => null);
    const [sign, set] = await Promise.all([s && s.status === 'sent' ? syncSigned(env, bucket, job, ref, s) : s, readStage(bucket, job, ref)]);
    return page(link, hit, sign, set, env);
  }
  if (act === 'pdf' && (request.method === 'GET' || request.method === 'HEAD')) {
    if (!madeQuote(review) || !review.pdf) return gone();
    const st = await signState(bucket, job, ref).catch(() => null);
    const obj = (st && st.status === 'completed' ? await bucket.get(signedPdfKey(job, ref)) : null) || await bucket.get(`_sowpdf/${job}/${ref}.pdf`);
    if (!obj) return gone();
    return new Response(request.method === 'HEAD' ? null : obj.body, { status: 200, headers: { 'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${String(review.pdf).replace(/[^\w .,()-]/g, '') || 'Quote.pdf'}"`, 'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } });
  }
  if (act === 'sign') {
    const back = quotePagePath(link), get = request.method === 'GET';
    const out = (body, status = 200) => (get ? signPage({ title: (review && review.card && review.card.name) || 'Quote', back, backLabel: 'Back to Your Quote', message: body.ok ? '' : body.error || 'This quote can’t be signed here.', status })
      : new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } }));
    if (!get && request.method !== 'POST') return new Response('Not allowed.', { status: 405 });
    if (!get && request.headers.get('Origin') !== url.origin) return out({ ok: false }, 403);
    if (!signwellOn(env)) return out({ ok: false, error: 'Signing isn’t set up yet.' }, 404);
    if (!madeQuote(review) || !review.pdf) return out({ ok: false, error: 'The quote isn’t ready to sign yet.' }, 404);
    if (get) return out({ ok: true });
    const r = await startSigning(env, bucket, { job, ref, review, rec, admin: false });
    return out(r, r.ok ? 200 : 400);
  }
  return gone();
}
