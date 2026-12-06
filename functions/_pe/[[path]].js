// PREVIEW_ONLY: lets the pile-elevation-shading branch preview read the public sample files. Remove before merge.
// Read-only GET/HEAD of the public sample files under maps.novakgs.com/samples/volumetrics/.
export async function onRequest({ request }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
  const url = new URL(request.url);
  if (!url.hostname.endsWith('.pages.dev')) return new Response(null, { status: 404 });
  const path = url.pathname.slice('/_pe/'.length);
  if (!/^(downloads\/)?[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(path)) return new Response(null, { status: 404 });
  const h = new Headers();
  const range = request.headers.get('Range');
  if (range) h.set('Range', range);
  const r = await fetch('https://maps.novakgs.com/samples/volumetrics/' + path, { method: request.method, headers: h });
  const out = new Headers(r.headers);
  out.set('Cache-Control', 'no-store');
  return new Response(r.body, { status: r.status, headers: out });
}
