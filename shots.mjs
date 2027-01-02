import { open, send } from './lib.mjs'; import { measure } from './measure.mjs';
const P = { s: 'https://novakgs.com/samples/land-intel-listing/', y: 'https://novakgs.com/listings/EXIT/town-of-york-23ac/' };
const b = await open();
const one = async (k, w, h) => { const mob = w < 800 || h < 500; const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }); const p = await c.newPage(); await p.goto(P[k], { waitUntil: 'load' }); await p.waitForTimeout(3000); await p.addStyleTag({ content: '#tour{display:none!important}' });
  await p.evaluate(() => [...document.querySelectorAll('button,a,[role=tab]')].filter(x => /^\s*Maps\s*$/i.test(x.textContent) && x.getClientRects().length)[0].click()); await p.waitForTimeout(3500);
  const m = await p.evaluate(measure); console.log('CHECK', k, w + 'x' + h, JSON.stringify(m.sr)); for (const o of m.out) if (!/ 0% ;|; 0%/.test(o)) console.log('CHECK   ', o); console.log('CHECK    labels', m.out.length); send(`${k}-${w}.jpg`, await p.screenshot({ type: 'jpeg', quality: 70 })); await c.close(); };
for (const k of ['s', 'y']) await Promise.all([[360, 640], [390, 844], [430, 932], [844, 390]].map(a => one(k, ...a).catch(e => console.log('CHECK fail', k, a, e.message.slice(0, 150)))));
await b.close();
