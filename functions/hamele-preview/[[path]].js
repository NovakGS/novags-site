// TEMPORARY preview for Travis's 26-244 page (How It Works order hub). Delete this branch after use.
// /hamele-preview/<token>/...  serves the R2 copy of hamele-26-244 with the order-hub script added.
// The token is checked against a SHA-256 hash; nothing here writes to R2.
import { readPackageOrder, packageOrderLines, QuoteUserError } from '../api/quote.js';
import { loginPage, welcomePage, forgotPage, resetPage, adminPasswordCard, ADMIN_CSS } from '../clients/[[path]].js';
const HASH = '34e17b51e0680056bb14b3f2232c6c2b915fdea3d0fdc6801d78b72052502d57';
const JOB = 'hamele-26-244';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', geojson: 'application/geo+json',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf', tif: 'image/tiff', tiff: 'image/tiff',
  mp4: 'video/mp4', glb: 'model/gltf-binary', b3dm: 'application/octet-stream', kmz: 'application/vnd.google-earth.kmz', zip: 'application/zip' };
const H = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };
export async function onRequest({ request, env, params }) {
  const parts = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  const tok = parts[0] || '';
  if (!tok || hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tok))) !== HASH) return new Response('Not found.', { status: 404, headers: H });
  const url = new URL(request.url);
  const base = '/hamele-preview/' + tok + '/';
  if (parts.length === 1 && !url.pathname.endsWith('/')) return Response.redirect(url.origin + base, 301);
  const rest = parts.slice(1).map(decodeURIComponent);
  const b = env.CLIENT_DATA;
  if (rest[0] === '_order') {   // reads the form exactly as the live page does, then sends back what would be saved; nothing is stored or sent
    const out = (b, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...H, 'Content-Type': 'application/json' } });
    if (request.method !== 'POST') return out({ ok: false, error: 'Not allowed.' }, 405);
    let order, fd;
    try { fd = await request.formData(); order = readPackageOrder(fd); } catch (e) {
      if (e instanceof QuoteUserError) return out({ ok: false, error: e.message }, 400);
      throw e;
    }
    return out({ ok: true, preview: true, lines: [['Name', order.name], ['Company/Business', order.company], ['Phone', order.phone], ['Email', order.email], ...packageOrderLines(order), ['Notes', order.notes],
      ['Landowner', String(fd.get('landowner') || '').trim().slice(0, 200) || '(blank)'],
      ['Notify before visits', fd.get('notifyBeforeVisits') ? 'Yes' : 'No'],
      ['Access notes', fd.get('notesNA') ? 'N/A' : (String(fd.get('accessNotes') || '').trim().slice(0, 4000) || '(blank)')]].filter(([, v]) => v) });
  }
  if (rest[0] === '_access') {   // Step 2 land access details: preview shows what would be saved; nothing is stored or sent
    const out = (b, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...H, 'Content-Type': 'application/json' } });
    if (request.method !== 'POST') return out({ ok: false, error: 'Not allowed.' }, 405);
    const fd = await request.formData();
    const g = (k, n) => String(fd.get(k) || '').trim().slice(0, n);
    if (g('website', 200)) return out({ ok: true, preview: true });
    const na = !!fd.get('notesNA');
    return out({ ok: true, preview: true, lines: [
      ['For', g('forProperty', 300) || '(not given)'],
      ['Landowner', g('landowner', 200) || '(blank)'],
      ['Notify before visits', fd.get('notifyBeforeVisits') ? 'Yes' : 'No'],
      ['Notes', na ? 'N/A' : (g('accessNotes', 4000) || '(blank)')],
    ] });
  }
  if (rest[0] === '_signin') {   // the new sign-in screens with stand-in data, for review; nothing reads or writes R2
    const B = '/clientportal/united-country/';
    const acc = { title: 'United Country Midwest Lifestyle Properties', subtitle: 'Founding Partner Company Portal' };
    const T = 'a'.repeat(64);
    const v = rest[1] || '';
    const pages = {
      login: () => loginPage(B, acc, 200, false),
      'login-general': () => loginPage('/clients/', { general: true, title: 'Project Login' }, 200, false),
      welcome: () => welcomePage(B, acc, { portal: true }),
      'welcome-agent': () => welcomePage('/clients/peaceful-waters-agent/', { title: 'Peaceful Waters', subtitle: 'Listing Deliverables' }, {}),
      'welcome-error': () => welcomePage(B, acc, { portal: true, email: 'agent@example.com', error: 'match' }),
      forgot: () => forgotPage(B, acc),
      'forgot-general': () => forgotPage('/clients/', { general: true, title: 'Reset Your Password' }),
      sent: () => forgotPage(B, acc, { sent: true }),
      reset: () => resetPage(B, acc, T),
      'reset-bad': () => resetPage(B, acc, T, { bad: true }),
      admin: () => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap">
<style>${ADMIN_CSS}</style></head><body><main><h2>Password</h2>
<p class="sub">Client chose their own:</p>${adminPasswordCard('hamele-26-244', { pw: '', client: true }, { hash: 'x', pwSet: '2026-12-14T23:10:00', pwBy: 'Client (first sign-in)', email: 'agent@example.com', offered: '2026-12-14T23:10:00' })}
<p class="sub" style="margin-top:20px">Set by you, no email yet:</p>${adminPasswordCard('agent-listing', { pw: 'Cedar-Harbor-4821', by: 'Admin page', _uploaded: Date.now() }, {})}
</main></body></html>`, { headers: { ...H, 'Content-Type': 'text/html; charset=utf-8' } }),
    };
    if (!pages[v]) return new Response(Object.keys(pages).map((k) => base + '_signin/' + k).join('\n'), { headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8' } });
    return pages[v]();
  }
  if (rest[0] === '_list') {
    const l = await b.list({ prefix: JOB + '/', limit: 1000 });
    return new Response(l.objects.filter((o) => !o.key.includes('/_')).map((o) => o.size + '\t' + (o.uploaded ? new Date(o.uploaded).toISOString() : '') + '\t' + o.key).join('\n'), { headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (rest[0] === '_src') {   // _src/<file>?from=&len=  or ?q=text (lines around matches)
    const o = await b.get(JOB + '/' + (rest.slice(1).join('/') || 'index.html'));
    if (!o) return new Response('none', { status: 404, headers: H });
    const t = await o.text();
    let out;
    if (url.searchParams.get('q')) {
      const q = url.searchParams.get('q'); const c = Number(url.searchParams.get('c') || 300); const hits = [];
      let i = t.indexOf(q); while (i >= 0 && hits.length < 30) { hits.push('@' + i + ': ' + t.slice(Math.max(0, i - c), i + q.length + c)); i = t.indexOf(q, i + 1); }
      out = 'len ' + t.length + '\n' + hits.join('\n\n=====\n\n');
    } else {
      const f = Number(url.searchParams.get('from') || 0); out = t.slice(f, f + Number(url.searchParams.get('len') || 40000));
    }
    return new Response(out, { headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (rest[0] === '_b64') {   // _b64/<file>?from=&len= : a job file as base64 text, read-only (to copy a file out for editing)
    const o = await b.get(JOB + '/' + rest.slice(1).join('/'));
    if (!o) return new Response('none', { status: 404, headers: H });
    const u = new Uint8Array(await o.arrayBuffer()); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    const all = btoa(s); const f = Number(url.searchParams.get('from') || 0);
    return new Response('len ' + all.length + '\n' + all.slice(f, f + Number(url.searchParams.get('len') || 40000)), { headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (rest[0] === '_llist') {   // list the Peaceful Waters listing files (read-only)
    const P = '_listings/UCHP/peaceful-waters/' + (url.searchParams.get('p') || '');
    let cur, lines = [];
    do { const l = await b.list({ prefix: P, limit: 1000, cursor: cur }); lines = lines.concat(l.objects.map((o) => o.size + '\t' + o.key)); cur = l.truncated ? l.cursor : null; } while (cur && lines.length < 5000);
    const f = url.searchParams.get('f'); if (f) lines = lines.filter((x) => x.includes(f));
    return new Response(lines.length + ' keys\n' + lines.slice(0, Number(url.searchParams.get('n') || 400)).join('\n'), { headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (rest[0] === '_lsrc' || rest[0] === '_listing') {   // the public Peaceful Waters listing, read-only, for the thermal palette preview
    const LK = '_listings/UCHP/peaceful-waters/';
    const sub = rest.slice(1).join('/');
    const isDir = !sub || url.pathname.endsWith('/');
    const k = LK + (sub ? sub + (isDir ? '/index.html' : '') : 'index.html');
    if (rest[0] === '_listing' && rest.length === 1 && !url.pathname.endsWith('/')) return Response.redirect(url.origin + base + '_listing/', 301);
    const o = await b.get(k);
    if (!o) return new Response('Not found.', { status: 404, headers: H });
    if (rest[0] === '_lsrc') {
      const t = await o.text(); let out;
      if (url.searchParams.get('q')) {
        const q = url.searchParams.get('q'); const c = Number(url.searchParams.get('c') || 300); const hits = [];
        let i = t.indexOf(q); while (i >= 0 && hits.length < 30) { hits.push('@' + i + ': ' + t.slice(Math.max(0, i - c), i + q.length + c)); i = t.indexOf(q, i + 1); }
        out = 'len ' + t.length + '\n' + hits.join('\n\n=====\n\n');
      } else { const f = Number(url.searchParams.get('from') || 0); out = t.slice(f, f + Number(url.searchParams.get('len') || 40000)); }
      return new Response(out, { headers: { ...H, 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const ext = (k.split('.').pop() || '').toLowerCase();
    const h = new Headers(H); o.writeHttpMetadata(h); if (!h.get('Content-Type')) h.set('Content-Type', TYPES[ext] || 'application/octet-stream');
    h.set('Cache-Control', 'no-store');
    if (ext === 'html') {
      const v = Date.now();
      let t = await o.text();
      t = t.replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="/hamele-preview-assets/thermal-palettes.js?v=' + v + '"></script></body>');
      h.set('Content-Type', TYPES.html); h.delete('Content-Length');
      return new Response(t, { headers: h });
    }
    return new Response(o.body, { headers: h });
  }
  const dir = rest.length === 0 || url.pathname.endsWith('/');
  const key = JOB + '/' + (rest.length ? rest.join('/') + (dir ? '/index.html' : '') : 'index.html');
  if (key.split('/').some((p) => p.startsWith('_'))) return new Response('Not found.', { status: 404, headers: H });
  const o = await b.get(key);
  if (!o) return new Response('Not found.', { status: 404, headers: H });
  const ext = (key.split('.').pop() || '').toLowerCase();
  const h = new Headers(H); o.writeHttpMetadata(h); if (!h.get('Content-Type')) h.set('Content-Type', TYPES[ext] || 'application/octet-stream');
  h.set('Cache-Control', 'no-store');
  if (ext === 'html' && !rest.length) {
    const v = Date.now();
    let t = await o.text();
    t = t.split('/clients/' + JOB + '/').join(base);
    t = t.replace(/<link[^>]*client-order\/order-hub\.css[^>]*>/g, '').replace(/<script[^>]*client-order\/order-hub\.js[^>]*><\/script>/g, '');
    t = t.replace('</head>', '<link rel="stylesheet" href="/hamele-preview-assets/order-hub.css?v=' + v + '"></head>');
    t = t.replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="/hamele-preview-assets/order-hub.js?v=' + v + '"></script><script src="/hamele-preview-assets/pricing-fp.js?v=' + v + '"></script></body>');
    h.set('Content-Type', TYPES.html); h.delete('Content-Length');
    return new Response(t, { headers: h });
  }
  return new Response(o.body, { headers: h });
}
