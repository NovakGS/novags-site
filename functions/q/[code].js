// Cloudflare Pages Function: tracked QR codes at /q/<code>.
//
// A printed QR code points here instead of straight at its page. Each scan is logged in the D1 database
// bound as NOVAK_DB (table qr_scans), then the visitor is sent on to the page with a 302, so the redirect
// is never cached and every scan counts. The admin page (/clients/admin/) lists every code below with
// its scans, when, the device, and an approximate location.
//
// To add a QR code: add an entry to QR_CODES, deploy, then make the QR code for https://novakgs.com/q/<code>.
// The same links work as tracked links to share online: give the entry a source and medium (for example
// facebook and social) so Analytics files those visits correctly; printed codes default to qr and print.
// Never remove or repoint an entry that is already printed or shared.
// Links shared online use https://novakgs.com/go/<code> (functions/go/[[path]].js calls this handler), so give
// those entries link: 'go' and the admin page shows that address.
//
// Not logged: your own phone or computer (browsers marked with ?internal=1), link-preview bots and crawlers.
// Scans are kept 180 days, like client page activity. The IP address is stored only as a scrambled hash.

export const QR_CODES = {
  'agg-cover': {
    name: 'Aggregate Rate Sheet Cover',
    where: 'Printed cover page, Dec 2026',
    to: '/samples/volumetrics/',
  },
  'pets-fb': {
    name: 'Pet Recovery Link on Facebook',
    where: 'Facebook posts, Dec 2026',
    to: '/thermal/pet-recovery/',
    source: 'facebook',
    medium: 'social',
    link: 'go',
  },
  // Drop-off sheets, Dec 7 2026: one code per business, so each scan shows which sheet it came from.
  // Personal links, Dec 2026: one code per person, sent by email.
  '9vzqbf': {
    name: 'Nelson Schrock, R.G. Huston',
    where: 'Personal link, Dec 2026',
    to: '/samples/volumetrics/',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'fkphvz': {
    name: 'Nelson Schrock, R.G. Huston: Stockpile Overflow PDF',
    where: 'Personal link, Dec 2026',
    to: 'https://drive.google.com/file/d/1eyL5kkvAFyDgCqrcpK66OasiRQuPbOsQ/view',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'shcnfr': {
    name: 'Chris Homburg, Homburg Contractors',
    where: 'Personal link, Dec 2026',
    to: '/samples/volumetrics/',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'mbvbgk': {
    name: 'Chris Homburg, Homburg Contractors: Accuracy page',
    where: 'Personal link, Dec 2026',
    to: '/accuracy/',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'nrdqmc': {
    name: 'Chris Homburg, Homburg Contractors: Stockpile Overflow PDF',
    where: 'Personal link, Dec 2026',
    to: 'https://drive.google.com/file/d/1lLWbj2sPygJ_PzBSiccDdSg3JoMFyReK/view',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'fwdwnb': {
    name: 'Jake Taff, Madison Sand & Gravel',
    where: 'Personal link, Dec 2026',
    to: '/samples/volumetrics/',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'shhmzf': {
    name: 'Jake Taff, Madison Sand & Gravel: Accuracy page',
    where: 'Personal link, Dec 2026',
    to: '/accuracy/',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'qsfzsq': {
    name: 'Jake Taff, Madison Sand & Gravel: Overflow PDF',
    where: 'Personal link, Dec 2026',
    to: 'https://drive.google.com/file/d/1ELtZpA3Zo9_Of0Aqr_j-rOmL76MxAFTw/view',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'gfaaua': {
    name: 'Tim Radke: Homepage',
    where: 'Personal link, Dec 2026',
    to: '/',
    source: 'email',
    medium: 'email',
    link: 'go',
  },
  'agg-capitol': { name: 'Capitol Sand & Gravel', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-rg-huston': { name: 'R.G. Huston, Camel Hill Quarry', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-wk': { name: 'W K Construction', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-nw-stone': { name: 'Northwestern Stone', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-madison-sg': { name: 'Madison Sand & Gravel', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-homburg': { name: 'Homburg Contractors', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-buckeye': { name: 'Buckeye Quarry', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-wingra': { name: 'Wingra Stone', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-mandt': { name: 'Mandt Sandfill', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-kelly': { name: 'Kelly Quarry', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-westres': { name: 'Westres Quarry', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'agg-kd-stone': { name: 'K&D Stone', where: 'Aggregate drop-off sheet, Dec 2026', to: '/samples/volumetrics/' },
  'con-vogel': { name: 'Vogel Bros.', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-tri-north': { name: 'Tri-North Builders', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-stevens': { name: 'Stevens Construction', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-daniels': { name: 'Daniels Construction', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-krupp': { name: 'Krupp General Contractors', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-bachmann': { name: 'Bachmann Construction', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-ideal': { name: 'Ideal Builders', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-miron': { name: 'Miron Construction', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-cullen': { name: 'J.P. Cullen', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-parisi': { name: 'Parisi Construction', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-findorff': { name: 'Findorff', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-lennar': { name: 'Lennar Homes of Wisconsin', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  'con-veridian': { name: 'Veridian Homes', where: 'Construction drop-off sheet, Dec 2026', to: '/' },
  // Video, Dec 2026: end-card QR on the Land Intelligence launch reel.
  'li-reel': { name: 'Land Intelligence Reel', where: 'Launch reel end card, Dec 2026', to: '/land-intelligence/', medium: 'video' },
};

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|skype|discord|slack|curl|wget|python|httpclient|headless|monitor|scan(ner)?\//i;

let schemaReady = false;
export async function qrDb(env) {
  const d = env.NOVAK_DB;
  if (!d) return null;
  if (!schemaReady) {
    await d.batch([
      d.prepare(`CREATE TABLE IF NOT EXISTS qr_scans (id INTEGER PRIMARY KEY, ts INTEGER, code TEXT, device TEXT, os TEXT,
        browser TEXT, city TEXT, region TEXT, country TEXT, iph TEXT)`),
      d.prepare('CREATE INDEX IF NOT EXISTS qr_scans_code_ts ON qr_scans (code, ts)'),
    ]);
    schemaReady = true;
  }
  return d;
}
export async function purgeScans(d) {
  await d.prepare('DELETE FROM qr_scans WHERE ts < ?').bind(Date.now() - 180 * 86400e3).run();
}

function who(request) {
  const ua = request.headers.get('User-Agent') || '';
  const device = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'Phone' : 'Computer';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  const cf = request.cf || {};
  return { ua, device, os, browser, city: cf.city || '', region: cf.regionCode || cf.region || '', country: cf.country || '',
    ip: request.headers.get('CF-Connecting-IP') || '' };
}

async function logScan(env, request, code) {
  try {
    const d = await qrDb(env);
    if (!d) return;
    const c = who(request);
    const iph = c.ip ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('novak-ip:' + c.ip)))]
      .map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 10) : '';
    if (Math.random() < 0.05) await purgeScans(d);
    await d.prepare(`INSERT INTO qr_scans (ts, code, device, os, browser, city, region, country, iph) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(Date.now(), code, c.device, c.os, c.browser, c.city, c.region, c.country, iph).run();
  } catch (e) { /* a scan must always reach its page, logged or not */ }
}

export async function onRequest({ request, env, params, waitUntil }) {
  const url = new URL(request.url);
  const code = String(params.code || '').toLowerCase();
  const entry = Object.prototype.hasOwnProperty.call(QR_CODES, code) ? QR_CODES[code] : null;
  const to = new URL(entry ? entry.to : '/', url.origin);
  if (entry) {
    to.searchParams.set('utm_source', entry.source || 'qr');
    to.searchParams.set('utm_medium', entry.medium || 'print');
    to.searchParams.set('utm_campaign', code);
    const internal = /(?:^|;\s*)novak_internal=1(?:;|$)/.test(request.headers.get('Cookie') || '');
    const ua = request.headers.get('User-Agent') || '';
    if (request.method === 'GET' && !internal && ua && !BOTS.test(ua)) {
      const p = logScan(env, request, code);
      if (waitUntil) waitUntil(p); else await p;
    }
  }
  return new Response(null, { status: 302, headers: { Location: to.toString(), 'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' } });
}
