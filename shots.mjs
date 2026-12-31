import { open, send } from './lib.mjs';
const b = await open(); const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const bad = []; p.on('response', r => r.status() >= 400 && bad.push(r.status() + ' ' + r.url()));
await p.goto('https://novakgs.com/samples/company-portal/', { waitUntil: 'load' }); await p.locator('#ptour .skip').click({ timeout: 15000 }); await p.locator('.ptab', { hasText: 'What You Get' }).first().click({ timeout: 8000 }); await p.waitForTimeout(2000);
await p.setViewportSize({ width: 1440, height: 2800 }); await p.waitForTimeout(3000);
console.log('CHECK', JSON.stringify(await p.evaluate(() => ({ broken: [...document.images].filter(i => i.offsetParent && !i.naturalWidth).map(i => i.src), names: document.documentElement.outerHTML.match(/Peaceful Waters|Caledonia|Columbia County|26-24\d|22582\d\d|Dropbox/gi), pics: [...document.images].filter(i => /client-order/.test(i.src)).map(i => new URL(i.src).pathname) }))), bad.join(' '));
send('L-get-d.jpg', await p.screenshot({ type: 'jpeg', quality: 75 })); await b.close();
