import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
export const open = (o = {}) => chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...o });
export const send = (name, buf) => { const b = buf.toString('base64'); for (let i = 0; i < b.length; i += 6000) console.log(`@@${name}@@${b.slice(i, i + 6000)}`); };
export const quiet = async (p) => { await p.waitForTimeout(1800); for (const b of await p.locator('button:visible, a:visible').filter({ hasText: /^\s*(Skip|Skip Tour|Got it|End Tour)\s*$/i }).all()) await b.click({ timeout: 1500 }).catch(() => {}); };
