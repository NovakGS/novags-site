import { open, send } from './lib.mjs';
const S = 'https://novakgs.com/samples/land-intel-listing/';
const b = await open();
const run = async (n, w, h, mob) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }); const bad = [];
  const page = async (u) => { const p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => bad.push('E ' + e.message.slice(0, 120))); p.on('response', r => r.status() >= 400 && bad.push(r.status() + ' ' + r.url().slice(0, 120))); await p.goto(u, { waitUntil: 'load' }); await p.waitForTimeout(3500); await p.addStyleTag({ content: '#tour,#ptour{display:none!important}' }); return p; };
  const step = async (k, f) => { try { await f(); } catch (e) { console.log('CHECK', n, k, 'FAILED', e.message.slice(0, 200).replace(/\n/g, ' ')); } };
  let p = await page(S);
  await step('layer', async () => {
    const reqs = []; p.on('request', r => reqs.push(r.url()));
    const info = await p.evaluate(() => { const t = [...document.querySelectorAll('button,[role=tab],a')].filter(x => /pane-layers/.test((x.getAttribute('aria-controls') || '') + x.outerHTML.slice(0, 300)) || /^\s*Layers\s*$/i.test(x.textContent)); const r = t.map(x => x.outerHTML.slice(0, 150)); t[0]?.click(); return r; }); console.log('CHECK', n, 'tabs', JSON.stringify(info)); await p.waitForTimeout(1000);
    const lay = p.locator('label.pw-ly[data-ly=pland]'); console.log('CHECK', n, 'row visible', await lay.isVisible(), 'on', await lay.locator('input').isChecked());
    if (!await lay.locator('input').isChecked()) await lay.locator('input').evaluate(x => x.click()); await p.waitForTimeout(3500);
    console.log('CHECK', n, 'svgs', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.pw-ly-svg')].map(s => [s.id, s.className.baseVal, s.dataset.ly, s.childElementCount, [...s.querySelectorAll('text')].map(t => t.textContent).slice(0, 25).join(',')]))), 'on', await lay.locator('input').isChecked(), 'reqs', reqs.filter(u => !/tile/.test(u)).slice(0, 8).join(' '));
    send(n + '-layer.jpg', await p.screenshot({ type: 'jpeg', quality: 78 }));
    await lay.locator('.lg-i').click(); await p.waitForTimeout(700); send(n + '-layerinfo.jpg', await p.screenshot({ type: 'jpeg', quality: 70 }));
  }); console.log('CHECK', n, 'over', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); await p.close();
  p = await page(S + 'mls-media/');
  await step('mls', async () => {
    console.log('CHECK', n, 'mls', JSON.stringify(await p.evaluate(() => ({ h: [...document.querySelectorAll('h1,h2,h3')].map(x => x.textContent.trim().slice(0, 60)), v: [...document.querySelectorAll('video')].map(v => [v.currentSrc || v.src || v.querySelector('source')?.src, v.poster, v.preload]), dl: [...document.querySelectorAll('a[href]')].filter(a => /video|mp4/i.test(a.href + a.textContent)).map(a => a.textContent.trim().slice(0, 50) + ' ' + a.href), over: document.documentElement.scrollWidth - innerWidth }))));
    const v = p.locator('video').first(); await v.scrollIntoViewIfNeeded(); console.log('CHECK', n, 'play', await v.evaluate(async x => { x.muted = true; try { await Promise.race([x.play(), new Promise((_, j) => setTimeout(() => j(new Error('slow')), 8000))]); } catch (e) { return 'play ' + e.message; } await new Promise(r => setTimeout(r, 4000)); return [x.currentTime, x.duration, x.videoWidth, x.videoHeight].join(' '); })); send(n + '-mls.jpg', await p.screenshot({ type: 'jpeg', quality: 75 }));
  }); await p.close();
  p = await page('https://novakgs.com/samples/company-portal/');
  await step('portal', async () => {
    console.log('CHECK', n, 'tab', await p.evaluate(() => { const t = [...document.querySelectorAll('button,a,[role=tab]')].filter(x => /What You Get/i.test(x.textContent)); t[0]?.click(); return t.map(x => x.outerHTML.slice(0, 120)).join(' ; '); })); await p.waitForTimeout(2000);
    const im = p.locator('img[src*="google-earth-sample"]').first(); console.log('CHECK', n, 'imgs', await im.count()); await im.scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
    console.log('CHECK', n, 'portal', await im.isVisible(), await im.evaluate(x => [x.naturalWidth, x.naturalHeight, x.clientWidth, x.clientHeight, x.parentElement.parentElement.innerText.slice(0, 250)].join('|')), 'over', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); send(n + '-portal.jpg', await p.screenshot({ type: 'jpeg', quality: 75 }));
  }); console.log('CHECK', n, 'errors', bad.slice(0, 8).join(' ; ') || 'none'); await c.close();
};
await Promise.all([run('d', 1440, 900, false), run('p', 390, 844, true)]); await b.close();
