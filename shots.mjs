import { send } from './lib.mjs'; import { createHash } from 'node:crypto';
const get = async (u) => { const r = await fetch(u); return [r.status, await r.text()]; };
for (const [n, u] of [['s', 'https://novakgs.com/samples/land-intel-listing/'], ['y', 'https://novakgs.com/listings/EXIT/town-of-york-23ac/'], ['w', 'https://novakgs.com/listings/UCHP/peaceful-waters/']]) {
  const [c, h] = await get(u); const sc = [...h.matchAll(/<(?:script[^>]*src|link[^>]*href)="([^"]+)"/g)].map(m => m[1]); console.log('CHECK', n, c, h.length, sc.join(' '));
  for (const s of sc.filter(x => /layers\.js|map-tools|phone/.test(x))) { const [d, t] = await get(new URL(s, u)); console.log('CHECK', n, s, d, t.length, createHash('md5').update(t).digest('hex')); }
}
const t = (await get('https://novakgs.com/samples/land-intel-listing/js/layers.js'))[1]; send('layers.js.txt', Buffer.from(t));
