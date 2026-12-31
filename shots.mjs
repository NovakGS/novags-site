import { open, send, quiet } from './lib.mjs';
const b = await open();
const step = async (n, f) => { try { await f(); console.log('ok', n); } catch (e) { console.log('FAILED', n, e.message.split('\n')[0]); } };
const U = 'https://novakgs.com/samples/land-intel-listing/';
const page = async (w, h, s = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s }); await p.goto(U, { waitUntil: 'load' }); await quiet(p); return p; };
const maps = async (p) => { await p.getByRole('tab', { name: 'Maps' }).click(); await p.waitForTimeout(1200); };
const layers = (p, on) => p.evaluate((on) => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const k = e.dataset.k || (e.closest('label') || e.parentElement).textContent.trim(); const w = on.some((x) => k === x || k.startsWith(x)); if (!e.disabled && e.checked !== w && e.closest('#pane-layers, .grp, .grps')) e.click(); } }, on);
const box = (p) => p.locator('#mapwrap').boundingBox();
const jpg = (o = {}) => ({ type: 'jpeg', quality: 88, ...o });
const job1 = async () => {
  const p = await page(1600, 1000); await maps(p);
  console.log(await p.evaluate(() => JSON.stringify([...document.getElementById('mapwrap').children].map((e) => [e.tagName, e.id, e.className.baseVal ?? e.className, e.offsetWidth, e.offsetHeight]))));
  const m = await box(p), cx = m.x + 575, cy = m.y + 340;
  await p.mouse.move(cx, cy); for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(300); }
  await p.addStyleTag({ content: '#thermals,#hint,#pwm-log,[role=toolbar],.mapwrap>button,.mapwrap>.zoom,.mapwrap .gsd,.mapwrap .zb{visibility:hidden!important}' });
  for (const [n, on] of Object.entries({ 'fan-ortho': ['aerial', 'boundary'], 'fan-thermal': ['thermal', 'deer', 'boundary'], 'fan-terrain': ['aerial', 'valleys', 'points', 'south', 'ridges', 'benches', 'contours', 'boundary'], 'fan-parcels': ['aerial', 'parcels', 'boundary'], 'fan-soils': ['aerial', 'soils', 'boundary'] }))
    await step(n, async () => { await layers(p, on); await p.waitForTimeout(1500); send(n + '.jpg', await p.screenshot(jpg({ clip: { x: m.x + 100, y: m.y + 60, width: 1000, height: 700 } }))); });
  await p.close();
};
const job2 = async () => {
  const p = await page(1600, 1000);
  await step('facts', async () => send('facts.jpg', await p.screenshot(jpg({ clip: { x: 540, y: 80, width: 920, height: 646 } }))));
  await step('gallery', async () => { await p.locator('.mcard', { hasText: 'Photographs' }).click(); await p.waitForTimeout(5000); send('gallery.jpg', await p.screenshot(jpg({ clip: { x: 400, y: 72, width: 1200, height: 896 } }))); });
  await maps(p); const m = await box(p);
  await step('water', async () => { await layers(p, ['aerial', 'streams', 'drainage', 'contours', 'boundary']); await p.waitForTimeout(1500); send('water.jpg', await p.screenshot(jpg({ clip: m }))); });
  await step('parcels', async () => { await layers(p, ['aerial', 'soils', 'parcels', 'boundary']); await p.waitForTimeout(1500); send('parcels.jpg', await p.screenshot(jpg({ clip: m }))); });
  await step('measure', async () => {
    await layers(p, ['aerial', 'boundary']); const T = (n) => p.locator('[role=toolbar] button', { hasText: n }).first(), at = async (l) => { for (const [x, y] of l) { await p.mouse.click(m.x + x, m.y + y); await p.waitForTimeout(350); } };
    await T('Distance').click(); await at([[430, 420], [760, 270]]); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    await T('Area').click(); await at([[690, 520], [780, 520], [785, 660], [680, 640]]); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
    send('measure.jpg', await p.screenshot(jpg({ clip: m }))); console.log(await p.evaluate(() => [...document.querySelectorAll('#pwm-log button, #mapwrap button')].map((x) => x.textContent.trim() || x.title).join(' | ')));
  });
  await step('thermal', async () => { await p.locator('button', { hasText: 'Thermal Map & Deer Count' }).first().click(); await p.waitForTimeout(2500);
    console.log(await p.evaluate(() => JSON.stringify([...document.querySelectorAll('.mk')].filter((e) => e.getBoundingClientRect().width).slice(0, 4).map((e) => [e.className, e.title, e.getBoundingClientRect().x])))); 
    await p.evaluate(() => { const k = [...document.querySelectorAll('.mk')].filter((e) => e.getBoundingClientRect().width); (k[2] || k[0])?.click(); }); await p.waitForTimeout(2500); send('thermal.jpg', await p.screenshot(jpg({ clip: m }))); });
  await p.close();
};
const job3 = async () => {
  const p = await page(1600, 1000); await maps(p); await p.locator('button', { hasText: '3D Interactive Map' }).first().click(); await p.waitForTimeout(30000);
  const f = p.frames().find((x) => x !== p.mainFrame() && /viewer/.test(x.url())) || p.frames()[1]; console.log(f.url());
  await f.locator('button', { hasText: 'Got it' }).click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(12000);
  const m = { x: 400, y: 72, width: 1200, height: 896 };
  await step('routes', async () => send('routes.jpg', await p.screenshot(jpg({ clip: m, timeout: 60000 }))));
  await step('video', async () => { console.log(await f.evaluate(() => JSON.stringify([...document.querySelectorAll('div,button')].filter((e) => /^V\d+$/.test(e.textContent.trim())).slice(0, 5).map((e) => e.outerHTML.slice(0, 160))))); });
  await step('model', async () => { await p.evaluate(() => { for (const e of document.querySelectorAll('input[type=checkbox]')) { const t = (e.closest('label') || e.parentElement).textContent; if (/Video Flight Paths|Thermals \(/.test(t) && e.checked && e.getBoundingClientRect().width) e.click(); } }); await p.waitForTimeout(6000); send('model.jpg', await p.screenshot(jpg({ clip: m, timeout: 60000 }))); });
  await p.close();
};
await Promise.all([job1(), job2(), job3()].map((x) => x.catch((e) => console.log('JOB FAILED', e.message.split('\n')[0]))));
await b.close();
