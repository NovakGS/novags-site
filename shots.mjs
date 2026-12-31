import { open, send } from './lib.mjs';
const b = await open(); const P = 'https://novakgs.com', L = 'https://novakgs.com';
const jpg = { type: 'jpeg', quality: 72 };
const go = async (name, url, w, h, mobile, act) => { try {
  
const t = async (nm, url, wait) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); p.on('console', m => m.type() === 'error' && console.log(nm, 'console', m.text().slice(0, 160))); await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(wait);
  const st = () => p.evaluate(() => ({ n: document.querySelectorAll('#ptour').length, on: document.querySelectorAll('#ptour.on').length, vis: [...document.querySelectorAll('#ptour .card')].map(c => c.style.visibility || 'shown'), tn: [...document.querySelectorAll('#ptour .tn')].map(c => c.textContent), seen: localStorage.getItem('novakgs-portal-tour-v1') }));
  console.log(nm, 'before', JSON.stringify(await st())); await p.locator('#ptour .skip').first().click({ timeout: 8000 }).catch(e => console.log(nm, 'click failed')); for (const w of [100, 1000, 3000]) { await p.waitForTimeout(w); console.log(nm, 'after', w, JSON.stringify(await st())); } await c.close(); };
await t('new', P + '/samples/company-portal/', 6000);
await t('new12', P + '/samples/company-portal/', 12000);
await b.close();
