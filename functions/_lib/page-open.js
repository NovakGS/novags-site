// Clear Password on the admin page (Gregg, Dec 24, 2026: "a 'clear password' option in case one was set and the page needs
// to be made open to the public"). A client page with no password record answers "Not found.", so clearing also opens it:
//   <job>/_open.json   { v, at, title, subtitle }, written and removed only by the admin page, never served
// While that file is there, anyone with the link can open the page, whatever password a later publish from the PC puts back.
// Set Password on the admin page removes it, which locks the page again.
// Listing pages (LISTINGS in functions/clients) are open whenever they have no password, so they need no file.
// Company portals are left out: they hold prices and agents' details, and people sign in to them with a company code.
const KIND = { httpMetadata: { contentType: 'application/json' } };
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const read = async (bucket, key) => { const o = await bucket.get(key); return o ? o.json() : null; };

/** The page's open record, or null while it is locked. A file that can't be read counts as locked. */
export const openRecord = (bucket, job) => read(bucket, `${job}/_open.json`).then((o) => (o && o.v === 1 ? o : null), () => null);

/** Clear the viewing password and open the page. The open record goes in first, so a page is never unreachable in between. */
export async function clearPassword(bucket, job, info, listing) {
  if (!listing) {
    await bucket.put(`${job}/_open.json`, JSON.stringify({ v: 1, at: new Date().toISOString(),
      title: (info.acc && info.acc.title) || '', subtitle: (info.acc && info.acc.subtitle) || '' }), KIND);
  }
  await bucket.delete([`${job}/_access.json`, `${job}/_pw.json`]);
}

/** After a new password is saved: the page is locked from the next request on. */
export const lockPage = (bucket, job) => bucket.delete(`${job}/_open.json`);

/** The 360 Panorama program's own setting, "Anyone with the link can open it, with no password". Read fresh, not from the
 *  one-minute copy visitors get, so the admin page is right straight after a publish. */
export const programOpen = (bucket, job) => read(bucket, `${job}/_page.json`).then((p) => !!(p && p.kind === '360' && p.open), () => false);

/** What the Password card says while anyone can open the page; '' while it needs a password. */
export function openState({ open, program, listing, pw, when }) {
  if (listing) return '<b>Open to anyone with the link.</b> <span class="muted">No password is set for this listing.</span>';
  if (program) {
    return `<b>Open to anyone with the link.</b> <span class="muted">No password is needed, because this tour has
      &ldquo;Anyone with the link can open it, with no password&rdquo; ticked in the 360 Panorama program.
      ${pw ? 'The password below is saved but not in use. ' : ''}To require a password, set one here, untick that box, and publish again.</span>`;
  }
  if (open) {
    return `<b>Open to anyone with the link.</b> <span class="muted">You cleared the password ${esc(when(Date.parse(open.at)))}.
      Publishing the page again keeps it open.${pw ? ' The password below was put back by a publish and isn&rsquo;t in use.' : ''}</span>`;
  }
  return '';
}

/** The Clear Password button. The browser asks first, naming the page. */
export function clearForm(job, site, listing) {
  const msg = `Clear the password for "${site}"?\n\nAnyone with the link will be able to open this ${listing ? 'listing' : 'page'} and download its files. `
    + 'To lock it again, set a new password.';
  return `<form class="reset clearpw" method="post" action="/clients/admin/${job}/clearpassword" onsubmit="return confirm(${esc(JSON.stringify(msg))})">
      <button class="pill del" type="submit">Clear Password</button>
      <span class="muted">Opens the ${listing ? 'listing' : 'page'} to anyone with the link. Client Login won&rsquo;t open it anymore, so send people the link.</span></form>`;
}
