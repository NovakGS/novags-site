#!/usr/bin/env node
// New portals check. Every portal made with the New Company Portal button is drawn from the Sample Company Portal each
// time it is opened (functions/_lib/site-portals.js). This draws a made-up company's portal from the sample as it is in
// this copy of the site, and stops the update when the sample was reworded in a way that would leave "Your Brokerage", the
// sample's logo, or its colors on a real company's portal.
//
//   node tools/portals/check.mjs
//
// When it stops: each line names the page or script, and what it couldn't find. Change that line's search text in
// functions/_lib/site-portal-page.js to match the sample's new wording, in the same update.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = (p) => readFileSync(ROOT + p, 'utf8');
const load = (p) => import('data:text/javascript;base64,' + Buffer.from(read(p)).toString('base64'));
const { drawPage, drawScript, SCRIPTS, MASTER, MASTER_SCRIPTS } = await load('functions/_lib/site-portal-page.js');
const { TEST_PORTAL: T } = await load('functions/_lib/site-portals-test.js');

const portal = (o) => ({ ...T, tab: `${T.short} Listing Pages`, title: `${T.company} Portal`, fontCss: T.font_css, ...o });
const companies = [portal({}), portal({ company: 'O’Brien & Sons “Land” Co.', title: 'O’Brien & Sons “Land” Co. Portal', tab: 'Your Listing Pages', font: 'Roboto', fontCss: '', role: '', office: '' })];
const bad = new Set();
for (const p of companies) for (const opts of [{}, { preview: true }]) {
  const base = opts.preview ? '/portal-preview/0123456789abcdef0123456789abcdef/' : '/client-portals/summit-ridge/';
  const page = drawPage(read(MASTER.slice(1) + 'index.html'), p, base, opts);
  page.problems.forEach((x) => bad.add(x));
  for (const s of SCRIPTS) {
    const d = drawScript(s, read(MASTER_SCRIPTS.slice(1) + s), p, base, opts);
    d.problems.forEach((x) => bad.add(x));
    try { new vm.Script(d.text, { filename: s }); } catch (e) { bad.add(`${s}: doesn’t run (${e.message})`); }
  }
}
if (bad.size) {
  console.log('## Stopped: New Company Portals Would Show the Sample’s Own Words\n');
  for (const x of bad) console.log(`- ${x}`);
  console.log('\nFix: functions/_lib/site-portal-page.js, so it finds the sample’s new wording.');
  process.exit(1);
}
console.log('New company portals draw cleanly from the sample.');
