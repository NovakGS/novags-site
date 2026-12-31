import { open, send, quiet } from './lib.mjs';
const b = await open();
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAILED', n, e.message.split('\n')[0]); } };
const U = 'https://novakgs.com/samples/land-intel-listing/';
const page = async (w, h, s = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s }); await p.goto(U, { waitUntil: 'load' }); await quiet(p); return p; };
const maps = async (p) => { await p.getByRole('tab', { name: 'Maps' }).click(); await p.waitForTimeout(1200); };
const layers = (p, on) => p.evaluate((on) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const k = e.dataset.k || (e.closest('label') || e.parentElement).textContent.trim(); const w = on.some((x) => k === x || k.startsWith(x)); if (!e.disabled && e.checked !== w && e.closest('#pane-layers, .grp, .grps')) e.click(); } }, on);
const box = (p) => p.locator('#mapwrap').boundingBox();
const jpg = (o = {}) => ({ type: 'jpeg', quality: 88, ...o });



const p = await page(1600, 1000); await maps(p); await p.locator('button', { hasText: '3D Interactive Map' }).first().click(); await p.waitForTimeout(12000);
await p.mouse.click(1323, 471); const m = { x: 400, y: 72, width: 1200, height: 896 }, snap = async (n) => send(n, await p.screenshot(jpg({ clip: m, timeout: 60000 })));
const tog = (re) => p.evaluate((re) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const t = (e.closest('label') || e.parentElement).textContent.trim(); if (new RegExp(re).test(t) && e.getBoundingClientRect().width) e.click(); } }, re);
await tog('^Thermals \\('); await tog('^Video Flight Paths'); await p.waitForTimeout(55000); await snap('model.jpg');
await tog('^Photo Locations'); await p.waitForTimeout(2500); await p.mouse.move(900, 450); for (let i = 0; i < 2; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(900); } await p.waitForTimeout(9000); await snap('photos0.jpg');
await tog('^Photo Locations'); await tog('^Video Flight Paths'); await p.waitForTimeout(3000); await snap('v0.jpg');
await b.close();
