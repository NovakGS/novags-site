import { open } from './lib.mjs'; import { go } from './run.mjs';
const b = await open(); for (const k of ['s', 'y']) await Promise.all([[360, 640], [390, 844], [430, 932], [844, 390]].map(async a => { try { const r = await go(b, k, ...a); await r.c.close(); } catch (e) { console.log('CHECK fail', k, a, e.message.slice(0, 200)); } })); await b.close();
