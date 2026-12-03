// TEMPORARY one-time helper (Dec 3, 2026): retires the Stewardship package on Travis Hamele's private client page in R2.
// Puts the Complete Land Intelligence Package page, its files, the new comparison PDF and the updated pages live.
// Token-gated. Writes only the files listed here; never reads or writes _access.json, _pw.json or manifest.json.
// Keeps a copy of every file it overwrites under _prev/ (never served). Deletes nothing. Removed right after use.
const SLUG = 'hamele-uc-hunting-cf9323';
const TOK = '338747df0b186bfd4a4d7bd71d7d5d0216928efbebf1f1c6a817b101f72fc83b';
const PREV = `${SLUG}/_prev/2026-12-03-complete/`;
// [R2 path, old R2 path to take metadata from, type, sha256, size]
const ASSETS = [
  ['complete/files/26-239-baseline-map.kmz', 'stewardship/files/26-239-stewardship-map.kmz', 'application/vnd.google-earth.kmz', 'aa1596a7e4f8a83e72d8b51959e09c39d85c40454c71adad860ebeda845e85c3', 1800630],
  ['complete/files/26-239-baseline-report.pdf', 'stewardship/files/26-239-stewardship-baseline-report.pdf', 'application/pdf', 'd811ccfba9cad4f8da21f982e75fae4db4de372ec769808223675e126dde0c6b', 462663],
  ['files/NovakGS_Land-Intelligence-Packages.pdf', 'files/NovakGS_Land-Intelligence-Packages.pdf', 'application/pdf', '41db2ac6c875ce09715a8082e59b06d694ad606bbecfc862b768e8f64c642bb1', 410599],
  ['img/pkg/comparison-thumb.webp', 'img/pkg/comparison-thumb.webp', 'image/webp', '65ba0f3f033780312ec3a81fbaf8a32d640ffcdbc282ce241cac48e95a05c994', 9690],
  ['img/pkg/complete.webp', 'img/pkg/stewardship.webp', 'image/webp', 'af9f859621883fbf1967281fe23c42fb28bd8270fcc731d093cb535092006a72', 238206],
  ['li-img/map_baseline.jpg', 'li-img/map_steward.jpg', 'image/jpeg', '4c2e0c3a202b08890a59749e987e25b216bb6e2a974954ff01aa6142966f60d2', 330686],
];
// [R2 dir, old page sha (branch 9d17fa2) or null for a new page, new page sha (branch 55523cd), page whose R2 form sets the variant]
const PAGES = [
  ['', 'b561c564b80945ac7efa36596b330d230ec9596424e1977cae68e6ec8b7c7d2e', 'a55baad4cebb929b026df02d79b108ec6f7d6c672768c93d273cdf4b7e067e9b', ''],
  ['essentials/', '0f3c69786d90e04f66551286ddf57e6c8e4c25fc1b14871c171eef7927d81b8f', '76f55f973bc263b11ce785d7a66e6dea2f6f41b6d140f6b27a6d0ec68081324f', 'essentials/'],
  ['map/', '2418b9c9d0a5101237aa19a7f3a27d88340f4d95c6355f8231bcae03893f5e89', 'fc39c64c5d770ab672c8ede6a81ac2f06fbfe58a72368570262f04e46f70d7e0', 'map/'],
  ['due-diligence/', 'bb58eb8c5fb0d32b735f377a42e0afb20833580a9c1d3e896f7c6cf007315eb6', 'f5f6063824f4f906aa05c68d7781baa2e68fe7cc2b01db27797be914cc634c2e', 'due-diligence/'],
  ['stewardship/', 'b78a44e4a6db86775b27001434b8d75901c4fd2dafbe5a14220401cf3a4ca03f', 'dbf01e8539d8d18cb216892c162a73587d4adcb92c3b3c0e1cbd09da713da103', 'stewardship/'],
  ['complete/', null, '27ca9e360419fc0a1dc3b10e47624169afa54ce19b736e6b955aea457b184eb1', 'stewardship/'],
];
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (buf) => hex(await crypto.subtle.digest('SHA-256', typeof buf === 'string' ? enc.encode(buf) : buf));
const json = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const toClient = (t) => t.split('/hamele/').join(`/clients/${SLUG}/`);
const TRACK = /<script[^>]*src="\/hamele\/track\.js[^"]*"[^>]*><\/script>/g;
const VARIANTS = [['as-is', (t) => t], ['no-track', (t) => t.replace(TRACK, '')], ['no-track-line', (t) => t.replace(new RegExp(TRACK.source + '\\n', 'g'), '')]];

async function asset(env, request, path, want) {
  const r = await env.ASSETS.fetch(new Request(new URL(path, request.url).toString()));
  if (!r.ok) throw new Error(`asset ${path}: ${r.status}`);
  const buf = await r.arrayBuffer();
  const got = await sha(buf);
  if (want && got !== want) throw new Error(`asset ${path}: checksum mismatch`);
  return buf;
}
const text = (b) => new TextDecoder().decode(b);
const oldPage = async (env, req, dir, want) => text(await asset(env, req, `/r2old-9d17/${dir}`, want));
const newPage = async (env, req, dir, want) => text(await asset(env, req, `/hamele/${dir}`, want));

function firstDiff(a, b) {
  let i = 0; const n = Math.min(a.length, b.length);
  while (i < n && a[i] === b[i]) i++;
  return { at: i, lenR2: a.length, lenBranch: b.length, r2: a.slice(Math.max(0, i - 100), i + 200), branch: b.slice(Math.max(0, i - 100), i + 200) };
}

async function check(env, request, bucket) {
  const out = {};
  for (const [dir, oldSha, newSha] of PAGES) {
    const o = await bucket.get(`${SLUG}/${dir}index.html`);
    const cur = o ? await o.text() : null;
    const r = { exists: !!o, size: cur && cur.length, type: o && o.httpMetadata && o.httpMetadata.contentType, matchesOld: null, matchesNew: null };
    if (cur !== null) {
      const nw = await newPage(env, request, dir, newSha);
      for (const [name, f] of VARIANTS) if (toClient(f(nw)) === cur) r.matchesNew = name;
      if (oldSha) {
        const old = await oldPage(env, request, dir, oldSha);
        for (const [name, f] of VARIANTS) if (toClient(f(old)) === cur) r.matchesOld = name;
        if (!r.matchesOld && !r.matchesNew) r.diff = firstDiff(cur, toClient(VARIANTS[1][1](old)));
      }
    }
    out[dir || '/'] = r;
  }
  const assets = {};
  for (const [p, from] of ASSETS) {
    const h = await bucket.head(`${SLUG}/${p}`);
    const f = from !== p ? await bucket.head(`${SLUG}/${from}`) : null;
    assets[p] = { now: h ? { size: h.size, md: h.httpMetadata } : null, oldKey: from !== p ? (f ? { size: f.size, md: f.httpMetadata } : null) : undefined };
  }
  const l = await bucket.list({ prefix: `${SLUG}/`, limit: 1000 });
  const keys = l.objects.map((x) => x.key.slice(SLUG.length + 1)).filter((k) => !k.startsWith('_'));
  return { pages: out, assets, keyCount: keys.length, truncated: l.truncated, stewardKeys: keys.filter((k) => /stewar/i.test(k)) };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if ((await sha(url.searchParams.get('t') || '')) !== TOK) return new Response('Not found.', { status: 404 });
  const bucket = env.CLIENT_DATA;
  if (!bucket) return json({ error: 'no CLIENT_DATA binding here' }, 503);
  const op = url.searchParams.get('op') || 'probe';
  try {
    if (op === 'probe' || op === 'verify') return json({ op, ...(await check(env, request, bucket)) });
    if (op === 'apply') {
      // 1. every existing page must match the reviewed branch version, so nothing made by hand is overwritten
      const variants = {}; const curText = {};
      for (const [dir, oldSha, , vfrom] of PAGES) {
        if (!oldSha) continue;
        const o = await bucket.get(`${SLUG}/${dir}index.html`);
        if (!o) return json({ error: `missing page ${dir || '/'}; nothing changed` }, 409);
        const cur = await o.text(); curText[dir] = { cur, type: o.httpMetadata && o.httpMetadata.contentType };
        const old = await oldPage(env, request, dir, oldSha);
        const m = VARIANTS.find(([, f]) => toClient(f(old)) === cur);
        if (!m) return json({ error: `live page ${dir || '/'} differs from the branch version; nothing changed`, diff: firstDiff(cur, toClient(VARIANTS[1][1](old))) }, 409);
        variants[dir] = m;
      }
      if (await bucket.head(`${SLUG}/complete/index.html`)) return json({ error: 'complete/index.html already exists; nothing changed' }, 409);
      // 2. back up everything that gets overwritten
      for (const [dir] of PAGES) if (curText[dir] && !(await bucket.head(`${PREV}${dir}index.html`)))
        await bucket.put(`${PREV}${dir}index.html`, curText[dir].cur, { httpMetadata: { contentType: curText[dir].type || 'text/html; charset=utf-8' } });
      for (const [p] of ASSETS) {
        const o = await bucket.get(`${SLUG}/${p}`);
        if (o && !(await bucket.head(`${PREV}${p}`))) await bucket.put(`${PREV}${p}`, await o.arrayBuffer(), { httpMetadata: o.httpMetadata });
      }
      // 3. files first, pages last
      const done = [];
      for (const [p, from, type, want, size] of ASSETS) {
        const body = await asset(env, request, `/hamele/${p}`, want);
        if (body.byteLength !== size) throw new Error(`asset size: ${p}`);
        const src = await bucket.head(`${SLUG}/${from}`);
        const md = Object.assign({}, (src && src.httpMetadata) || {});
        md.contentType = md.contentType || type;
        if (md.contentDisposition) md.contentDisposition = md.contentDisposition.replace(/filename="[^"]*"/, `filename="${p.split('/').pop()}"`);
        const o = await bucket.put(`${SLUG}/${p}`, body, { httpMetadata: md });
        done.push([p, o.size, md.contentDisposition || null]);
      }
      const pages = [];
      for (const [dir, , newSha, vfrom] of PAGES) {
        const nw = toClient(variants[vfrom][1](await newPage(env, request, dir, newSha)));
        const type = (curText[vfrom] && curText[vfrom].type) || 'text/html; charset=utf-8';
        const o = await bucket.put(`${SLUG}/${dir}index.html`, nw, { httpMetadata: { contentType: type } });
        pages.push([dir || '/', variants[vfrom][0], o.size, await sha(nw)]);
      }
      return json({ ok: 1, assets: done, pages, backup: PREV });
    }
    if (op === 'rollback') {
      const restored = [];
      for (const [dir, oldSha] of PAGES) {
        if (!oldSha) continue;
        const b = await bucket.get(`${PREV}${dir}index.html`);
        if (!b) continue;
        const o = await bucket.put(`${SLUG}/${dir}index.html`, await b.text(), { httpMetadata: b.httpMetadata });
        restored.push([dir || '/', o.size]);
      }
      return json({ ok: 1, restored, note: 'new complete/ files left in place' });
    }
    return json({ error: 'unknown op' }, 400);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}
