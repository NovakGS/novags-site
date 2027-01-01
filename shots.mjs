import { open, send } from './lib.mjs';
const S = 'https://novakgs.com/samples/land-intel-listing/';
const b = await open();
const run = async (n, w, h, mob) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }); const bad = [];
  const page = async (u) => { const p = await c.newPage(); p.on('pageerror', e => bad.push('E ' + e.message.slice(0, 120))); p.on('response', r => r.status() >= 400 && bad.push(r.status() + ' ' + r.url().slice(0, 120))); await p.goto(u, { waitUntil: 'load' }); await p.waitForTimeout(4000); await p.addStyleTag({ content: '#tour,#ptour{display:none!important}' }); return p; };
  // listing
  let p = await page(S); const reqs = []; p.on('request', r => reqs.push(r.url()));
  const lay = p.locator('label.pw-ly', { hasText: 'Public Land and DNR Records Nearby' }).first();
  const box = lay.locator('input'); const was = await box.isChecked().catch(() => 'none');
  await box.evaluate(x => { if (!x.checked) x.click(); }).catch(e => console.log('CHECK box', e.message.slice(0, 100))); await p.waitForTimeout(4000);
  console.log('CHECK', n, 'layer before', was, 'after', await box.isChecked().catch(() => 'none'), 'visible', await lay.isVisible(), 'over', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'loaded', JSON.stringify([...new Set(reqs)].filter(u => /novakgs/.test(u) && !/tile|\.(png|webp|jpg)/.test(u)).slice(0, 10)));
  console.log('CHECK', n, 'map text', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.leaflet-container')].map(m => ({ id: m.id, h: m.offsetHeight, paths: m.querySelectorAll('path').length, t: m.innerText.slice(0, 500) })))));
  await p.locator('.leaflet-container').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); send(n + '-layer.jpg', await p.screenshot({ type: 'jpeg', quality: 75 })); await p.close();
  // mls
  p = await page(S + 'mls-media/');
  console.log('CHECK', n, 'mls', JSON.stringify(await p.evaluate(() => ({ h: [...document.querySelectorAll('h1,h2,h3')].map(x => x.textContent.trim().slice(0, 60)), v: [...document.querySelectorAll('video')].map(v => [v.currentSrc || v.src || v.querySelector('source')?.src, v.poster, v.preload]), dl: [...document.querySelectorAll('a[href]')].filter(a => /video|mp4/i.test(a.href + a.textContent)).map(a => a.textContent.trim().slice(0, 50) + ' ' + a.href), over: document.documentElement.scrollWidth - innerWidth }))));
  const v = p.locator('video').first(); if (await v.count()) { await v.scrollIntoViewIfNeeded(); const r = await v.evaluate(async x => { x.muted = true; try { await x.play(); } catch (e) { return 'play ' + e.message; } await new Promise(r => setTimeout(r, 5000)); return [x.currentTime, x.duration, x.videoWidth, x.videoHeight, x.error?.message].join(' '); }); console.log('CHECK', n, 'play', r); }
  send(n + '-mls.jpg', await p.screenshot({ type: 'jpeg', quality: 75 })); await p.close();
  // portal
  p = await page('https://novakgs.com/samples/company-portal/'); await p.evaluate(() => { const t = [...document.querySelectorAll('button,a,[role=tab]')].find(x => /^\s*What You Get\s*$/i.test(x.textContent)); t && t.click(); }); await p.waitForTimeout(2500);
  const im = p.locator('img[src*="google-earth-sample"]').first(); await im.scrollIntoViewIfNeeded().catch(() => { }); await p.waitForTimeout(2500);
  console.log('CHECK', n, 'portal', await im.count(), await im.isVisible().catch(() => false), await im.evaluate(x => [x.naturalWidth, x.naturalHeight, x.clientWidth, x.clientHeight, x.closest('article,li,figure,.card,div')?.innerText.slice(0, 200)].join('|')).catch(() => ''), 'over', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  send(n + '-portal.jpg', await p.screenshot({ type: 'jpeg', quality: 75 }));
  console.log('CHECK', n, 'errors', bad.slice(0, 8).join(' ; ') || 'none'); await c.close();
};
for (const a of [['d', 1440, 900, false], ['p', 390, 844, true]]) await run(...a).catch(e => console.log('CHECK fail', a[0], e.message.slice(0, 300)));
await b.close();
