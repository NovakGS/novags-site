// TEMPORARY (Dec 11 2026): swaps the Land Intelligence package comparison PDF on Lexie's EXIT client page
// (private CLIENT_DATA bucket) for the updated Dec 10 version, refreshes its preview thumbnail, and retitles the
// card "Land Intel Packages: Compared". Needs a one-time token (only its SHA-256 is here). op=probe changes nothing;
// op=apply writes. Each file is put with its md5 so R2 refuses anything that differs. Delete this file when done.
const TOK = '824dfab218ac303406136d065035a0a8c1a7a92da26e906ef890bb316c80574f';
const SRC = ['lexie-pdf-update', 'main'].map((b) => `https://raw.githubusercontent.com/NovakGS/novags-site/${b}/_tmp_lexie/`);
const PDF = ['NovakGS_Land-Intelligence-Packages.pdf', 666261, '730eedd379fb990b0a2d428604350c85'];
const THUMB = ['thumb.webp', 35426, '893b6635c10eb6199a998c26b1ed48ea'];
const OLD_TITLE = 'Package Comparison Chart';
const NEW_TITLE = 'Land Intel Packages: Compared';
const V = '20261211';

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

async function getSrc([name, size, md5]) {
  let last = '';
  for (const base of SRC) {
    try {
      const r = await fetch(base + name, { headers: { 'User-Agent': 'novags-site-import' }, cf: { cacheTtl: 0 } });
      if (!r.ok) { last = r.status; continue; }
      const b = await r.arrayBuffer();
      if (b.byteLength === size && hex(await crypto.subtle.digest('MD5', b)) === md5) return b;
      last = 'size/md5 mismatch ' + b.byteLength;
    } catch (e) { last = String(e); }
  }
  throw new Error(`fetch ${name} failed: ${last}`);
}

async function listAll(bucket, prefix, delimiter) {
  const out = [], pre = [];
  let cursor;
  do {
    const l = await bucket.list({ prefix, cursor, limit: 1000, delimiter });
    out.push(...l.objects); if (l.delimitedPrefixes) pre.push(...l.delimitedPrefixes);
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
  return { objects: out, prefixes: pre };
}

// Find the card holding the old title; return the pdf href and the first img src near it.
function findCard(html) {
  const at = html.indexOf(OLD_TITLE) >= 0 ? html.indexOf(OLD_TITLE) : html.indexOf(NEW_TITLE);
  if (at < 0) return null;
  const start = Math.max(0, at - 2500), end = Math.min(html.length, at + 2500);
  const win = html.slice(start, end);
  const pdfs = [...win.matchAll(/href=["']([^"']+?\.pdf)(\?[^"']*)?["']/gi)].map((m) => m[1]);
  const imgs = [...win.matchAll(/src=["']([^"']+?\.(?:webp|png|jpe?g))(\?[^"']*)?["']/gi)].map((m) => ({ s: m[1], i: m.index }));
  const rel = at - start;
  imgs.sort((a, b) => Math.abs(a.i - rel) - Math.abs(b.i - rel));
  return { at, pdfs: [...new Set(pdfs)], img: imgs[0] && imgs[0].s, snippet: html.slice(Math.max(0, at - 900), at + 900) };
}

function keyFor(slug, htmlKey, ref) {
  if (/^https?:/i.test(ref)) return null;
  if (ref.startsWith('/clients/' + slug + '/')) return slug + '/' + ref.slice(('/clients/' + slug + '/').length);
  if (ref.startsWith('/')) return null;
  const dir = htmlKey.slice(0, htmlKey.lastIndexOf('/') + 1);
  const parts = (dir + ref.replace(/^\.\//, '')).split('/');
  const out = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
  return out.join('/');
}

async function candidates(bucket) {
  const { prefixes } = await listAll(bucket, '', '/');
  const hits = [];
  for (const pre of prefixes) {
    const { objects } = await listAll(bucket, pre);
    for (const o of objects) {
      if (!/\.html?$/i.test(o.key) || o.size > 3e6) continue;
      const t = await (await bucket.get(o.key)).text();
      if (t.includes(OLD_TITLE) || (t.includes(NEW_TITLE) && /benson|exit/i.test(pre))) hits.push({ slug: pre.slice(0, -1), key: o.key, html: t });
    }
  }
  return hits;
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const t = url.searchParams.get('t') || '';
  if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))) !== TOK) return new Response('Not found.', { status: 404 });
  const bucket = env.CLIENT_DATA;
  if (!bucket) return json({ error: 'no CLIENT_DATA binding here' }, 503);
  const op = url.searchParams.get('op') || 'probe';
  try {
    const hits = await candidates(bucket);
    const report = [];
    for (const h of hits) {
      const c = findCard(h.html);
      const pdfKeys = c.pdfs.map((p) => [p, keyFor(h.slug, h.key, p)]);
      const imgKey = c.img ? keyFor(h.slug, h.key, c.img) : null;
      const r = { slug: h.slug, key: h.key, pdfs: pdfKeys, img: [c.img, imgKey], titleCount: h.html.split(OLD_TITLE).length - 1 };
      for (const [, k] of pdfKeys) { const o = k && await bucket.head(k); r['have:' + k] = o ? [o.size, o.uploaded] : null; }
      if (op === 'probe') r.snippet = c.snippet;
      if (op === 'apply') {
        if (!/benson|exit/i.test(h.slug)) { r.skipped = 'not an EXIT/Benson job'; report.push(r); continue; }
        const pdfBody = await getSrc(PDF);
        for (const [, k] of pdfKeys) {
          if (!k) continue;
          const o = await bucket.put(k, pdfBody, { md5: PDF[2], httpMetadata: { contentType: 'application/pdf' } });
          r['put:' + k] = o.size;
        }
        if (imgKey && /\.webp$/i.test(imgKey)) {
          const tb = await getSrc(THUMB);
          const o = await bucket.put(imgKey, tb, { md5: THUMB[2], httpMetadata: { contentType: 'image/webp' } });
          r['put:' + imgKey] = o.size;
        } else r.thumb = 'not replaced (not a .webp in the bucket)';
        let html = h.html.split(OLD_TITLE).join(NEW_TITLE);
        const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        for (const [p, k] of pdfKeys) if (k) html = html.replace(new RegExp(`(["'])${esc(p)}(\\?[^"']*)?\\1`, 'g'), `$1${p}?v=${V}$1`);
        if (imgKey && /\.webp$/i.test(imgKey)) html = html.replace(new RegExp(`(["'])${esc(c.img)}(\\?[^"']*)?\\1`, 'g'), `$1${c.img}?v=${V}$1`);
        const o = await bucket.put(h.key, html, { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
        r['put:' + h.key] = o.size;
        r.after = findCard(html).snippet;
      }
      report.push(r);
    }
    return json({ op, hits: report.length, report });
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}
