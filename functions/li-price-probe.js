// TEMPORARY (Dec 14 2026): finds package prices on client pages in the private CLIENT_DATA bucket so they can be
// moved to the new base + per-acre pricing. Needs a one-time token (only its SHA-256 is here). Read only.
// Delete this file when done.
const TOK = 'bb2815c3d69d7539376d3828441894fe357f73a309ec3672341e609071b12dca';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const json = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const strip = (s) => s.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ');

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

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const t = url.searchParams.get('t') || '';
  if (hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))) !== TOK) return new Response('Not found.', { status: 404 });
  const bucket = env.CLIENT_DATA;
  if (!bucket) return json({ error: 'no CLIENT_DATA binding here' }, 503);
  const key = url.searchParams.get('k');
  try {
    if (key) {
      // one file: every $ amount with context, plus words that mark package pricing
      const o = await bucket.get(key);
      if (!o) return json({ error: 'no such key' }, 404);
      const raw = await o.text();
      const md5 = hex(await crypto.subtle.digest('MD5', new TextEncoder().encode(raw)));
      const from = +(url.searchParams.get('from') || 0), n = +(url.searchParams.get('n') || 40), w = +(url.searchParams.get('w') || 160);
      const re = new RegExp(url.searchParams.get('re') || '\\$\\s?\\d[\\d,]*(?:\\.\\d+)?', 'g');
      const hits = [...raw.matchAll(re)].map((m) => ({ i: m.index, s: raw.slice(Math.max(0, m.index - w), m.index + w) }));
      return json({ key, size: raw.length, md5, total: hits.length, from, hits: hits.slice(from, from + n) });
    }
    const { prefixes } = await listAll(bucket, '', '/');
    const report = [];
    for (const pre of prefixes) {
      const { objects } = await listAll(bucket, pre);
      for (const o of objects) {
        if (!/\.(html?|json|js)$/i.test(o.key) || o.size > 3e6) continue;
        const t2 = strip(await (await bucket.get(o.key)).text());
        const d = (t2.match(/\$\s?\d[\d,]*/g) || []);
        const pk = /Experience Package|Know Package|Read Package|See Package|Founding Partner/i.test(t2);
        if (d.length || pk) report.push({ key: o.key, size: o.size, uploaded: o.uploaded, dollars: d.length, pkg: pk, sample: [...new Set(d)].slice(0, 30) });
      }
    }
    return json({ prefixes: prefixes.length, report });
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}
