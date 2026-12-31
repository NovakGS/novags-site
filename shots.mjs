import { open, send, quiet } from './lib.mjs';
const b = await open();
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAILED', n, e.message.split('\n')[0]); } };
const U = 'https://novakgs.com/samples/land-intel-listing/';
const page = async (w, h, s = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s }); await p.goto(U, { waitUntil: 'load' }); await quiet(p); return p; };
const maps = async (p) => { await p.getByRole('tab', { name: 'Maps' }).click(); await p.waitForTimeout(1200); };
const layers = (p, on) => p.evaluate((on) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const k = e.dataset.k || (e.closest('label') || e.parentElement).textContent.trim(); const w = on.some((x) => k === x || k.startsWith(x)); if (!e.disabled && e.checked !== w && e.closest('#pane-layers, .grp, .grps')) e.click(); } }, on);
const box = (p) => p.locator('#mapwrap').boundingBox();
const jpg = (o = {}) => ({ type: 'jpeg', quality: 88, ...o });




{ const p = await page(1600, 1000); await maps(p); const m = await box(p); await p.mouse.move(m.x + 575, m.y + 340); for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(300); }
  await p.addStyleTag({ content: '#thermals,#hint,#pwm-log,[role=toolbar],.mapwrap>button,.mapwrap>.zoom,.mapwrap .gsd,.mapwrap .zb{visibility:hidden!important}' });
  await layers(p, ['aerial', 'elevation', 'contours', 'boundary']); await p.waitForTimeout(1500); send('fan-elevation.jpg', await p.screenshot(jpg({ clip: { x: m.x + 100, y: m.y + 60, width: 1000, height: 700 } }))); await p.close(); }
const p = await page(1600, 1000); await maps(p); await p.locator('button', { hasText: '3D Interactive Map' }).first().click(); await p.waitForTimeout(12000);
await p.mouse.click(1323, 471); const m = { x: 400, y: 72, width: 1200, height: 896 }, snap = async (n) => send(n, await p.screenshot(jpg({ clip: m, timeout: 60000 })));
const f = p.frames().find((x) => /viewer3d/.test(x.url()));
const hush = () => f.evaluate(() => { for (const e of document.querySelectorAll('div,span,p')) if (/^Loading 3D model/.test(e.textContent.trim()) && e.getBoundingClientRect().width < 400) e.style.visibility = 'hidden'; });
const tog = (re) => p.evaluate((re) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const t = (e.closest('label') || e.parentElement).textContent.trim(); if (new RegExp(re).test(t) && e.getBoundingClientRect().width) e.click(); } }, re);
await tog('^Thermals \\('); await p.waitForTimeout(45000); await hush();
await snap('routes.jpg'); await p.mouse.click(1129, 624); await p.waitForTimeout(20000); await hush(); await snap('video.jpg');
await p.keyboard.press('Escape'); const x = p.locator('button[aria-label*="lose"]:visible, .x:visible'); console.log('close buttons', await x.count(), await p.evaluate(() => [...document.querySelectorAll('button')].filter((e) => /^[✕×]$/.test(e.textContent.trim()) && e.getBoundingClientRect().width).map((e) => e.className + e.id).join()));
await p.evaluate(() => { for (const e of document.querySelectorAll('button')) if (/^[✕×]$/.test(e.textContent.trim()) && e.getBoundingClientRect().width) e.click(); });
await tog('^Video Flight Paths'); await p.waitForTimeout(4000); await hush(); await snap('model.jpg');
await tog('^Photo Locations'); await p.waitForTimeout(2000); await p.mouse.move(900, 450); for (let i = 0; i < 2; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(900); } await p.waitForTimeout(7000); await hush(); await p.mouse.click(847, 239); await p.waitForTimeout(9000); await snap('photos.jpg');
await b.close();
