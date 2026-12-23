// "Your quote is ready" email to the agent who sent a quote request, when Gregg's Make SOW puts the quote under In Progress
// on their company portal (Gregg, Dec 22: "is there a way to then automatically email the requesting listing agent to let
// them know that they can review it and where to find it to review it? To sign it? And then also copy me on it").
//
// Off until Gregg turns it on. One setting, SOW_REVIEW_EMAIL (Pages > Settings > Variables and Secrets):
//   (not set) or off   nothing is sent; the review page says so
//   test               sent to Gregg only (SOW_REVIEW_EMAIL_CC), marked Test, with a line naming who would have got it
//   on                 sent to the agent, with Gregg on Cc
// Optional: SOW_REVIEW_EMAIL_FROM (the mailbox it is sent from, default QUOTE_ALERT_FROM or info@novakgs.com; replies go
// to Gregg either way) and SOW_REVIEW_EMAIL_CC (default gregg@novakgs.com).
//
// Requests from the public quote page (no company portal) get it too, pointing to their own quote page
// (functions/_lib/quote-page.js; Gregg, Dec 22), under the same setting.
//
// It goes once per request, the first Make SOW while the setting is on; making the SOW again doesn't send it again. Test
// sends don't count, so the real one still goes once it's turned on. Sent through Microsoft Graph, the same way as the
// quote alert emails (functions/api/quote.js), and saved to the sending mailbox's Sent Items.
import { getToken, graph } from '../api/quote.js';
import { PORTAL_BY_JOB, PORTAL_ROOT } from './company-portals.js';

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOVAK_TEL = '608-820-0224';

export function reviewEmailMode(env) {
  const m = String(env.SOW_REVIEW_EMAIL || '').trim().toLowerCase();
  return m === 'on' || m === 'test' ? m : 'off';
}
const ccOf = (env) => String(env.SOW_REVIEW_EMAIL_CC || 'gregg@novakgs.com').trim();

// the In Progress card's id on the portal (functions/_lib/agents.js sowCards), for a link that opens that card
export const sowCardId = (ref) => 'sow-' + String(ref).slice(-12).replace(/[^\w-]/g, '');

// who it goes to: the contact email on Gregg's saved review (he can fix it there), else the one on the request
export function reviewRecipient(rec, review) {
  const r = review && review.review ? String(review.review.email || '').trim() : '';
  const o = rec && rec.order ? String(rec.order.email || '').trim() : '';
  return EMAIL_OK.test(r) ? r : EMAIL_OK.test(o) ? o : '';
}
const firstName = (rec, review) => {
  const n = String((review && review.review && review.review.name) || (rec && rec.order && rec.order.name) || '').trim();
  return n.split(/\s+/)[0] || '';
};

// The message itself. signing: true once SignWell signing is in the portal (functions/_lib/signwell.js).
export function reviewEmail({ origin, job, ref, rec, review, signing = false, test = false, to = '', page = '' }) {
  const p = PORTAL_BY_JOB[job];
  const link = page ? `${origin}${page}` : `${origin}${PORTAL_ROOT}${p.slug}/#ip-${sowCardId(ref)}`;
  const prop = (review && review.card && review.card.name) || 'your property';
  const first = firstName(rec, review);
  const subject = `${test ? '[Test] ' : ''}Your quote for ${prop} is ready to review`;
  const where = page ? 'It’s on your own quote page, which also shows where your request stands. Keep the link handy.' : `You’ll find it in your ${p.company} portal. Open the Listings tab, and it’s under Quotes &amp; Projects in Progress on the left. Tap the card to open the quote and its PDF.`;
  const sign = signing
    ? `Once it looks right, you can sign the Land Access Consent and the Scope of Work right there${page ? '' : ' on the card'}.`
    : 'Once it looks right, the request to sign the Land Access Consent and the Scope of Work comes to you in a separate email.';
  const html = `<div style="font:15px/1.5 Arial,Helvetica,sans-serif;color:#1d232a;max-width:560px">`
    + (test ? `<p style="background:#fff6ee;border:1px solid #f6c9a4;border-radius:8px;padding:8px 10px;font-size:13px">Test send: this went to you only. Turned on, it goes to <b>${esc(to || 'no valid address on the request')}</b>, with you on Cc.</p>` : '')
    + `<p>Hi${first ? ' ' + esc(first) : ''},</p>`
    + `<p>The Scope of Work and quote for <b>${esc(prop)}</b> is ready for you to review. ${where}</p>`
    + `<p style="margin:22px 0"><a href="${esc(link)}" style="background:#e8711a;color:#fff;text-decoration:none;font-weight:bold;padding:11px 20px;border-radius:8px;display:inline-block">Review the Quote</a></p>`
    + `<p>${sign}</p>`
    + `<p>If anything needs changing, just reply to this email or call or text me at ${NOVAK_TEL}.</p>`
    + `<p>Gregg</p>`
    + `<p style="font-size:12px;color:#6b6b6b;margin-top:26px">Novak Geospatial Solutions&trade;, a BUCK2NINETY LLC company &middot; <a href="https://novakgs.com" style="color:#6b6b6b">novakgs.com</a></p></div>`;
  return { subject, html, link };
}

// Sends it if the setting allows and it hasn't gone yet. Returns what happened, to keep with the review:
//   { sent: true, mode, to, cc, at } or { sent: false, mode, reason }
export async function sendReviewEmail(env, { origin, job, ref, rec, review, signing = false, page = '' }) {
  const mode = reviewEmailMode(env);
  if (mode === 'off') return { sent: false, mode, reason: 'off' };
  if (!PORTAL_BY_JOB[job] && !page) return { sent: false, mode, reason: 'not a company portal' };
  if (!(review && review.card && review.card.name)) return { sent: false, mode, reason: 'no In Progress card' };
  if (mode === 'on' && review.emailed && review.emailed.sent && review.emailed.mode === 'on') return { ...review.emailed, again: true };
  if (!env.MS_TENANT_ID || !env.MS_CLIENT_ID || !env.GRAPH_CLIENT_SECRET) return { sent: false, mode, reason: 'email not set up' };
  const agent = reviewRecipient(rec, review), cc = ccOf(env);
  if (mode === 'on' && !agent) return { sent: false, mode, reason: 'no valid email on the request' };
  if (!EMAIL_OK.test(cc)) return { sent: false, mode, reason: 'SOW_REVIEW_EMAIL_CC is not a valid email' };
  const test = mode === 'test';
  const { subject, html } = reviewEmail({ origin, job, ref, rec, review, signing, test, to: agent, page });
  const from = String(env.SOW_REVIEW_EMAIL_FROM || env.QUOTE_ALERT_FROM || 'info@novakgs.com').trim();
  const to = test ? cc : agent;
  const message = {
    subject,
    body: { contentType: 'HTML', content: html },
    toRecipients: [{ emailAddress: { address: to } }],
    ...(test ? {} : { ccRecipients: [{ emailAddress: { address: cc } }] }),
    replyTo: [{ emailAddress: { address: cc, name: 'Gregg' } }],
  };
  try {
    const token = await getToken(env);
    const res = await graph(token, 'POST', `/users/${encodeURIComponent(from)}/sendMail`, { message, saveToSentItems: true });
    if (!res.ok) { console.error('SOW review email failed:', res.status, JSON.stringify(res.data)); return { sent: false, mode, reason: `Microsoft 365 said ${res.status}` }; }
  } catch (e) {
    console.error('SOW review email failed:', e && e.message ? e.message : e);
    return { sent: false, mode, reason: 'Microsoft 365 could not be reached' };
  }
  return { sent: true, mode, to, ...(test ? {} : { cc }), at: new Date().toISOString() };
}

// one line for the admin review page and the Make SOW message
export function reviewEmailNote(e, env, requester = false) {
  const who = requester ? 'requester' : 'agent';
  const mode = reviewEmailMode(env);
  const when = (at) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  if (e && e.sent && e.mode === 'on') return `The “quote is ready” email went to ${e.to} (Cc ${e.cc}) ${when(e.at)}.`;
  if (mode === 'off') return `The “quote is ready” email to the ${who} is off. Set SOW_REVIEW_EMAIL to test (sends to you only) or on in Cloudflare Pages to turn it on.`;
  if (e && e.sent && e.mode === 'test') return `Test mode: the “quote is ready” email went to you only (${e.to}) ${when(e.at)}. Set SOW_REVIEW_EMAIL to on to send it to ${who}s.`;
  if (e && !e.sent && e.reason) return `The “quote is ready” email wasn’t sent: ${e.reason}.`;
  return mode === 'test' ? 'Test mode: Make SOW sends the “quote is ready” email to you only.' : `Make SOW sends the “quote is ready” email to the ${who}, with you on Cc, the first time.`;
}
