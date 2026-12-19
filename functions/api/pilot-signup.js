// Cloudflare Pages Function: /api/pilot-signup
// POST          -> saves an Independent Pilot Network sign-up (functions/_lib/pilots.js has the details).
// GET ?check=1  -> reports whether the database and file storage are connected (true/false only).
import { handleSignup, checkStatus } from '../_lib/pilots.js';

export const onRequestPost = ({ request, env }) => handleSignup(request, env);
export function onRequestGet({ request, env }) {
  if (new URL(request.url).searchParams.get('check') === '1') return checkStatus(env, request);
  return new Response('Use POST.', { status: 405, headers: { 'Cache-Control': 'no-store' } });
}
