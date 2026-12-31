// The app's Tracked Links screen (Gregg, Dec 31 2026: "create a custom trackable link on the fly", with "the same
// functionality and the same tracking list that my /admin page uses"). Links, visits, and rules all come from go-links.js,
// so a link made in either place shows in both. The title is his alone: it is never in the link or in the email.
import { reservedGoSlug, sitePages } from '../clients/[[path]].js';
import { graphCall, graphToken } from '../api/quote.js';
import { GO_SOURCES, addGoLink, deleteGoLink, goCatalog, goCounts, goDb, isGoSlug, listGoLinks, lookupGo, lookupGoLink, purgeGo, setGoLinkActive } from './go-links.js';

const n = (v) => Number(v) || 0;

export async function linkBoard(env) {
  const d = await goDb(env);
  if (!d) throw new Error('no database');
  await purgeGo(d);
  const [counts, saved, pages] = await Promise.all([goCounts(d).all(), listGoLinks(d), sitePages(env)]), by = {};
  (counts.results || []).forEach((r) => { by[r.slug] = r; });
  const links = [...saved.map((x) => ({ slug: x.slug, title: x.label, to: x.target, on: x.storedActive && !!x.target, made: x.createdAt, mine: true })),
    // built into the site's code: listed with their visits, but changed only there. LinkedIn's address stays out of the browser.
    ...goCatalog().filter((x) => x.ok).map((x) => ({ slug: x.slug, title: x.slug === 'linkedin' ? 'LinkedIn Profile' : x.slug, to: x.slug === 'linkedin' ? '' : x.target, on: true, made: 0, mine: false }))];
  Object.keys(by).forEach((s) => { if (!links.some((x) => x.slug === s)) links.push({ slug: s, title: s, to: '', on: false, made: 0, mine: false }); });
  return { pages, uses: Object.entries(GO_SOURCES).map(([k, v]) => [k, v[2]]), links: links.map((x) => { const c = by[x.slug] || {}; return { ...x, visits: n(c.n), week: n(c.n7), month: n(c.n30), qr: n(c.qr), phone: n(c.mobile), last: n(c.last) }; }) };
}

const LETTERS = 'bcdfghjkmnpqrstvwxz23456789';      // no vowels, so no words, and nothing that reads two ways
const tail = () => [...crypto.getRandomValues(new Uint8Array(4))].map((x) => LETTERS[x % LETTERS.length]).join('');
const pageWord = (page) => (page === 'custom' ? 'link' : page.split('/').filter(Boolean).pop() || 'novak').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'link';

const WRONG = { bad: 'Check the link ending and the address. An ending takes letters, numbers, and hyphens, and an address starts with https://.', taken: 'That link ending is already in use. Pick another.', exists: 'That link ending is already in use. Pick another.', missing: 'That link is gone.', nodb: 'Links can’t be saved right now. Try again in a minute.' };
const no = (e) => ({ error: WRONG[e] || WRONG.nodb });

export async function linkStep(env, b) {
  if (b.step === 'add') {
    const page = String(b.page || ''), title = String(b.title || '').trim(), end = String(b.end || '').trim().toLowerCase();
    if (!title) return { error: 'Give it a title, so you know who it’s tracking.' };
    if (page !== 'custom' && !(await sitePages(env)).includes(page)) return { error: 'Pick the page it opens.' };
    if (end && !isGoSlug(end)) return no('bad');
    for (let i = 0; i < 4; i++) {
      const slug = end || `${pageWord(page)}-${tail()}`;
      const r = reservedGoSlug(slug) ? { error: 'taken' } : await addGoLink(env, { slug, page, targetUrl: b.other, source: GO_SOURCES[b.use] ? b.use : 'none', label: title });
      if (r.ok) return { slug: r.slug };
      if (end || r.error === 'bad' || r.error === 'nodb') return no(r.error);
    }
    return no('nodb');
  }
  if (b.step === 'on' || b.step === 'off') { const r = await setGoLinkActive(env, b.slug, b.step === 'on'); return r.ok ? { slug: r.slug } : no(r.error); }
  if (b.step === 'delete') { const r = await deleteGoLink(env, b.slug); return r.ok ? { slug: r.slug } : no(r.error); }
  if (b.step === 'draft') return draft(env, b);
  return { error: 'Not found.' };
}

// Puts the link and its QR code in a new message in his Outlook Drafts folder. It has no recipient and nothing here sends it.
// Microsoft calls the permission Mail.ReadWrite; until he grants it to the website, the answer says so and the app offers
// another way in.
const roles = (token) => { try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).roles || []; } catch { return null; } };
async function draft(env, b) {
  const slug = String(b.slug || '').trim().toLowerCase(), subject = String(b.subject || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200), png = String(b.png || '');
  if (!lookupGo(slug) && !(await lookupGoLink(env, slug))) return { error: 'That link is off or gone, so there’s nothing to put in an email.' };
  if (!/^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(png) || png.length > 4e5) return { error: 'The QR code didn’t come through. Try again.' };
  const box = String(env.OPS_MAILBOX || 'gregg@novakgs.com').trim(), url = `https://novakgs.com/go/${slug}`, token = await graphToken(env), may = roles(token);
  if (may && !may.includes('Mail.ReadWrite')) return { blocked: true };
  const r = await graphCall(token, 'POST', `/users/${encodeURIComponent(box)}/messages`, {
    subject, body: { contentType: 'HTML', content: `<p><br></p><p><a href="${url}">${url}</a></p><p><img src="cid:novakqr" alt="QR code for ${url}" width="180" height="180"></p>` },
    attachments: [{ '@odata.type': '#microsoft.graph.fileAttachment', name: 'QR Code.png', contentType: 'image/png', contentBytes: png, isInline: true, contentId: 'novakqr' }],
  });
  if (r.status === 403) return { blocked: true };
  if (!r.ok) throw new Error(`draft ${r.status}`);
  const web = String((r.data && r.data.webLink) || '');
  return { ok: true, web: /^https:\/\/outlook\.(office|office365|live)\.com\//.test(web) ? web : '' };
}
