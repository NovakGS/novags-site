import { open, send } from './lib.mjs';
const b = await open(); const P = 'https://novakgs.com', L = 'https://novakgs.com';
const jpg = { type: 'jpeg', quality: 72 };
const go = async (name, url, w, h, mobile, act) => { try {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 }); const p = await c.newPage(); const bad = [];
  p.on('response', r => { if (r.status() >= 400 && /novag|novakgs/.test(r.url())) bad.push(r.status() + ' ' + r.url()); }); p.on('pageerror', e => bad.push('ERR ' + e.message.slice(0, 150)));
  await p.goto(url, { waitUntil: 'load', timeout: 45000 }); await p.waitForTimeout(2500);
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
  const H = await p.evaluate(async () => { const H = document.documentElement.scrollHeight; for (let y = 0; y < H; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 90)); } scrollTo(0, 0); return H; }); await p.waitForTimeout(700);
  const info = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, broken: [...document.images].filter(i => i.complete && !i.naturalWidth && i.src && i.offsetParent).map(i => i.src), pw: (document.body.innerText.match(/Peaceful Waters|26-24\d|Caledonia|Dropbox Sign|leaf-off|Landforms/gi) || []) }));
  console.log(name, H, JSON.stringify(info), bad.slice(0, 5).join(' | '));
  if (act) await act(p); send(name + '.jpg', await p.screenshot({ ...jpg, fullPage: true })); await c.close();
} catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); } };

const tab = (t) => async (p) => { await p.evaluate(() => document.querySelectorAll('#ptour,#tour,[class*=tour-],.pt-wrap').forEach(e => e.id !== 'x' && getComputedStyle(e).position === 'fixed' && e.remove())); await p.waitForTimeout(2500); const s = p.getByText('Skip tour'); if (await s.count()) await s.first().click({ timeout: 3000 }).catch(() => {});
  await p.locator('button:visible,a:visible,[role=tab]:visible', { hasText: new RegExp('^\\s*' + t + '\\s*$') }).first().click({ timeout: 5000 }).catch(e => console.log('tab', t, e.message.split('\n')[0])); await p.waitForTimeout(800);
  const el = await p.evaluateHandle(() => [...document.querySelectorAll('*')].filter(e => e.offsetParent && e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.clientWidth - a.clientWidth)[0] || null);
  console.log(t, 'broken', JSON.stringify(await p.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await new Promise(r => setTimeout(r, 2500)); return [...document.images].filter(i => i.offsetParent && !i.naturalWidth).map(i => i.src); }))); };
const grow = (t) => async (p) => { await tab(t)(p); const v = p.viewportSize(); if (v.width > 1000) { await p.setViewportSize({ width: 1440, height: 5200 }); await p.waitForTimeout(1500); } };



const { readFileSync } = await import('node:fs'); const { createHash } = await import('node:crypto'); const { execSync } = await import('node:child_process');
const H = JSON.parse(readFileSync('h.json')); let same = 0; const diff = [];
await Promise.all(Object.entries(H).map(async ([f, h]) => { const r = await fetch(P + '/' + f + '?v=live' + Date.now()); const x = createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex'); x === h ? same++ : diff.push(f + ' ' + r.status); }));
console.log('LIVE FILES SAME', same, 'DIFF', diff.join(', '));
for (const u of ['fan-parcels.webp', 'fan-landforms.webp', 'listing-thermal.webp', 'showcase/kmz.webp']) console.log('old', u, (await fetch(P + '/client-order/sample/' + u)).status);
const html = await (await fetch(P + '/samples/company-portal/')).text(); console.log('html names', (html.match(/Peaceful Waters|Caledonia|Columbia County|26-24\d|22582\d\d|Dropbox/gi) || []).join(',') || 'none');
const go2 = async (...a) => go(...a); const cp = P + '/samples/company-portal/';

const two = (list) => list.reduce((q, f) => q.then(f), Promise.resolve());
await Promise.all([two([() => go('L-get-d', cp, 1440, 900, false, grow('What You Get')), () => go('L-li-p', P + '/land-intelligence/', 390, 844, true)]), two([() => go('L-samples-p', P + '/samples/', 390, 844, true), () => go('L-vol-p', P + '/samples/volumetrics/', 390, 844, true), () => go('L-vol-d', P + '/samples/volumetrics/', 1440, 900, false)]), go('L-li-d', P + '/land-intelligence/', 1440, 900, false)]);
await b.close(); try { console.log(execSync('node tools/samples/live.mjs', { encoding: 'utf8' }).split('\n')[0], 'LIVE CODE 0'); } catch (e) { console.log(e.stdout, 'LIVE CODE', e.status); }
