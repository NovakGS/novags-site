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
// Adding a client, in this order:
//   1. fill in `address` here and put it live (live stays false)
//   2. Cloudflare > Workers & Pages > novags-site > Custom domains: add the address (before their DNS record, or it shows a 522 error)
//   3. their web person adds a CNAME record from the address to novags-site.pages.dev
//   4. check a listing on the address, then set live: true
// Printed links and QR codes carry the address from then on, so don't change it later.
export const LISTING_HOSTS = {
  UCHP: { company: 'UC Hunting Properties', address: '', live: false, website: '', search: false },
  EXIT: { company: 'EXIT Professional Real Estate', address: '', live: false, website: '', search: false, test: 'listing-diag.novags-site.pages.dev' },
  // the made-up sample listing. It has no client address; its test address shows how one works
  SAMPLE: { company: 'Sample Brokerage', address: '', live: false, website: '', search: false, test: 'sample-listings.novags-site.pages.dev' },
};

const NOVAK = /^(www\.)?novakgs\.com$/i;
const PREVIEW = /\.pages\.dev$/i;
const same = (a, b) => !!a && String(a).toLowerCase() === String(b).toLowerCase();

/** The company whose listing address this is, or null (novakgs.com, previews and anything else). */
export function siteOn(hostname) {
  for (const [brand, e] of Object.entries(LISTING_HOSTS)) {
    const test = PREVIEW.test(hostname) && same(e.test, hostname);
    if (test || (!NOVAK.test(hostname) && same(e.address, hostname))) return { brand, ...e, host: hostname, test, search: !!e.search && !test };
  }
  return null;
}

/** The address a company's links go to when seen from `hostname`, or '' while they stay on novakgs.com. */
function linkHost(brand, hostname) {
  const e = Object.hasOwn(LISTING_HOSTS, brand) ? LISTING_HOSTS[brand] : null;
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
  const map = Object.fromEntries(Object.keys(LISTING_HOSTS).map((b) => [b, linkHost(b, hostname)]).filter(([, h]) => h));
  if (!Object.keys(map).length) return '';
  return `<script>(()=>{const M=${JSON.stringify(map).replace(/</g, '\\u003c')};const f=(e)=>{const a=e.target&&e.target.closest&&e.target.closest('a[href*="/listings/"]');if(!a)return;
let u;try{u=new URL(a.href)}catch(x){return}const m=/^\\/listings\\/([^/]+)\\/(.*)$/.exec(u.pathname);
if(m&&Object.hasOwn(M,m[1])&&(u.origin===location.origin||/^(www\\.)?novakgs\\.com$/.test(u.hostname)))a.href='https://'+M[m[1]]+'/'+m[2]+u.search+u.hash};
['pointerover','touchstart','focusin','click'].forEach((t)=>document.addEventListener(t,f,{capture:true,passive:true}))})();</script>`;
}
