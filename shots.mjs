import { send } from './lib.mjs'; import { execSync } from 'node:child_process';
for (const [n, u] of [['york.html', '/listings/EXIT/town-of-york-23ac/'], ['samp.html', '/samples/land-intel-listing/']]) send(n, Buffer.from(await (await fetch('https://novakgs.com' + u)).text()));
try { console.log(execSync('node tools/samples/live.mjs', { encoding: 'utf8' }), 'LIVE CODE 0'); } catch (e) { console.log(e.stdout, e.stderr, 'LIVE CODE', e.status); }
