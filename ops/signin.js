// The fingerprint button on the sign-in, first set-up, and My Devices pages (functions/_lib/ops-auth.js).
import { installButton } from './install.js';

const err = document.getElementById('err');
const un = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64 = (x) => { let s = ''; for (const c of new Uint8Array(x)) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const say = (t) => { err.textContent = t; err.hidden = !t; };

async function call(body) {
  let r;
  try { r = await fetch('/ops/_pk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw { say: 'No connection. Try again.' }; }
  const j = await r.json().catch(() => ({ error: `The app answered ${r.status}. Try again.` }));
  if (j.again) { location.href = '/ops/_devices'; return new Promise(() => {}); }
  if (j.error) throw { say: j.error };
  return j;
}
async function signIn() {
  const o = await call({ step: 'in-start' });
  // internal: this device. hybrid: a computer that isn't registered yet can show a QR code for a registered phone.
  const c = await navigator.credentials.get({ publicKey: { challenge: un(o.challenge), rpId: o.rpId, userVerification: 'required', timeout: 120000,
    allowCredentials: o.allow.map((id) => ({ type: 'public-key', id: un(id), transports: ['internal', 'hybrid'] })) } });
  await call({ step: 'in', id: b64(c.rawId), clientData: b64(c.response.clientDataJSON), authData: b64(c.response.authenticatorData), sig: b64(c.response.signature) });
}
async function register(step, extra = {}) {
  const o = await call({ step: `${step}-start`, ...extra });
  const c = await navigator.credentials.create({ publicKey: { challenge: un(o.challenge), rp: { id: o.rpId, name: 'Novak Geospatial Solutions' }, attestation: 'none', timeout: 120000,
    user: { id: new TextEncoder().encode('novak-ops-owner'), name: o.name, displayName: o.name },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    excludeCredentials: o.have.map((id) => ({ type: 'public-key', id: un(id) })),
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' } } });
  const r = c.response, k = r.getPublicKey && r.getPublicKey();
  await call({ step, id: b64(c.rawId), clientData: b64(r.clientDataJSON), att: b64(r.attestationObject), authData: r.getAuthenticatorData ? b64(r.getAuthenticatorData()) : '', spki: k ? b64(k) : '', alg: r.getPublicKeyAlgorithm ? r.getPublicKeyAlgorithm() : 0 });
}
const WHY = {
  NotAllowedError: 'Canceled or timed out. Try again.',
  InvalidStateError: 'This device is already registered.',
  NotSupportedError: 'This browser can’t use a fingerprint here. Open the page in Chrome, Edge, or Safari.',
  ConstraintError: 'Set up a fingerprint and screen lock in this device’s settings first, then try again.',
  SecurityError: 'Open the app at novakgs.com/ops and try again.',
};
async function run(btn, f, to) {
  say(''); btn.disabled = true;
  try {
    if (!window.PublicKeyCredential) throw { name: 'NotSupportedError' };
    await f(); location.href = to;
  } catch (e) { say((e && e.say) || WHY[e && e.name] || 'That didn’t work on this device. Try again.'); btn.disabled = false; }
}
document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => (b.dataset.step === 'in' ? run(b, signIn, b.dataset.next || '/ops/') : run(b, () => register('add'), '/ops/_devices'))));
document.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => run(b, () => call({ step: 'remove', device: Number(b.dataset.remove) }), '/ops/_devices')));
const first = document.getElementById('first');
if (first) first.addEventListener('submit', (e) => { e.preventDefault(); run(first.querySelector('button'), () => register('first', { password: first.password.value }), '/ops/'); });
const install = document.getElementById('install');
if (install) installButton(install, document.getElementById('install-how'));
