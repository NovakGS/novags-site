// 6-digit PIN sign-in for a computer (Gregg, Dec 22 2026: "face/fingerprint ID are great for mobile, but can we add a
// 6-digit pin option for desktop? for all users?"). Used by the admin sign-in (functions/_lib/admin-passkeys.js) and
// the company portals' agent sign-in (functions/_lib/agents.js).
//
// How it stays safe:
//   - A PIN belongs to one browser. Setting it puts a long random secret in an HttpOnly cookie on that browser; the
//     site keeps only a hash of that secret. A PIN typed anywhere else has nothing to match, so it does nothing.
//   - Only someone already signed in the normal way (password, texted code, or Face ID / fingerprint) can set a PIN.
//   - The PIN itself is kept only as a salted PBKDF2 hash (SHA-256, 100,000 rounds, the most Cloudflare allows).
//   - 5 wrong tries in a row turn that browser's PIN off: the row is deleted and the cookie cleared, so the next way in
//     is the normal sign-in, and a new PIN can be set after it.
//   - Every PIN shows on the user's Face ID / Fingerprint page with a Remove button, like the passkeys.
// It differs from Windows Hello's PIN: that one unlocks a passkey kept by Windows (Face ID / Fingerprint on this site).
// This PIN is the site's own, so it works in any browser on any computer, with or without Windows Hello.

export const PIN_TRIES = 5;          // wrong tries in a row before the PIN on that browser is turned off
export const PIN_MAX = 10;           // PINs per user (one per browser)
export const PIN_DAYS = 395;         // how long the browser keeps its PIN cookie
const ITER = 100000;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function sameText(a, b) {
  const x = enc.encode(String(a || '')), y = enc.encode(String(b || ''));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
export async function hashPin(pin, salt, iter = ITER) {
  const k = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iter }, k, 256));
}
// a fresh PIN record for this browser: the cookie's secret, the row's id for it (a hash) and the PIN's salted hash
export async function newPin(pin) {
  const secret = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { secret, dev: await devOf(secret), salt, hash: await hashPin(pin, salt), iter: ITER };
}
export const devOf = async (secret) => hex(await crypto.subtle.digest('SHA-256', enc.encode('novak-pin-device-v1:' + secret)));
export const okSecret = (v) => /^[A-Za-z0-9_-]{40,60}$/.test(String(v || ''));

// what's wrong with a new PIN, or '' when it's fine. Easy guesses are turned away.
export function pinProblem(pin, again) {
  if (!/^\d{6}$/.test(pin)) return 'Enter exactly 6 digits.';
  if (pin !== again) return 'The two PINs didn&rsquo;t match. Please try again.';
  const d = [...pin].map(Number), step = d[1] - d[0];
  if (new Set(d).size === 1 || ((step === 1 || step === -1) && d.every((x, i) => !i || x - d[i - 1] === step))
    || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)) return 'That PIN is too easy to guess. Pick 6 digits that don&rsquo;t repeat or run in order.';
  return '';
}
export const pinCookie = (name, path, secret) => `${name}=${secret}; Path=${path}; Max-Age=${PIN_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
export const clearPinCookie = (name, path) => `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
export function readPinCookie(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return okSecret(v.join('=')) ? v.join('=') : '';
  }
  return '';
}

// what a sign-in page shows above its usual form when this browser has a PIN. msg: an error to show.
// or: the line under it, before the usual way in (left out when another block already says it)
export const pinLoginBox = (action, msg = '', or = '') => `<form method="post" action="${action}" class="nv-pin" style="display:flex;flex-direction:column;gap:12px;margin:0">
  <input type="hidden" name="act" value="signin">
  <div><label for="nv-pin-in">Your 6-Digit PIN</label><input id="nv-pin-in" name="pin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" minlength="6" required autofocus
    style="font:600 24px 'Roboto Mono',Consolas,monospace;letter-spacing:.35em;text-align:center"></div>
  ${msg ? `<p class="err" role="alert" style="margin:0">${msg}</p>` : ''}
  <button type="submit" style="width:100%">Sign In with PIN</button>
</form>${or ? `<p class="help" style="text-align:center;margin:0">${or}</p>` : ''}`;

// the PIN part of a Face ID / Fingerprint page. list: this user's PINs; here: this browser has one; other: the usual
// way in ('the password', 'a texted code'); note: a message from the last change
const TZ = 'America/Chicago';
const when = (ms) => new Date(ms).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const PIN_NOTES = {
  set: 'Your PIN is set. Next time, sign in on this browser with it.',
  removed: 'That PIN was removed.',
  match: 'The two PINs didn&rsquo;t match. Please try again.',
  digits: 'Enter exactly 6 digits.',
  easy: 'That PIN is too easy to guess. Pick 6 digits that don&rsquo;t repeat or run in order.',
  max: 'You have the most PINs allowed. Remove one first.',
  err: 'That didn&rsquo;t save. Please try again.',
};
export function pinSection(action, list, here, other, note = '') {
  const good = note === 'set' || note === 'removed';
  const msg = PIN_NOTES[note] || '';
  const field = (id, nm, lbl) => `<div><label for="${id}">${lbl}</label><input id="${id}" name="${nm}" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{6}" maxlength="6" minlength="6" required
    style="font:600 22px 'Roboto Mono',Consolas,monospace;letter-spacing:.35em;text-align:center"></div>`;
  return `<section id="pin" style="display:flex;flex-direction:column;gap:14px;margin-top:6px;padding-top:18px;border-top:1px solid #dde2e7">
  <h2 style="margin:0;font-size:19px;line-height:1.25">6-Digit PIN for a Computer</h2>
  <p>On a computer without Face ID or a fingerprint reader, set a 6-digit PIN for this browser instead of ${other}. It only works in the browser where you set it, and ${PIN_TRIES} wrong tries turn it off.</p>
  ${list.length ? `<ul class="keys">${list.map((k) => `<li><span>${esc(k.device)}${k.here ? ' (this browser)' : ''}<small>${k.last_used ? `Last used ${when(k.last_used)}` : `Set ${when(k.created)}`}</small></span>
    <form method="post" action="${action}"><input type="hidden" name="act" value="remove"><input type="hidden" name="id" value="${k.id}"><button type="submit" class="line" aria-label="Remove the PIN on ${esc(k.device)}">Remove</button></form></li>`).join('')}</ul>` : ''}
  ${msg ? `<p class="${good ? 'help' : 'err'}" role="${good ? 'status' : 'alert'}"${good ? ' style="color:#1e6b34;font-size:14px"' : ''}>${msg}</p>` : ''}
  <form method="post" action="${action}"><input type="hidden" name="act" value="set">
    <div class="two">${field('pin1', 'pin', here ? 'New PIN' : 'PIN')}${field('pin2', 'again', 'PIN Again')}</div>
    <button type="submit">${here ? 'Change This Browser&rsquo;s PIN' : 'Set a PIN for This Browser'}</button>
  </form></section>`;
}
