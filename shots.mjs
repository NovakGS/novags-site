import { open, send } from './lib.mjs';
const b = await open(); const P = 'https://samples-check.novags-site.pages.dev', L = 'https://novakgs.com';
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
const pg = [['portal', '/samples/company-portal/'], ['samples', '/samples/'], ['vol', '/samples/volumetrics/'], ['li', '/land-intelligence/']];
await Promise.all(pg.map(async ([n, u]) => { await go(n + '-d', P + u, 1440, 900, false); await go(n + '-p', P + u, 390, 844, true); }));
await go('portal-old-d', L + '/samples/company-portal/', 1440, 900, false);
await b.close();
