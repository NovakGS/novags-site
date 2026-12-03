// TEMPORARY one-time helper (Dec 3, 2026): puts the package comparison PDF, the new light-background logo and the
// "Complete Land Intelligence Package" wording on Travis Hamele's private client page in R2.
// Token-gated; writes only the files listed here; never reads or writes _access.json, _pw.json or manifest.json.
// Keeps a copy of the page as it was (under _prev/, which is never served). Removed right after use.
const SLUG = 'hamele-uc-hunting-cf9323';
const TOK = '40777f8280be607d817dfc0077d6af52c6cdf36606316b03026dbec92e687bb5';
const OLD = 'cf83f1876a21273f38924ea2a78b511fa5cca448';
const NEW = '9d17fa2465a132610c3208b45df2ca8e0d26d421';
const ALT = { [OLD]: 'https://hamele.novags-site.pages.dev/', [NEW]: 'https://hamele-pdf.novags-site.pages.dev/' };
const ASSETS = [["files/NovakGS_Land-Intelligence-Packages.pdf", "application/pdf", "attachment; filename=\"NovakGS_Land-Intelligence-Packages.pdf\"", "507e1e6ffda7adc2378a1aa60cf4d515f0a65d59bb14909ca7c44faa53d6e6d5", 412033], ["img/novakgs-logo-light.png", "image/png", null, "0a7b3950f724bc6564a1379e1722f736733fcc2f0f3e368c52ebc78c82a4b240", 123612], ["img/novakgs-logo-light.webp", "image/webp", null, "9b78024eec1ba6aa33cb46f441054455879e7878ef5ae96a1474fd17bbea113e", 49600], ["img/pkg/comparison-thumb.webp", "image/webp", null, "8b831f11e38cf6d5b019e8f111462607cc8dbe0302fd4ecb6a18e0882751dffb", 9914]];
const TRACK = '<script defer="" src="/hamele/track.js?v=1"></script>';
const BACKUP = `${SLUG}/_prev/index-2026-12-03.html`;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (buf) => hex(await crypto.subtle.digest('SHA-256', typeof buf === 'string' ? enc.encode(buf) : buf));
const json = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const toClient = (t) => t.split('/hamele/').join(`/clients/${SLUG}/`);
const toBranch = (t) => t.split(`/clients/${SLUG}/`).join('/hamele/');
const VARIANTS = [['as-is', (t) => t], ['no-track', (t) => t.split(TRACK).join('')], ['no-track-line', (t) => t.split(TRACK + '\n').join('')]];

async function src(commit, path, alt) {
  let last = '';
  const tries = [`https://raw.githubusercontent.com/NovakGS/novags-site/${commit}/${path}`];
  if (ALT[commit]) tries.push(ALT[commit] + (alt || path));
  for (const u of tries) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'novags-site-import' }, redirect: 'follow' });
      if (r.ok) return r;
      last = `${u.slice(8, 40)} ${r.status}`;
    } catch (e) { last = String(e); }
  }
  throw new Error('fetch failed: ' + last);
}
const page = async (commit) => (await src(commit, 'hamele/index.html', 'hamele/')).text();

function firstDiff(a, b) {
  let i = 0; const n = Math.min(a.length, b.length);
  while (i < n && a[i] === b[i]) i++;
  return { at: i, lenR2: a.length, lenBranch: b.length, r2: a.slice(Math.max(0, i - 120), i + 240), branch: b.slice(Math.max(0, i - 120), i + 240) };
}

async function match(cur) {
  const old = await page(OLD);
  for (const [name, f] of VARIANTS) if (toClient(f(old)) === cur) return { name, f };
  return { name: null, diff: firstDiff(cur, toClient(VARIANTS[1][1](old))) };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if ((await sha(url.searchParams.get('t') || '')) !== TOK) return new Response('Not found.', { status: 404 });
  const bucket = env.CLIENT_DATA;
  if (!bucket) return json({ error: 'no CLIENT_DATA binding here' }, 503);
  const op = url.searchParams.get('op') || 'probe';
  try {
    const curObj = await bucket.get(`${SLUG}/index.html`);
    if (!curObj) return json({ error: 'no index.html for this project' }, 404);
    const cur = await curObj.text();
    const curSha = await sha(cur);
    if (op === 'view') return new Response(toBranch(cur), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    if (op === 'probe' || op === 'verify') {
      const m = await match(cur);
      const nw = await page(NEW);
      let isNew = null;
      for (const [name, f] of VARIANTS) if (toClient(f(nw)) === cur) isNew = name;
      const keys = {};
      for (const [p] of ASSETS) { const h = await bucket.head(`${SLUG}/${p}`); keys[p] = h ? { size: h.size, uploaded: h.uploaded } : null; }
      const b = await bucket.head(BACKUP);
      return json({ op, indexSize: cur.length, indexSha: curSha, contentType: curObj.httpMetadata && curObj.httpMetadata.contentType,
        matchesOld: m.name, matchesNew: isNew, has3slash1: cur.includes('3/1'), hasPdfBar: cur.includes('class="pdfbar"'),
        backup: b ? b.size : null, assets: keys, diff: m.diff || null });
    }
    if (op === 'apply') {
      const m = await match(cur);
      if (!m.name) return json({ error: 'live page differs from the branch it was copied from; nothing changed', diff: m.diff }, 409);
      if (!(await bucket.head(BACKUP))) await bucket.put(BACKUP, cur, { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
      const done = [];
      for (const [p, type, disp, want, size] of ASSETS) {
        const body = await (await src(NEW, `hamele/${p}`)).arrayBuffer();
        if (body.byteLength !== size || (await sha(body)) !== want) throw new Error(`asset check failed: ${p}`);
        const md = { contentType: type }; if (disp) md.contentDisposition = disp;
        const o = await bucket.put(`${SLUG}/${p}`, body, { httpMetadata: md });
        done.push([p, o.size]);
      }
      const nw = toClient(m.f(await page(NEW)));
      const again = await bucket.get(`${SLUG}/index.html`);
      if ((await sha(await again.text())) !== curSha) return json({ error: 'page changed during update; index not written', done }, 409);
      const o = await bucket.put(`${SLUG}/index.html`, nw, { httpMetadata: { contentType: (curObj.httpMetadata && curObj.httpMetadata.contentType) || 'text/html; charset=utf-8' } });
      return json({ ok: 1, variant: m.name, assets: done, index: o.size, indexSha: await sha(nw), backup: BACKUP });
    }
    if (op === 'rollback') {
      const b = await bucket.get(BACKUP);
      if (!b) return json({ error: 'no backup' }, 404);
      const o = await bucket.put(`${SLUG}/index.html`, await b.text(), { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
      return json({ ok: 1, restored: o.size });
    }
    return json({ error: 'unknown op' }, 400);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}
