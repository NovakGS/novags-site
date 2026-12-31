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
  const p = await page(1600, 1000);
  await step('facts', async () => send('facts.jpg', await p.screenshot(jpg({ clip: { x: 408, y: 74, width: 1180, height: 829 } }))));
  await maps(p); const m = await box(p);
  await step('measure', async () => {
    await layers(p, ['aerial', 'boundary']); const T = (n) => p.locator('[role=toolbar] button', { hasText: n }).first();
    const draw = async (n, l) => { await T(n).click(); for (const [x, y] of l.slice(0, -1)) { await p.mouse.click(m.x + x, m.y + y); await p.waitForTimeout(450); } const [x, y] = l.at(-1); await p.mouse.dblclick(m.x + x, m.y + y); await p.waitForTimeout(1200); };
    await draw('Area', [[690, 520], [775, 515], [778, 660], [680, 640]]); await draw('Distance', [[430, 420], [760, 270]]); await p.mouse.move(m.x + 200, m.y + 600);
    await p.waitForTimeout(1500); send('measure.jpg', await p.screenshot(jpg({ clip: m })));
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.locator('button', { hasText: 'Export PDF' }).first().click()]); await dl.saveAs('mreport.pdf'); const { readFileSync } = await import('node:fs'); send('mreport.pdf', readFileSync('mreport.pdf'));
  });
  await step('report', async () => { const u = await p.evaluate(() => [...document.querySelectorAll('a[href$=".pdf"]')].map((a) => a.href).find((h) => /deer|thermal/i.test(h))); console.log(u); send('report.pdf', Buffer.from(await (await fetch(u)).arrayBuffer())); });
  await p.close();
};
const job4 = async () => {
  const q = await page(1600, 900, 0.75); send('listing-sample.jpg', await q.screenshot(jpg()));
  await q.goto(U + 'mls-media/', { waitUntil: 'load' }); await quiet(q); await q.waitForTimeout(4000); send('mls-sample.jpg', await q.screenshot(jpg())); await q.close();
  const p = await page(1600, 1030); await maps(p); const clip = { x: 400, y: 72, width: 1200, height: 929 };
  await p.addStyleTag({ content: '#thermals{visibility:hidden!important}' });
  const pre = async (n) => { await p.locator('.pre', { hasText: n }).first().click(); };
  await step('t1', async () => { await layers(p, ['aerial', 'elevation', 'contours', 'drainage', 'south', 'boundary']); await p.waitForTimeout(1500); send('map-t1.jpg', await p.screenshot(jpg({ clip }))); });
  await step('t2', async () => { await pre('Cover & Edges'); await p.waitForTimeout(1500); send('map-t2.jpg', await p.screenshot(jpg({ clip }))); });
  await step('t3', async () => { await p.locator('button', { hasText: 'Thermal Map & Deer Count' }).first().click(); await p.waitForTimeout(2500); send('map-t3.jpg', await p.screenshot(jpg({ clip }))); });
  await p.close();
};
const job3 = async () => {
  const p = await page(1600, 1000); await maps(p); await p.locator('button', { hasText: '3D Interactive Map' }).first().click(); await p.waitForTimeout(12000);
  const f = p.frames().find((x) => /viewer3d/.test(x.url()));
  await p.mouse.click(1323, 471); await p.waitForTimeout(500);
  await f.waitForFunction(() => ![...document.querySelectorAll('*')].some((e) => !e.children.length && /Loading 3D model/.test(e.textContent) && e.getBoundingClientRect().width && getComputedStyle(e).visibility !== 'hidden'), null, { timeout: 70000 }).catch(() => console.log('still loading'));
  const m = { x: 400, y: 72, width: 1200, height: 896 }, snap = async (n) => send(n, await p.screenshot(jpg({ clip: m, timeout: 60000 })));
  const tog = (re) => p.evaluate((re) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const t = (e.closest('label') || e.parentElement).textContent.trim(); if (new RegExp(re).test(t) && e.getBoundingClientRect().width) e.click(); } }, re);
  await step('routes', async () => { await tog('^Thermals \\('); await p.waitForTimeout(3000); await snap('routes.jpg'); });
  await step('video', async () => { await p.mouse.click(1129, 624); await p.waitForTimeout(9000); await snap('video.jpg'); });
  await step('photos', async () => { await p.keyboard.press('Escape'); await tog('^Video Flight Paths'); await tog('^Photo Locations'); await p.waitForTimeout(4000); await snap('photos0.jpg'); });
  await step('model', async () => { await tog('^Photo Locations'); await p.waitForTimeout(4000); await snap('model.jpg'); });
  await p.close();
};
await Promise.all([job2(), job3(), job4()].map((x) => x.catch((e) => console.log('JOB FAILED', e.message.split('\n')[0]))));
await b.close();
