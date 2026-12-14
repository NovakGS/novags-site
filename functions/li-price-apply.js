// TEMPORARY (Dec 14 2026): moves the package price table and Founding Partner math on Lexie's and Travis's client pages
// (private CLIENT_DATA bucket) to the new base + per-acre pricing. Needs a one-time token (only its SHA-256 is here).
// op=probe changes nothing; op=preview returns the changed page; op=apply backs up the old page under _prev/ (not
// served) and writes the new one, only when the page is still the exact version checked (md5). Delete when done.
const TOK = 'bb2815c3d69d7539376d3828441894fe357f73a309ec3672341e609071b12dca';
const PAGES = { lexie: 'benson-exit-professional-378bb3/index.html', travis: 'hamele-26-244/index.html', 'travis-hub': 'hamele-26-244/index.html' };
const REPL = {
 "travis-hub": [],
 "lexie": [
  [
   "<tbody><tr><th>Up to 10</th><td>$299</td><td>$595</td><td>$895</td><td class=\"p3i\">$1,495</td><td class=\"p3d\">$195</td></tr><tr><th>10&ndash;25</th><td>$375</td><td>$695</td><td>$1,045</td><td class=\"p3i\">$1,895</td><td class=\"p3d\">$295</td></tr><tr><th>25&ndash;60</th><td>$475</td><td>$875</td><td>$1,295</td><td class=\"p3i\">$2,395</td><td class=\"p3d\">$495</td></tr><tr><th>60&ndash;120</th><td>$595</td><td>$1,095</td><td>$1,595</td><td class=\"p3i\">$3,195</td><td class=\"p3d\">$795</td></tr><tr><th>Over 120</th><td>$595<small>+$2/ac</small></td><td>$1,095<small>+$4/ac</small></td><td>$1,595<small>+$6/ac</small></td><td class=\"p3i\">$3,195<small>+$11/ac</small></td><td class=\"p3d\">$795<small>+$5/ac</small></td></tr></tbody>",
   "<tbody><tr class=\"prt-rate\"><th>Base price</th><td>$199</td><td>$499</td><td>$649</td><td class=\"p3i\">$1,049</td><td class=\"p3d\">$149</td></tr><tr class=\"prt-rate\"><th>Plus, per acre</th><td>+$3.40</td><td>+$5.00</td><td>+$5.50</td><td class=\"p3i\">+$10.00</td><td class=\"p3d\">+$4.50</td></tr><tr><th>10 acres</th><td>$233</td><td>$549</td><td>$704</td><td class=\"p3i\">$1,149</td><td class=\"p3d\">$194</td></tr><tr><th>25 acres</th><td>$284</td><td>$624</td><td>$787</td><td class=\"p3i\">$1,299</td><td class=\"p3d\">$262</td></tr><tr><th>60 acres</th><td>$403</td><td>$799</td><td>$979</td><td class=\"p3i\">$1,649</td><td class=\"p3d\">$419</td></tr><tr><th>120 acres</th><td>$607</td><td>$1,099</td><td>$1,309</td><td class=\"p3i\">$2,249</td><td class=\"p3d\">$689</td></tr><tr><th>200 acres</th><td>$879</td><td>$1,499</td><td>$1,749</td><td class=\"p3i\">$3,049</td><td class=\"p3d\">$1,049</td></tr></tbody>"
  ],
  [
   "<th>Acres <small style=\"font-weight:600;letter-spacing:0;text-transform:none\">(standard prices)</small></th>",
   "<th>Price <small style=\"font-weight:600;letter-spacing:0;text-transform:none\">(standard, exact acreage)</small></th>"
  ],
  [
   "(on a 10&ndash;25 acre listing, $417 instead of $1,895)",
   "(on a 20-acre listing, $359 instead of $1,249)"
  ],
  [
   "<style id=\"prc-css\">",
   "<style id=\"prt-rate-css\">.prt2 tr.prt-rate th,.prt2 tr.prt-rate td{font-weight:700}.prt2 tr.prt-rate+tr:not(.prt-rate) th,.prt2 tr.prt-rate+tr:not(.prt-rate) td{border-top:2px solid rgba(232,113,26,.45)}</style><style id=\"prc-css\">"
  ],
  [
   "<li>Over 120 acres: the price shown, plus the per-acre amount for each acre over 120.</li><li>Without ground-level photos: $50 off.</li>",
   "<li>Every listing is priced at its exact acreage: the base price, plus the per-acre rate for every acre. The acre rows are examples.</li><li>Already have aerial photos? Leave out Listing Media and take 2/3 of the Media price, at that acreage, off Package 1, 2, or 3.</li><li>Without ground-level photos: $50 off (not combined with leaving out Listing Media).</li>"
  ],
  [
   "Package 3 is $1,895 at the standard price.<br/><span class=\"fp-or\">You get it for <b>$417</b>, a savings of $1,478.</span>",
   "Package 3 is $1,276 at the standard price.<br/><span class=\"fp-or\">You get it for <b>$368</b>, a savings of $908.</span>"
  ],
  [
   "Package 3 is $1,276 at the standard price.<br/><span class=\"fp-or\">You get it for <b>$368</b>, a savings of $908.</span>",
   "Package 3 is $1,895 at the standard price.<br/><span class=\"fp-or\">You get it for <b>$417</b>, a savings of $1,478.</span>"
  ]
 ],
 "travis": [
  [
   "<tbody><tr><th>Up to 10</th><td>$299</td><td>$595</td><td>$895</td><td class=\"p3i\">$1,495</td><td class=\"p3d\">$195</td></tr><tr><th>10&ndash;25</th><td>$375</td><td>$695</td><td>$1,045</td><td class=\"p3i\">$1,895</td><td class=\"p3d\">$295</td></tr><tr><th>25&ndash;60</th><td>$475</td><td>$875</td><td>$1,295</td><td class=\"p3i\">$2,395</td><td class=\"p3d\">$495</td></tr><tr><th>60&ndash;120</th><td>$595</td><td>$1,095</td><td>$1,595</td><td class=\"p3i\">$3,195</td><td class=\"p3d\">$795</td></tr><tr><th>Over 120</th><td>$595<small>+$2/ac</small></td><td>$1,095<small>+$4/ac</small></td><td>$1,595<small>+$6/ac</small></td><td class=\"p3i\">$3,195<small>+$11/ac</small></td><td class=\"p3d\">$795<small>+$5/ac</small></td></tr></tbody>",
   "<tbody><tr class=\"prt-rate\"><th>Base price</th><td>$199</td><td>$499</td><td>$649</td><td class=\"p3i\">$1,049</td><td class=\"p3d\">$149</td></tr><tr class=\"prt-rate\"><th>Plus, per acre</th><td>+$3.40</td><td>+$5.00</td><td>+$5.50</td><td class=\"p3i\">+$10.00</td><td class=\"p3d\">+$4.50</td></tr><tr><th>10 acres</th><td>$233</td><td>$549</td><td>$704</td><td class=\"p3i\">$1,149</td><td class=\"p3d\">$194</td></tr><tr><th>25 acres</th><td>$284</td><td>$624</td><td>$787</td><td class=\"p3i\">$1,299</td><td class=\"p3d\">$262</td></tr><tr><th>60 acres</th><td>$403</td><td>$799</td><td>$979</td><td class=\"p3i\">$1,649</td><td class=\"p3d\">$419</td></tr><tr><th>120 acres</th><td>$607</td><td>$1,099</td><td>$1,309</td><td class=\"p3i\">$2,249</td><td class=\"p3d\">$689</td></tr><tr><th>200 acres</th><td>$879</td><td>$1,499</td><td>$1,749</td><td class=\"p3i\">$3,049</td><td class=\"p3d\">$1,049</td></tr></tbody>"
  ],
  [
   "<th>Acres <small style=\"font-weight:600;letter-spacing:0;text-transform:none\">(standard prices)</small></th>",
   "<th>Price <small style=\"font-weight:600;letter-spacing:0;text-transform:none\">(standard, exact acreage)</small></th>"
  ],
  [
   "(on a 10&ndash;25 acre listing, $417 instead of $1,895)",
   "(on a 20-acre listing, $359 instead of $1,249)"
  ],
  [
   "<style id=\"prc-css\">",
   "<style id=\"prt-rate-css\">.prt2 tr.prt-rate th,.prt2 tr.prt-rate td{font-weight:700}.prt2 tr.prt-rate+tr:not(.prt-rate) th,.prt2 tr.prt-rate+tr:not(.prt-rate) td{border-top:2px solid rgba(232,113,26,.45)}</style><style id=\"prc-css\">"
  ],
  [
   "<li>Over 120 acres: the price shown, plus the per-acre amount for each acre over 120.</li><li>Without ground-level photos: $50 off.</li>",
   "<li>Every listing is priced at its exact acreage: the base price, plus the per-acre rate for every acre. The acre rows are examples.</li><li>Already have aerial photos? Leave out Listing Media and take 2/3 of the See price, at that acreage, off the Read, Know, or Experience Package.</li><li>Without ground-level photos: $50 off (not combined with leaving out Listing Media).</li>"
  ]
 ]
};
// Travis only (Gregg, Dec 14 02:07 UTC): Step 1 goes back to an orange 1, no Done tag, no Request a Quote button.
// Travis only (Gregg, Dec 14 02:43 UTC, "Put it live"): add the How It Works order hub, same tags as the PC prompt.
const HUB_CSS = '<link rel="stylesheet" href="https://novakgs.com/client-order/order-hub.css">';
const HUB_JS = '<script src="https://novakgs.com/client-order/order-hub.js"></script>';
const RX = { 'travis-hub': [
  [/<\/head>/g, HUB_CSS + '</head>'],
  [/<\/body>(?![\s\S]*<\/body>)/g, HUB_JS + '</body>'],
], travis: [
  [/<li class="hs-done"><b>Fill Out the Requested Packages &amp; Services Form <em class="hs-tag">Done<\/em><\/b>/g, '<li><b>Fill Out the Requested Packages &amp; Services Form</b>'],
  [/\n?<div class="pk-go"><a class="btn-or" id="pk-req"[\s\S]*?<\/p><\/div>/g, ''],
] };
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const md5 = async (s) => hex(await crypto.subtle.digest('MD5', new TextEncoder().encode(s)));

function change(html, pairs, rx = []) {
  const counts = pairs.map(([a]) => html.split(a).length - 1);
  if (counts.some((c) => c !== 1)) return { counts };
  let out = html;
  for (const [a, b] of pairs) out = out.split(a).join(b);
  for (const [re, b] of rx) { const n = (out.match(re) || []).length; counts.push('rx' + n); if (n !== 1) return { counts }; out = out.replace(re, b); }
  return { counts, out };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const t = url.searchParams.get('t') || '';
  if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))) !== TOK) return new Response('Not found.', { status: 404 });
  const bucket = env.CLIENT_DATA;
  if (!bucket) return json({ error: 'no CLIENT_DATA binding here' }, 503);
  const who = url.searchParams.get('p');
  const key = PAGES[who];
  if (!key) return json({ error: 'p must be lexie, travis or travis-hub' }, 400);
  const op = url.searchParams.get('op') || 'probe';
  try {
    const o = await bucket.get(key);
    if (!o) return json({ error: 'no page' }, 404);
    const html = await o.text();
    const before = await md5(html);
    if (op === 'raw') {
      const slug = key.split('/')[0];
      return new Response(html.split('/clients/' + slug + '/').join('https://novakgs.com/clients/' + slug + '/'), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    }
    if (who === 'travis-hub' && html.includes('client-order/order-hub')) return json({ key, md5: before, error: 'order hub already on the page' }, 409);
    const skip = (url.searchParams.get('skip') || '').split(',').filter(Boolean).map(Number);
    const r = change(html, REPL[who].filter((_, i) => !skip.includes(i)), RX[who] || []);
    if (op === 'preview' && r.out) {
      const slug = key.split('/')[0];
      const fixed = r.out.split('/clients/' + slug + '/').join('https://novakgs.com/clients/' + slug + '/');
      return new Response(fixed, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    }
    const res = { key, skip, size: html.length, md5: before, uploaded: o.uploaded, counts: r.counts, ok: !!r.out };
    if (op === 'apply') {
      if (!r.out) return json({ ...res, error: 'not every change found exactly once; nothing written' }, 409);
      const want = url.searchParams.get('md5');
      if (want !== before) return json({ ...res, error: 'page changed since it was checked; nothing written' }, 409);
      const bk = key.replace(/index\.html$/, '_prev/index-' + new Date().toISOString().replace(/[:.]/g, '-') + '.html');
      await bucket.put(bk, html, { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
      const w = await bucket.put(key, r.out, { httpMetadata: o.httpMetadata || { contentType: 'text/html; charset=utf-8' } });
      res.backup = bk; res.written = w.size; res.after = await md5(r.out);
    }
    return json(res);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}
