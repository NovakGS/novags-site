#!/usr/bin/env node
// Reads the newest real listing and the public sample listing as visitors get them, and lists every feature the real one has
// that the sample doesn't. This is what catches a listing published from the PC. GitHub runs it every morning.
//   node tools/samples/live.mjs                     read both live pages
//   node tools/samples/live.mjs real.html sample.html   compare two saved pages (for a test)
// Left off on purpose: live-left-off.json, each with its reason.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';

const SITE = 'https://novakgs.com';
const here = (f) => new URL(f, import.meta.url);
const conf = JSON.parse(readFileSync(here('live-left-off.json'), 'utf8'));
const get = async (u) => {
  for (let i = 0; ; i++) {
    const r = await fetch(SITE + u, { headers: { 'User-Agent': 'NovakGS samples check (bot)' }, signal: AbortSignal.timeout(20000) }).catch((e) => ({ status: String(e) }));
    if (r.status === 200) return r.text();
    if (i === 2) throw new Error(`${u} answered ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 3000));
  }
};
const text = (h) => h.replace(/<em\b[\s\S]*?<\/em>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&trade;/g, '™').replace(/&rarr;/g, '').replace(/\s+/g, ' ').trim();
const all = (h, re) => [...h.matchAll(re)].map((m) => text(m[1])).filter(Boolean);

export function features(html) {
  const f = new Set(), add = (kind, list) => list.forEach((x) => f.add(`${kind}: ${x}`));
  add('Tab', all(html, /<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g));
  add('Media card', all(html, /class="mc-t">([\s\S]*?)<\/span>/g));
  // layer names without their dates and sizes, which belong to the property
  add('Map layer', [...html.matchAll(/<input type="checkbox" data-k="([\w-]+)"/g)].map((m) => m[1]));
  add('Quick view', all(html, /<button class="pre"[^>]*>([\s\S]*?)<\/button>/g));
  add('Download', all(html, /<strong>([\s\S]*?)<\/strong>/g).map((x) => x.replace(/\b(19|20)\d\d\b/g, '').replace(/\s+/g, ' ')));
  add('Section', all(html, /<h2[^>]*>([\s\S]*?)<\/h2>/g));
  // each tool on the page (thermals, measuring, 360 views, QR codes ...) comes in its own script
  add('Page tool', [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1].split('?')[0]).filter((u) => /\/js\/|\/listing-fixes\//.test(u) && !/vendor/.test(u))
    .map((u) => u.split('/').pop().replace(/\.js$/, '').replace(/^(sample|york)-/, '')));
  return f;
}

// layers that the page's layers.js adds to the map (Public Land, soils, zoning ...): its list of layers, kept to the ones this property has
export function addedLayers(js) {
  const has = (js.match(/return\s*\[([^\]]*)\]\.indexOf\(x\[0\]\)\s*>=\s*0/) || [])[1];
  if (!has) return [];
  const keys = new Set([...has.matchAll(/["']([\w-]+)["']/g)].map((m) => m[1]));
  return [...js.matchAll(/\[\s*'([\w-]+)',\s*'[^']*',\s*'([^']+)'/g)].filter((m) => keys.has(m[1]) && /^[A-Z]/.test(m[2])).map((m) => 'Added layer: ' + text(m[2]));
}

const [realFile, sampleFile] = process.argv.slice(2);
let real, sample;
try {
  [real, sample] = realFile ? [readFileSync(realFile, 'utf8'), readFileSync(sampleFile, 'utf8')] : await Promise.all([get(conf.real), get(conf.sample)]);
} catch (e) { console.error('Could not read the live pages: ' + e.message); process.exit(3); }
const R = features(real), S = features(sample);
if (!realFile) {
  const script = async (h) => { const m = h.match(/src="([^"]*\/js\/layers\.js[^"]*)"/); return m ? addedLayers(await get(m[1])) : []; };
  let r, t;
  try { [r, t] = await Promise.all([script(real), script(sample)]); } catch (e) { console.error('Could not read the layer lists: ' + e.message); process.exit(3); }
  if (!r.length || !t.length) { console.error('Could not read the layers that the pages add to the map. This check needs an update.'); process.exit(3); }
  r.forEach((x) => R.add(x)); t.forEach((x) => S.add(x));
}
if (R.size < 40 || S.size < 40) { console.error(`Could not read the pages' features (${R.size} and ${S.size} found). The page's layout may have changed, and this check needs an update.`); process.exit(3); }

const off = new Map(conf.leftOff.map((x) => [x.feature, x.reason]));
const missing = [...R].filter((x) => !S.has(x) && !off.has(x)), known = [...R].filter((x) => !S.has(x) && off.has(x));
const done = conf.leftOff.filter((x) => !R.has(x.feature) || S.has(x.feature));
const out = [];
if (missing.length) out.push('## The Sample Listing Is Behind the Newest Real Listing', '', 'On the real listing, not on the sample:', '', ...missing.map((x) => `- ${x}`), '',
  `Sample: ${SITE}${conf.sample}`, '', 'Each one either goes on the sample or gets a written reason in `tools/samples/live-left-off.json`.');
else out.push(`## The Sample Listing Has Every Feature This Check Can See (${R.size})`);
if (known.length) out.push('', '### Left Off on Purpose', '', ...known.map((x) => `- **${x}:** ${off.get(x)}`));
if (done.length) out.push('', '### On the Left Off List but No Longer Missing', '', ...done.map((x) => `- ${x.feature}`));
const t = out.join('\n');
console.log(t);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, t + '\n');
if (process.env.REPORT_FILE) writeFileSync(process.env.REPORT_FILE, t);
process.exit(missing.length ? 1 : 0);
