import { open, send } from './lib.mjs';
const S = 'https://novakgs.com/samples/land-intel-listing/'; const b = await open();
const run = async (n, w, h, mob) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }); const p = await c.newPage(); p.setDefaultTimeout(6000); const bad = []; p.on('pageerror', e => bad.push(e.message.slice(0, 100))); p.on('response', r => r.status() >= 400 && bad.push(r.status() + r.url().slice(0, 100)));
  await p.goto(S, { waitUntil: 'load' }); await p.waitForTimeout(3500); await p.addStyleTag({ content: '#tour{display:none!important}' });
  const step = async (k, f) => { try { await f(); } catch (e) { console.log('CHECK', n, k, 'FAILED', e.message.slice(0, 250).replace(/\n/g, ' ')); } };
  await step('maps', async () => {
    await p.evaluate(() => { const t = [...document.querySelectorAll('button,a,[role=tab]')].filter(x => /^\s*Maps\s*$/i.test(x.textContent) && x.getClientRects().length); console.log(t.length); t[0].click(); }); await p.waitForTimeout(3500);
    send(n + '-m1.jpg', await p.screenshot({ type: 'jpeg', quality: 75 }));
    const lay = p.locator('label.pw-ly[data-ly=pland]'); console.log('CHECK', n, 'row visible', await lay.isVisible(), 'on', await lay.locator('input').isChecked());
    console.log('CHECK', n, 'ctrl', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.getClientRects().length).map(x => (x.id + '|' + (x.getAttribute('aria-label') || x.title || x.textContent)).trim().slice(0, 40)).slice(0, 70))));
    for (let i = 0; i < 9; i++) await p.evaluate(() => { const z = [...document.querySelectorAll('button')].find(x => /zoom out/i.test((x.getAttribute('aria-label') || '') + x.title) && x.getClientRects().length); z && z.click(); }); await p.waitForTimeout(3500);
    send(n + '-m2.jpg', await p.screenshot({ type: 'jpeg', quality: 78 }));
    console.log('CHECK', n, 'pland labels on screen', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.pw-ly-svg text')].filter(t => /Streambank|Natural Area/.test(t.textContent)).map(t => { const r = t.getBoundingClientRect(); return [t.textContent, Math.round(r.x), Math.round(r.y), Math.round(r.height)]; }))));
    if (await lay.isVisible()) { await lay.scrollIntoViewIfNeeded(); await lay.locator('.lg-i').click(); await p.waitForTimeout(800); send(n + '-m3.jpg', await p.screenshot({ type: 'jpeg', quality: 75 })); }
  }); console.log('CHECK', n, 'over', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'errors', bad.slice(0, 5).join(' ; ') || 'none'); await c.close();
};
await Promise.all([run('d', 1440, 900, false), run('p', 390, 844, true)]); await b.close();
