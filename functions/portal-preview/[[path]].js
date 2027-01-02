// The New Company Portal button in Land Intelligence (Gregg, Jan 2 2027):
//   /portal-preview/<key>/             a company's portal as it will look, before anything is live. Only someone with the
//                                      link can open it, its Request form sends nothing, and it stops after 14 days
//   /portal-preview/status/<slug>      what the button reads once a portal is live: that the website has it, its page and
//                                      company code work, and sign-in is on. It needs the record's own key
import { loadPortals, clean, cleanAll, drawFile, portalMade, PREVIEWS, STORE } from '../_lib/site-portals.js';
import { SCRIPTS } from '../_lib/site-portal-page.js';
import { TEST_PORTAL, TEST_LOGO } from '../_lib/site-portals-test.js';
import { PORTALS, PORTAL_BY_JOB, PORTAL_ROOT } from '../_lib/company-portals.js';
import { agentMode, portalByCode } from '../_lib/agents.js';

const DAYS = 14;
const HEAD = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...HEAD, 'Content-Type': 'application/json; charset=utf-8' } });
const plain = (status, words) => new Response(words, { status, headers: { ...HEAD, 'Content-Type': 'text/plain; charset=utf-8' } });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const BAR = (p) => `<style>body:has(#app){display:flex;flex-direction:column}body:has(#app) #app{flex:1;min-height:0;height:auto!important}
.nv-pre{flex:none;padding:8px 14px;background:#0a0d12;color:#e6eaee;font:13px/1.45 Roboto,Arial,sans-serif;border-bottom:2px solid #e8711a}.nv-pre b{color:#ffa45c}</style>
<div class="nv-pre"><b>Preview.</b> This is how the ${esc(p.company)} portal will look. It isn’t live, and nothing you send from here goes anywhere.</div>`;

async function status(env, request, slug) {
  const url = new URL(request.url), key = url.searchParams.get('key') || '';
  const o = await env.CLIENT_DATA.get(STORE);
  const all = o ? await o.json().catch(() => ({})) : {}, rec = ((all || {}).portals || {})[slug];
  if (!/^[0-9a-f]{32}$/.test(key) || !rec || rec.key !== key) return plain(404, 'Not found.');
  const { portals, problems } = cleanAll(all), p = portals[slug];
  if (rec.off === true) return json({ ready: !PORTALS[slug], off: true, problems: [] });
  if (!p) return json({ ready: false, problems: [problems[slug] || 'The saved record can’t be used.'] });
  const on = portalMade(p.job), bad = [];
  // this copy of the site reads the saved companies once a minute, so a new one, or a change, can take that long
  if (!on || JSON.stringify(on) !== JSON.stringify(p)) return json({ ready: false, waiting: true, problems: [] });
  const base = `${PORTAL_ROOT}${slug}/`;
  for (const f of ['index.html', ...SCRIPTS.map((s) => `hub/${s}`)]) { const d = await drawFile(env, p, base, f); if (!d) bad.push(`${f} can’t be made.`); else bad.push(...d.problems); }
  for (const f of ['brand/logo.webp', 'brand/logo.png']) if (!(await env.CLIENT_DATA.head(`${p.job}/${f}`))) bad.push(`${f} isn’t uploaded.`);
  if (portalByCode(p.code) !== p.job) bad.push('The company code opens a different portal.');
  if (!PORTAL_BY_JOB[p.job]) bad.push('The portal isn’t on the admin page.');
  return json({ ready: !bad.length, problems: bad, address: url.origin + base, code: p.code, signIn: agentMode(env, request).on });
}

export async function onRequest({ request, env, params }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Not allowed.');
  if (!env.CLIENT_DATA) return plain(503, 'Previews are not available right now.');
  const url = new URL(request.url), [key = '', ...rest] = (Array.isArray(params.path) ? params.path : [params.path || '']).filter(Boolean);
  if (key === 'status') { await loadPortals(env); return status(env, request, String(rest[0] || '')); }
  // the made-up company, on test copies only
  const test = key === 'test' && !/^(www\.)?novakgs\.com$/i.test(url.hostname);
  if (!test && !/^[0-9a-f]{32}$/.test(key)) return plain(404, 'Not found.');
  let rec = null, at = Date.now();
  if (test) rec = TEST_PORTAL;
  else {
    const o = await env.CLIENT_DATA.get(`${PREVIEWS}${key}/portal.json`);
    if (!o) return plain(404, 'Not found.');
    rec = await o.json().catch(() => null); at = +o.uploaded;
  }
  if (Date.now() - at > DAYS * 864e5) return plain(410, 'This preview has ended. Press Preview in the New Company Portal window for a new link.');
  const p = clean(String((rec || {}).slug || ''), rec);
  if (p.problem) return plain(422, p.problem);
  const base = `/portal-preview/${key}/`;
  if (!rest.length && !url.pathname.endsWith('/')) return new Response(null, { status: 302, headers: { ...HEAD, Location: base } });
  const file = rest.length ? rest.join('/') : 'index.html';
  if (/^brand\/logo\.(webp|png)$/.test(file)) {
    if (test) return env.ASSETS.fetch(new Request(url.origin + TEST_LOGO + file.slice(6)));
    const o = await env.CLIENT_DATA.get(`${PREVIEWS}${key}/${file.slice(6)}`);
    return o ? new Response(o.body, { headers: { ...HEAD, 'Content-Type': file.endsWith('png') ? 'image/png' : 'image/webp' } }) : plain(404, 'Not found.');
  }
  const d = await drawFile(env, p, base, file, { preview: true });
  if (!d) return plain(404, 'Not found.');
  const h = { ...HEAD, 'Content-Type': d.type };
  if (file !== 'index.html') return new Response(d.bytes, { headers: h });
  if (d.problems.length) console.error('portal preview:', d.problems.join('; '));
  return new HTMLRewriter().on('body', { element(el) { el.prepend(BAR(p), { html: true }); } }).transform(new Response(d.bytes, { headers: h }));
}
