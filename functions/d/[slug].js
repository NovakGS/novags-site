// /d/<slug>: serve the shared volumetrics deliverables page.
// The page reads <slug> from the URL and loads https://maps.novakgs.com/<slug>/config.json.
// Client data never lives in this repo. Template files live under /deliverables/,
// not under /d/, so this route does not swallow scripts or the example config.
// Slugs are lowercase [a-z0-9-]{6,80}. _redirects is not used: the site root
// middleware means Pages ignores _redirects.

const SLUG = /^[a-z0-9-]{6,80}$/;

function denied(status, message) {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequest({ request, env, params }) {
  const slug = String(params.slug || '');
  if (!SLUG.test(slug)) return denied(404, 'Not found.');

  const page = await env.ASSETS.fetch(new URL('/deliverables/index.html', request.url));
  if (!page.ok) return denied(502, 'Deliverables page is unavailable.');

  const headers = new Headers(page.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Cache-Control', 'no-cache');
  return new Response(page.body, { status: page.status, headers });
}
