// Land Intelligence asks this before it puts a listing's card in a company portal (li_portal.py, READY): can the website
// draw the cards from <folder>/_portal_listings.json for this portal? Yes for every portal made with the New Company Portal
// button. ?folder= names the portal asked about, so this never lists the companies.
import { loadPortals, portalMade } from '../_lib/site-portals.js';

export async function onRequestGet({ request, env }) {
  await loadPortals(env);
  const folder = new URL(request.url).searchParams.get('folder') || '';
  return new Response(JSON.stringify({ portals: portalMade(folder) ? [folder] : [] }),
    { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}
