import { open, send, quiet } from './lib.mjs';
const b = await open();
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAILED', n, e.message.split('\n')[0]); } };
const U = 'https://novakgs.com/samples/land-intel-listing/';
const page = async (w, h, s = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s }); await p.goto(U, { waitUntil: 'load' }); await quiet(p); return p; };
const maps = async (p) => { await p.getByRole('tab', { name: 'Maps' }).click(); await p.waitForTimeout(1200); };
const layers = (p, on) => p.evaluate((on) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const k = e.dataset.k || (e.closest('label') || e.parentElement).textContent.trim(); const w = on.some((x) => k === x || k.startsWith(x)); if (!e.disabled && e.checked !== w && e.closest('#pane-layers, .grp, .grps')) e.click(); } }, on);
const box = (p) => p.locator('#mapwrap').boundingBox();
const jpg = (o = {}) => ({ type: 'jpeg', quality: 88, ...o });





const p = await page(1600, 1000); await maps(p); const m = await box(p); await layers(p, ['aerial', 'boundary']);
await p.locator('[role=toolbar] button', { hasText: 'Distance' }).first().click(); await p.mouse.click(m.x + 430, m.y + 420); await p.waitForTimeout(500); await p.mouse.dblclick(m.x + 760, m.y + 270); await p.waitForTimeout(1500);
await p.locator('button', { hasText: 'Export PDF' }).first().click(); await p.waitForTimeout(1500); await p.getByPlaceholder('Your name').fill('Sample Buyer');
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 25000 }), p.locator('button:visible', { hasText: 'Create PDF' }).click()]);
await dl.saveAs('mreport.pdf'); const { readFileSync } = await import('node:fs'); send('mreport.pdf', readFileSync('mreport.pdf')); await b.close();
