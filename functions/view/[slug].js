// /view/<slug>: serve the shared 3D viewer page; the page reads <slug> from the URL
// and loads its data from https://maps.novakgs.com/<slug>/ (client data never lives in this repo).
// Static files under /view/ (viewer.js, viewer.css) pass straight through.
export async function onRequest({ request, env, params }) {
  if (String(params.slug).includes('.')) return env.ASSETS.fetch(request);
  const page = await env.ASSETS.fetch(new URL('/view/', request.url));
  const res = new Response(page.body, page);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('Cache-Control', 'no-cache');
  return res;
}
