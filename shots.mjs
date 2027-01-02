import { open, send } from './lib.mjs'; import { go } from './run.mjs'; import { measure } from './measure.mjs';
const b = await open(); const left = async (p) => (await p.evaluate(measure)).out.filter(t => !/; 0% ;|; 0%|County Highway|OFF/.test(t)).join(' || ') || 'clear';
for (const k of ['s', 'y']) await Promise.all([[390, 844], [375, 667], [393, 852]].map(async ([w, h]) => { try { const { p, c } = await go(b, k, w, h); const r = [];
  for (let i = 0; i < 4; i++) { await p.tap('#zin'); await p.tap('#zin'); await p.waitForTimeout(500); await p.tap('#zreset'); await p.waitForTimeout(2300); const l = await left(p); r.push(l); if (l !== 'clear') r.push(JSON.stringify(await p.evaluate(() => ({ tr: document.getElementById('stack').style.transform, n: document.querySelectorAll('[data-nvx]').length })))); }
  console.log('CHECK ALL', k, w, r.join(' / ')); await c.close(); } catch (e) { console.log('CHECK fail', k, w, e.message.slice(0, 200)); } })); await b.close();
