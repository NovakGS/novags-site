import { open, send, quiet } from './lib.mjs';
const b = await open();
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAILED', n, e.message.split('\n')[0]); } };
const U = 'https://novakgs.com/samples/land-intel-listing/';
const page = async (w, h, s = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s }); await p.goto(U, { waitUntil: 'load' }); await quiet(p); return p; };
const maps = async (p) => { await p.getByRole('tab', { name: 'Maps' }).click(); await p.waitForTimeout(1200); };
const layers = (p, on) => p.evaluate((on) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const k = e.dataset.k || (e.closest('label') || e.parentElement).textContent.trim(); const w = on.some((x) => k === x || k.startsWith(x)); if (!e.disabled && e.checked !== w && e.closest('#pane-layers, .grp, .grps')) e.click(); } }, on);
const box = (p) => p.locator('#mapwrap').boundingBox();
const jpg = (o = {}) => ({ type: 'jpeg', quality: 88, ...o });


const job2 = async () => {
  const p = await page(1600, 1000); await maps(p); const m = await box(p);
  await layers(p, ['aerial', 'boundary']); const T = (n) => p.locator('[role=toolbar] button', { hasText: n }).first();
  const draw = async (n, l) => { await T(n).click(); for (const [x, y] of l.slice(0, -1)) { await p.mouse.click(m.x + x, m.y + y); await p.waitForTimeout(450); } const [x, y] = l.at(-1); await p.mouse.dblclick(m.x + x, m.y + y); await p.waitForTimeout(1200); };
  await draw('Distance', [[430, 420], [760, 270]]); await p.locator('button', { hasText: 'Export PDF' }).first().click(); await p.waitForTimeout(2500);
  const inp = p.locator('input[type=text]:visible, input:not([type]):visible'); console.log('inputs', await inp.count(), await p.evaluate(() => [...document.querySelectorAll('[role=dialog],dialog')].filter((e) => e.getBoundingClientRect().width).map((e) => e.innerText.slice(0, 400)).join('##')));
  send('pdfask.jpg', await p.screenshot(jpg({ quality: 60 })));
  if (await inp.count()) { for (const i of await inp.all()) await i.fill('Sample Buyer'); }
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 25000 }), p.locator('[role=dialog] button:visible, dialog button:visible, form button:visible, button:visible').filter({ hasText: /^(Create|Make|Save|Export|Download|Continue|Get).{0,20}(PDF|Report)?$/i }).last().click()]);
  await dl.saveAs('mreport.pdf'); const { readFileSync } = await import('node:fs'); send('mreport.pdf', readFileSync('mreport.pdf'));
  await p.close();
};
const job3 = async (photo) => {
  const p = await page(1600, 1000); await maps(p); await p.locator('button', { hasText: '3D Interactive Map' }).first().click(); await p.waitForTimeout(12000);
  await p.mouse.click(1323, 471); const m = { x: 400, y: 72, width: 1200, height: 896 }, snap = async (n) => send(n, await p.screenshot(jpg({ clip: m, timeout: 60000 })));
  const tog = (re) => p.evaluate((re) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const t = (e.closest('label') || e.parentElement).textContent.trim(); if (new RegExp(re).test(t) && e.getBoundingClientRect().width) e.click(); } }, re);
  await tog('^Thermals \\(');
  if (!photo) { await p.waitForTimeout(8000); await p.mouse.click(1129, 624); await p.waitForTimeout(26000); await snap('video.jpg'); }
  else { await tog('^Video Flight Paths'); await p.waitForTimeout(12000); await snap('model.jpg'); await tog('^Photo Locations'); await p.waitForTimeout(3000); await p.mouse.move(900, 500); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(700); } await p.waitForTimeout(8000); await snap('photos1.jpg'); }
  await p.close();
};
await Promise.all([job2(), job3(false), job3(true)].map((x) => x.catch((e) => console.log('JOB FAILED', e.message.split('\n')[0]))));
await b.close();
