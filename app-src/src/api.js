// Talks to /app/api/ (functions/app/api/[[path]].js). Every answer is JSON; a 401 means "sign in again".
export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function call(method, path, body) {
  let r;
  try {
    r = await fetch(`/app/api/${path}`, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('No connection. Check your signal and try again.', 0);
  }
  let j = {};
  try { j = await r.json(); } catch {}
  if (!r.ok || j.error) throw new ApiError(j.error || 'Something went wrong. Please try again.', r.status);
  return j;
}
export const get = (path) => call('GET', path);
export const post = (path, body = {}) => call('POST', path, body);

// Face ID / fingerprint (passkeys). The face or fingerprint never leaves the phone; the server keeps a public key.
const un = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64 = (x) => { let s = ''; new Uint8Array(x).forEach((c) => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

export async function canUsePasskeys() {
  const P = window.PublicKeyCredential;
  if (!P || !P.isUserVerifyingPlatformAuthenticatorAvailable) return false;
  try { return await P.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
export async function passkeySignIn() {
  const o = await post('pk', { step: 'login-start' });
  const c = await navigator.credentials.get({ publicKey: {
    challenge: un(o.challenge), rpId: o.rpId, userVerification: 'required', timeout: 120000,
    allowCredentials: (o.allow || []).map((x) => ({ type: 'public-key', id: un(x), transports: ['internal'] })),
  } });
  const r = c.response;
  return post('pk', { step: 'login', id: b64(c.rawId), clientData: b64(r.clientDataJSON), authData: b64(r.authenticatorData), sig: b64(r.signature) });
}
export async function passkeyAdd() {
  const o = await post('pk', { step: 'add-start' });
  const c = await navigator.credentials.create({ publicKey: {
    challenge: un(o.challenge), rp: { id: o.rpId, name: 'Novak Geospatial Solutions' },
    user: { id: new TextEncoder().encode(o.user), name: o.name, displayName: o.display },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
    excludeCredentials: (o.have || []).map((x) => ({ type: 'public-key', id: un(x) })), timeout: 120000, attestation: 'none',
  } });
  const r = c.response;
  return post('pk', { step: 'add', id: b64(c.rawId), clientData: b64(r.clientDataJSON), authData: b64(r.getAuthenticatorData()),
    spki: b64(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() });
}
export const passkeyError = (e) => (e && e.name === 'NotAllowedError' ? 'Canceled or timed out. Try again, or use a texted code.'
  : e && e.message ? e.message : 'That didn’t work. Please try again, or use a texted code.');
