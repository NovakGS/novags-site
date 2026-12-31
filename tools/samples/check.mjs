#!/usr/bin/env node
// Samples Check: stops a website update when a product changed and its public sample didn't.
// How it works, and what it can't see: tools/samples/README.md
//
//   node tools/samples/check.mjs                      check this copy of the site
//   node tools/samples/check.mjs --base origin/main   also check how the record changed since main (what GitHub runs)
//   node tools/samples/check.mjs record <product> "what changed on the sample"
//   node tools/samples/check.mjs record <product> --seen "what you saw on the live sample page"   (sample published from the PC)
//   node tools/samples/check.mjs record <product> --left-off "why the sample doesn't get it"      (Gregg is shown the reason)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const LIST = 'tools/samples/samples.json', RECORD = 'tools/samples/record.json';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const read = (p) => readFileSync(ROOT + p, 'utf8');
const conf = JSON.parse(read(LIST));
const files = [...new Set(git('ls-files', '-z', '--cached', '--others', '--exclude-standard').toString().split('\0'))].filter((f) => f && existsSync(ROOT + f)).sort();

const re = (g) => new RegExp('^' + g.split('**').map((s) => s.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$');
const pick = (globs, not = []) => { const y = globs.map(re), n = not.map(re); return files.filter((f) => y.some((r) => r.test(f)) && !n.some((r) => r.test(f))); };
// one short fingerprint for a set of files; line endings don't count
const print = (list) => {
  if (!list.length) return '';
  const h = createHash('sha256');
  for (const f of list) {
    let b = readFileSync(ROOT + f);
    if (!b.subarray(0, 8000).includes(0)) b = Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'));
    h.update(f + '\0' + createHash('sha256').update(b).digest('hex') + '\n');
  }
  return h.digest('hex').slice(0, 16);
};
const now = (p) => ({ product: print(pick(p.product, p.ignore)), sample: print(pick(p.sample)) });
const ours = JSON.parse(existsSync(ROOT + RECORD) ? read(RECORD) : '{"products":{}}');
const words = (s) => String(s || '').trim().split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;

const args = process.argv.slice(2);
if (args[0] === 'record') {
  const p = conf.products.find((x) => x.id === args[1]);
  if (!p) quit(`Which product? One of: ${conf.products.map((x) => x.id).join(', ')}`);
  const how = args[2] === '--left-off' ? 'left off' : args[2] === '--seen' ? 'seen live' : 'updated';
  const why = how === 'updated' ? args[2] : args[3];
  if (words(why) < 4) quit('Say what changed, or why it was left off, in at least a few words. Gregg reads this.');
  const n = now(p), was = ours.products[p.id];
  if (how === 'updated' && !p.sample.length) quit(`${p.sampleOnPc}\nUse --seen with what you saw there, or --left-off with the reason.`);
  if (how === 'seen live' && p.sample.length) quit('This sample is in the repo, so change its files. --seen is only for a sample published from the PC.');
  if (how === 'updated' && was && was.product !== n.product && was.sample === n.sample) quit(`Nothing changed on the ${p.name} sample. Update it, or use --left-off with the reason.`);
  ours.products[p.id] = { ...n, how, note: why.trim(), date: new Date().toISOString().slice(0, 10) };
  if (how === 'left off') (ours.leftOff ||= []).push({ product: p.id, name: p.name, date: ours.products[p.id].date, reason: why.trim() });
  writeFileSync(ROOT + RECORD, JSON.stringify(ours, null, 2) + '\n');
  console.log(`${p.name}: recorded as ${how}.`);
  process.exit(0);
}
function quit(m) { console.error(m); process.exit(2); }

const bad = [], left = [], notes = [];
const baseRef = args.includes('--base') ? args[args.indexOf('--base') + 1] : '';
let theirs = null;
if (baseRef) {
  git('rev-parse', '--verify', baseRef + '^{commit}');                        // a base that can't be read is an error, not a pass
  if (git('ls-tree', '--name-only', baseRef, RECORD).toString().trim()) theirs = JSON.parse(git('show', `${baseRef}:${RECORD}`).toString());
}

for (const p of conf.products) {
  const n = now(p), r = ours.products[p.id], b = theirs && theirs.products[p.id];
  const page = p.samplePages.join(' and ');
  if (!r) { bad.push([p.name, `Nothing is recorded for its sample (${page}).`]); continue; }
  if (r.product !== n.product) bad.push([p.name, `The product changed, and its sample wasn't updated.`, page,
    p.sampleOnPc ? `${p.sampleOnPc} Then run: node tools/samples/check.mjs record ${p.id} --seen "what you saw"`
      : `Make the same change on the sample, then run: node tools/samples/check.mjs record ${p.id} "what changed"`]);
  else if (r.sample !== n.sample) bad.push([p.name, 'The sample changed after it was last recorded.', page, `Run: node tools/samples/check.mjs record ${p.id} "what changed"`]);
  // the record itself can't be edited past the check: a new product fingerprint needs a changed sample, a look at the live one, or a reason
  if (b && b.product !== r.product) {
    if (r.how === 'updated' && b.sample === r.sample) bad.push([p.name, 'It is recorded as updated, but no sample file changed.', page]);
    if (words(r.note) < 4) bad.push([p.name, 'The record has no written explanation.', page]);
    if (r.how === 'left off' && !(ours.leftOff || []).some((x) => x.product === p.id && x.reason === r.note)) bad.push([p.name, 'It is recorded as left off, but the reason is missing from the list Gregg sees.', page]);
    if (r.how === 'seen live') notes.push(`${p.name}: the live sample was looked at ("${r.note}").`);
  }
}
if (theirs) {
  const had = JSON.stringify((theirs.leftOff || []));
  left.push(...(ours.leftOff || []).slice((theirs.leftOff || []).length));
  if (JSON.stringify((ours.leftOff || []).slice(0, (theirs.leftOff || []).length)) !== had) bad.push(['Left Off list', 'A past reason was changed or removed. Reasons are only added.']);
  const was = JSON.parse(git('show', `${baseRef}:${LIST}`).toString());
  for (const p of was.products) if (!conf.products.some((x) => x.id === p.id)) bad.push([p.name, 'This product was taken off the list of samples to watch.']);
}
for (const s of conf.sameFile) {
  if (!existsSync(ROOT + s.product) || !existsSync(ROOT + s.sample) || print([s.product]).length === 0
    || !readFileSync(ROOT + s.product).equals(readFileSync(ROOT + s.sample))) bad.push([s.name, `The sample's copy is not the same file as the product's.`, s.sample, `Copy ${s.product} over it.`]);
}
{
  const v = conf.sameVersion, ver = (t, f) => [...t.matchAll(new RegExp(f.replace(/[.]/g, '\\.') + '\\?v=([\\w.-]+)', 'g'))].map((m) => m[1]);
  const src = v.from.map(read).join('\n');
  for (const f of v.files) {
    const want = ver(src, f)[0];
    if (!want) { bad.push([f, 'The version the products use was not found.', v.from.join(', ')]); continue; }
    for (const page of v.in) for (const got of ver(read(page), f)) if (got !== want) bad.push([f, `The sample asks for version ${got}. The products use ${want}.`, page]);
  }
}
{
  const c = conf.noClientDetails;
  for (const f of pick(c.in)) {
    if (!/\.(html|js|json|css|csv|txt|md|geojson)$/i.test(f)) continue;
    // notes in the code don't show on the page
    const t = read(f).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const w of c.words) if (t.toLowerCase().includes(w.toLowerCase())) bad.push(['Client details', `"${w}" is in a public sample.`, f]);
  }
}
{
  const known = new Set([...pick(conf.shared), ...conf.products.flatMap((p) => [...pick(p.product), ...pick(p.sample)])]);
  for (const f of pick(conf.watched)) if (!known.has(f)) bad.push(['New file', 'It belongs to a product or a sample, but tools/samples/samples.json doesn\'t say which.', f]);
}

const CHECK = [LIST, 'tools/samples/check.mjs', 'tools/samples/live.mjs', 'tools/samples/live-left-off.json', '.github/workflows/samples-check.yml', '.github/workflows/samples-live.yml'];
const changed = theirs ? git('diff', '--name-only', baseRef, '--', ...CHECK).toString().split('\n').filter(Boolean) : [];
if (changed.length) notes.push(`The check itself was changed: ${changed.join(', ')}.`);

const out = [];
if (bad.length) {
  out.push('## Stopped: a Sample Is Behind', '');
  for (const [name, what, where, fix] of bad) out.push(`- **${name}:** ${what}${where ? ` (${where})` : ''}${fix ? `\n  - ${fix}` : ''}`);
} else out.push('## Samples Match', '', ...conf.products.map((p) => { const r = ours.products[p.id]; return `- **${p.name}:** ${r.how}, ${r.date}. ${r.note}`; }));
if (left.length) out.push('', '## Left Off a Sample on Purpose', '', ...left.map((x) => `- **${x.name}** (${x.date}): ${x.reason}`));
if (notes.length) out.push('', '## Worth a Look', '', ...notes.map((x) => `- ${x}`));
out.push('', '## Not Seen by This Check', '', ...conf.products.filter((p) => p.productOnPc || p.sampleOnPc).map((p) => `- **${p.name}:** ${p.productOnPc || p.sampleOnPc}`));
const text = out.join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
// what Gregg is told once this is on the live site: samples left off on purpose, samples behind, and changes to this check
if (process.env.TELL_FILE) writeFileSync(process.env.TELL_FILE, [
  ...(bad.length ? ['**Behind**', ...bad.map(([n, w, where]) => `- **${n}:** ${w}${where ? ` (${where})` : ''}`), ''] : []),
  ...(left.length ? ['**Left off on purpose**', ...left.map((x) => `- **${x.name}:** ${x.reason}`), ''] : []),
  ...(changed.length ? ['**The check itself was changed**', ...changed.map((f) => `- ${f}`)] : []),
].join('\n'));
process.exit(bad.length ? 1 : 0);
