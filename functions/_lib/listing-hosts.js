// Listings on a client's own web address (Gregg, Dec 30 2026): listings.theirsite.com/town-of-york-23ac/ in place of
// novakgs.com/listings/EXIT/town-of-york-23ac/. One entry per company, keyed by the company's listing folder (the part
// after /listings/). Every listing in that folder uses it, new ones included, so a new listing needs no change here.
//
//   company   the name shown on the address's own small pages (its front page, "not found", the password page)
//   address   the client's listing address, such as 'listings.theirsite.com'. '' = none: everything stays on novakgs.com
//   live      false: the address opens the listings, but links still go to novakgs.com, so it can be checked first.
//             true: portal links, the app's Share and the admin page use the address, and the old novakgs.com
//             listing pages forward to it (QR codes and shared links keep working)
//   website   the client's own website. The address's front page forwards there. '' = a short "open your link" page
//   search    true lets Google and other search engines list this company's open listings at the address. Off for now
//   test      a pages.dev address that stands in for the client's on preview copies only, never on novakgs.com
//
// Adding a client needs no change here (Gregg, Dec 30 2026: "I just input the details and the background work is all done
// for me"). The Listing Addresses program on his PC keeps each company's address, live, and website in one private file in
// the CLIENT_DATA bucket (STORE below), laid over the entries here by loadHosts(). The program puts the address on file,
// adds it to this Pages project, watches the client's DNS record, checks a listing, and turns `live` on and off.
//   - only something that can write to the private bucket can change it (the same key his other programs publish with)
//   - a bad entry is left out, never half used: see clean()
//   - the file is read again after a minute, so a change shows within a minute or two
// Printed links and QR codes carry the address from then on, so it shouldn't change later.
export const LISTING_HOSTS = {
  UCHP: { company: 'UC Hunting Properties', address: '', live: false, website: '', search: false },
  EXIT: { company: 'EXIT Professional Real Estate', address: '', live: false, website: '', search: false },
  // the made-up sample listing. It has no client address; its test address shows how one works
  SAMPLE: { company: 'Sample Brokerage', address: '', live: false, website: '', search: false, test: 'sample-listings.novags-site.pages.dev' },
};

export const STORE = '_listings/_addresses.json';
const NOVAK = /^(www\.)?novakgs\.com$/i;
const PREVIEW = /\.pages\.dev$/i;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/i;
const same = (a, b) => !!a && String(a).toLowerCase() === String(b).toLowerCase();

const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z]([a-z0-9-]{0,61}[a-z0-9])$/;
const OURS = /^((www|maps)\.)?novakgs\.com$|\.(pages|workers|r2)\.dev$/;
const BRAND = /^[A-Za-z0-9][\w-]{0,59}$/;

/** The stored file's companies that can be used: { EXIT: { company, address, live, website, search } }. An address must be a
 *  whole web address of its own (a first word in front of a domain), not one of Novak's, and used by one company only. */
export function clean(data) {
  const out = {}, used = new Set();
  const list = data && typeof data === 'object' && data.companies && typeof data.companies === 'object' ? data.companies : {};
  for (const [brand, e] of Object.entries(list)) {
    if (!BRAND.test(brand) || !e || typeof e !== 'object') continue;
    const address = String(e.address || '').trim().toLowerCase();
    if (!HOST.test(address) || OURS.test(address) || used.has(address)) continue;
    used.add(address);
    let website = '';
    try {
      const u = new URL(String(e.website || ''));
      // the address's front page forwards there, so it can't be the address itself
      if (/^https?:$/.test(u.protocol) && !u.username && u.hostname.toLowerCase() !== address) website = u.href;
    } catch { /* no website: the front page is a short "open your link" page */ }
    out[brand] = { company: String(e.company || '').trim().slice(0, 120) || brand, address, live: e.live === true, website, search: e.search === true };
  }
  return out;
}

let HOSTS = LISTING_HOSTS, readAt = 0, failedAt = 0, reading = null;
const FRESH = 60000, RETRY = 5000;
/** Reads the stored addresses, at most once a minute. Until it has worked once it answers false, and every company is as
 *  written in LISTING_HOSTS; if a later read fails, the last good copy stays in use. */
export async function loadHosts(env) {
  const now = Date.now();
  if (now - readAt < FRESH) return true;
  if (now - failedAt < RETRY) return readAt > 0;
  reading = reading || (async () => {
    try {
      const o = env.CLIENT_DATA && await env.CLIENT_DATA.get(STORE);
      const stored = o ? clean(JSON.parse(await o.text())) : {};
      HOSTS = Object.fromEntries([...new Set([...Object.keys(LISTING_HOSTS), ...Object.keys(stored)])]
        .map((b) => [b, { ...(Object.hasOwn(LISTING_HOSTS, b) ? LISTING_HOSTS[b] : {}), ...(stored[b] || {}) }]));
      readAt = Date.now();
      return true;
    } catch (e) {
      console.error('listing addresses not read', e && e.message);
      failedAt = Date.now();
      return readAt > 0;
    } finally { reading = null; }
  })();
  return reading;
}

/** novakgs.com, a preview copy, or a test on this computer: anywhere the whole site is meant to open. */
export const novakHost = (hostname) => NOVAK.test(hostname) || PREVIEW.test(hostname) || LOCAL.test(hostname);

/** The company whose listing address this is, or null (novakgs.com, previews and anything else). */
export function siteOn(hostname) {
  for (const [brand, e] of Object.entries(HOSTS)) {
    const test = PREVIEW.test(hostname) && same(e.test, hostname);
    if (test || (!NOVAK.test(hostname) && same(e.address, hostname))) return { brand, ...e, host: hostname, test, search: !!e.search && !test };
  }
  return null;
}

/** The address a company's links go to when seen from `hostname`, or '' while they stay on novakgs.com. */
function linkHost(brand, hostname) {
  const e = Object.hasOwn(HOSTS, brand) ? HOSTS[brand] : null;
  if (!e) return '';
  return PREVIEW.test(hostname) ? e.test || '' : e.live ? e.address : '';
}

/** A listing's link as people should see it: /listings/EXIT/town-of-york-23ac/ becomes the client's address once it is
 *  live. Anything else comes back unchanged. */
export function listingUrl(link, hostname) {
  const m = /^(?:https:\/\/(?:www\.)?novakgs\.com)?\/listings\/([^/?#]+)\/(.*)$/i.exec(String(link || ''));
  const host = m && linkHost(m[1], hostname);
  return host ? `https://${host}/${m[2]}` : link;
}

/** Where an old novakgs.com listing page forwards to, or ''. Pages only: a page left open from before keeps its photos,
 *  maps and downloads. A page shown inside another one (the Novak app) stays too, so the app's tabs keep working. */
export function forwardTo(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return '';
  if (request.headers.get('Sec-Fetch-Dest') === 'iframe') return '';
  const url = new URL(request.url);
  const page = url.pathname.endsWith('/') || /\.html$/i.test(url.pathname) || /^\/listings\/[^/]+\/[^/]+$/.test(url.pathname);
  if (!page) return '';
  const to = listingUrl(url.pathname, url.hostname);
  return to === url.pathname ? '' : to + url.search;
}

/** For company portal pages: links to a company's listings change to its address as someone reaches for them, wherever
 *  the page or its scripts put them. '' while no company has a live address. */
export function portalLinks(hostname) {
  const map = Object.fromEntries(Object.keys(HOSTS).map((b) => [b, linkHost(b, hostname)]).filter(([, h]) => h));
  if (!Object.keys(map).length) return '';
  return `<script>(()=>{const M=${JSON.stringify(map).replace(/</g, '\\u003c')};const f=(e)=>{const a=e.target&&e.target.closest&&e.target.closest('a[href*="/listings/"]');if(!a)return;
let u;try{u=new URL(a.href)}catch(x){return}const m=/^\\/listings\\/([^/]+)\\/(.*)$/.exec(u.pathname);
if(m&&Object.hasOwn(M,m[1])&&(u.origin===location.origin||/^(www\\.)?novakgs\\.com$/.test(u.hostname)))a.href='https://'+M[m[1]]+'/'+m[2]+u.search+u.hash};
['pointerover','touchstart','focusin','click'].forEach((t)=>document.addEventListener(t,f,{capture:true,passive:true}))})();</script>`;
}
