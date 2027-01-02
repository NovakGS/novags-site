import { siteOn, loadHosts, novakHost } from './_lib/listing-hosts.js';
import { clientSite, checkFile, notReady } from './_lib/listing-site.js';
import { loadPortals } from './_lib/site-portals.js';
// Site-wide middleware.
// 1. Send www.novakgs.com to novakgs.com with a permanent redirect,
//    keeping the path and query string.
// 2. ?internal=1 marks this browser as internal (yours) with a 1-year cookie;
//    ?internal=0 clears it. Zaraz blocks GA4 for browsers with that cookie.
//    Either way, redirect to the same URL without the parameter.
// 0. A client's own listing address (functions/_lib/listing-hosts.js) shows that company's listings and nothing else.
// Pages that show or forward to a company's listings, and what the Listing Addresses program on Gregg's PC reads to see
// that an address reaches this site (no private details in it)
const LINKS = /^\/(listings|clients|client|client-portals|clientportals?|portal|app|samples)(\/|$)/i;
// Pages that know the company portals, the ones made with the New Company Portal button included (_lib/site-portals.js)
const PORTAL_PAGES = /^\/(clients|client|client-portals|clientportals?|app)(\/|$)/i;
const PREVIEW_HOST = /\.pages\.dev$/i;
const CHECK = '/.well-known/novak-listings.json';
export async function onRequest(ctx) {
  const { request, next } = ctx;
  const url = new URL(request.url);
  if (url.hostname === 'www.novakgs.com') {
    url.hostname = 'novakgs.com';
    url.protocol = 'https:';
    return Response.redirect(url.toString(), 301);
  }
  // 3. Fix mistyped links that end in stray punctuation, e.g.
  //    /thermal/deer-recovery. -> /thermal/deer-recovery/
  const trimmed = url.pathname.replace(/[.,;:!)]+$/, '');
  if (trimmed !== url.pathname && trimmed.length > 0) {
    url.pathname = trimmed.endsWith('/') ? trimmed : trimmed + '/';
    return Response.redirect(url.toString(), 301);
  }
  // The stored addresses matter on any other web address, and on the Novak pages that link to listings.
  const ours = novakHost(url.hostname);
  if (!ours || LINKS.test(url.pathname) || PREVIEW_HOST.test(url.hostname)) {
    const known = await loadHosts(ctx.env);
    const site = siteOn(url.hostname);
    if (url.pathname === CHECK) return checkFile(site);
    if (site) return clientSite(ctx, site);
    // An address on this project that no company has on file: never Novak's own pages, sign-ins, or admin page
    if (!ours) return known ? Response.redirect(`https://novakgs.com${url.pathname}${url.search}`, 302) : notReady();
  } else if (url.pathname === CHECK) return checkFile(null);
  if (PORTAL_PAGES.test(url.pathname)) await loadPortals(ctx.env);
  const flag = url.searchParams.get('internal');
  if (flag === '1' || flag === '0') {
    url.searchParams.delete('internal');
    const cookie = flag === '1'
      ? 'novak_internal=1; Path=/; Max-Age=31536000; Secure; SameSite=Lax'
      : 'novak_internal=; Path=/; Max-Age=0; Secure; SameSite=Lax';
    return new Response(null, {
      status: 302,
      headers: { Location: url.toString(), 'Set-Cookie': cookie, 'Cache-Control': 'no-store' },
    });
  }
  const response = await next();
  return injectStickyBar(url.pathname, response);
}

// Pages that load theme.js get the bar from there. This covers the rest
// (sample reports, proposals) and skips client portals and full-screen tools,
// where a bottom bar would cover the viewer controls.
const STICKY_CSS = '.sticky-cta{position:fixed;left:0;right:0;bottom:0;z-index:35;display:flex;align-items:stretch;gap:8px;box-sizing:border-box;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));padding-left:calc(10px + env(safe-area-inset-left,0px));padding-right:calc(10px + env(safe-area-inset-right,0px));background:rgba(10,13,18,.96);border-top:3px solid #e8711a;box-shadow:0 -8px 24px rgba(0,0,0,.28);font-family:Roboto,"Segoe UI",system-ui,-apple-system,Arial,sans-serif}'
  + '.sticky-cta a{flex:1 1 0;display:flex;align-items:center;justify-content:center;text-align:center;min-height:44px;min-width:0;padding:8px 8px;border-radius:999px;font-size:14px;font-weight:600;line-height:1.15;text-decoration:none;white-space:nowrap;color:#eef1f3;border:1px solid rgba(255,255,255,.28);background:transparent}'
  + '.sticky-cta a.sticky-quote{flex:1.35 1 0;background:#e8711a;border-color:#e8711a;color:#12161c}'
  + '.sticky-cta a:focus-visible{outline:2px solid #e8711a;outline-offset:2px}'
  + 'body:has(.sticky-cta){padding-bottom:calc(68px + env(safe-area-inset-bottom,0px))!important}';

const STICKY_HTML = '<nav class="sticky-cta" aria-label="Contact">'
  + '<a data-cta="sticky" href="sms:+16088200224">Text us</a>'
  + '<a class="sticky-quote" data-cta="sticky" href="/quote/">Request a Quote</a>'
  + '<a data-cta="sticky" href="tel:+16088200224">Call</a>'
  + '</nav>';

export function skipStickyBar(pathname) {
  return pathname === '/clients' || pathname.startsWith('/clients/')
    || pathname === '/portal' || pathname.startsWith('/portal/') || pathname === '/app' || pathname.startsWith('/app/')
    || pathname.startsWith('/clientportal/') || pathname.startsWith('/clientportals/') || pathname.startsWith('/client-portals/')
    || pathname.startsWith('/client/') || pathname.startsWith('/listings/') || pathname.startsWith('/samples/land-intel-listing')
    || pathname.startsWith('/portal-preview/')
    || pathname === '/ops' || pathname.startsWith('/ops/')
    || pathname === '/view' || pathname.startsWith('/view/')
    || pathname.startsWith('/your-quote/')
    || pathname.startsWith('/viewer3d')
    || pathname.startsWith('/samples/volumetrics')
    || pathname.startsWith('/samples/inspections')
    || pathname.startsWith('/samples/novak360');
}

function injectStickyBar(pathname, response) {
  if (skipStickyBar(pathname)) return response;
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html') || !response.body) return response;
  let hasTheme = false;
  let hasHeaderQuote = false;
  return new HTMLRewriter()
    .on('script', {
      element(el) {
        const src = el.getAttribute('src') || '';
        if (src.includes('/theme.js')) hasTheme = true;
      },
    })
    .on('a.nav-quote', {
      element() { hasHeaderQuote = true; },
    })
    .on('body', {
      end(el) {
        if (hasTheme || hasHeaderQuote) return;
        el.append(`<style>${STICKY_CSS}</style>${STICKY_HTML}`, { html: true });
      },
    })
    .transform(response);
}
