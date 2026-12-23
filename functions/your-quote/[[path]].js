// /your-quote/<link>/...: the requester's own quote page for a request from the public Land Intelligence quote page
// (functions/_lib/quote-page.js).
import { quotePageRoute } from '../_lib/quote-page.js';

export async function onRequest({ request, env, params }) {
  const rest = [].concat(params.path || []).filter(Boolean);
  return quotePageRoute({ request, env, rest });
}
