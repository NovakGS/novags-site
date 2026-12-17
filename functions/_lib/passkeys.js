// Passkeys: the checks behind "Face ID / Fingerprint" sign-in (Gregg, Dec 17 2026). Used by functions/_lib/agents.js.
// No library: the browser hands over the new key in plain SPKI form (getPublicKey), so the only work here is checking
// what the device signed, with the WebCrypto that Cloudflare already has. The face or fingerprint itself never leaves
// the agent's device; the site keeps a public key, which can check a sign-in but can't make one.
// The passkey belongs to the host it was made on, so one made on a pages.dev preview never works on novakgs.com.

const enc = new TextEncoder();
export const b64u = (buf) => {
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s) => {
  if (typeof s !== 'string' || s.length > 8000 || !/^[A-Za-z0-9_-]+$/.test(s)) throw new Error('bad base64url');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
};
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
const sha256 = async (b) => new Uint8Array(await crypto.subtle.digest('SHA-256', b));

// what the browser says it signed: the right kind, our own address, not inside another site's frame.
// Returns the challenge text, which the caller checks.
export function readClientData(bytes, type, origin) {
  const c = JSON.parse(new TextDecoder().decode(bytes));
  if (c.type !== type) throw new Error('wrong type');
  if (c.origin !== origin) throw new Error('wrong origin');
  if (c.crossOrigin) throw new Error('framed');
  return new TextDecoder().decode(unb64u(c.challenge));
}

// authenticator data: 32 bytes host hash, 1 byte flags, 4 bytes counter, then (new passkeys) the key's id
async function readAuthData(a, host) {
  if (a.length < 37) throw new Error('short authenticator data');
  if (!same(a.subarray(0, 32), await sha256(enc.encode(host)))) throw new Error('wrong host');
  const flags = a[32];
  if (!(flags & 1)) throw new Error('no one there');
  if (!(flags & 4)) throw new Error('face, fingerprint or PIN not checked');
  return { flags, count: ((a[33] << 24) | (a[34] << 16) | (a[35] << 8) | a[36]) >>> 0 };
}

const ALGS = {
  '-7': { name: 'ECDSA', namedCurve: 'P-256' },                       // Apple, Android, most others
  '-257': { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },             // Windows Hello on some computers
};
const importKey = (spki, alg) => {
  if (!ALGS[alg]) throw new Error('unsupported key');
  return crypto.subtle.importKey('spki', spki, ALGS[alg], false, ['verify']);
};

// a new passkey: returns what to store
export async function checkNewKey({ id, authData, spki, alg }, host) {
  const a = unb64u(authData), cred = unb64u(id);
  const { flags, count } = await readAuthData(a, host);
  if (!(flags & 64) || a.length < 55) throw new Error('no key in authenticator data');
  const n = (a[53] << 8) | a[54];
  if (!n || n > 1023 || !same(a.subarray(55, 55 + n), cred)) throw new Error('key id mismatch');
  await importKey(unb64u(spki), String(alg));
  return { cred: b64u(cred), spki: b64u(unb64u(spki)), alg: Number(alg), count };
}

// ECDSA signatures arrive as DER; WebCrypto wants r and s, 32 bytes each
function derToRaw(der) {
  const out = new Uint8Array(64);
  let p = 2;
  if (der[0] !== 0x30 || der[1] !== der.length - 2) throw new Error('bad signature');
  for (const at of [0, 32]) {
    if (der[p] !== 2) throw new Error('bad signature');
    const len = der[p + 1];
    let v = der.subarray(p + 2, p + 2 + len);
    if (!len || v.length !== len) throw new Error('bad signature');
    p += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);
    if (v.length > 32) throw new Error('bad signature');
    out.set(v, at + 32 - v.length);
  }
  if (p !== der.length) throw new Error('bad signature');
  return out;
}

// a sign-in with a stored passkey ({ spki, alg, count }): returns the new counter, or throws
export async function checkSignature({ authData, clientData, sig }, key, host) {
  const a = unb64u(authData);
  const { count } = await readAuthData(a, host);
  const hash = await sha256(unb64u(clientData));
  const signed = new Uint8Array(a.length + 32);
  signed.set(a); signed.set(hash, a.length);
  const ec = Number(key.alg) === -7;
  const ok = await crypto.subtle.verify(ec ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5',
    await importKey(unb64u(key.spki), String(key.alg)), ec ? derToRaw(unb64u(sig)) : unb64u(sig), signed);
  if (!ok) throw new Error('signature does not match');
  // keys that count must count up (a copied key would not); synced passkeys always report 0
  if ((count || key.count) && count <= key.count) throw new Error('counter went backwards');
  return count;
}

// "iPhone", "Windows computer": names a passkey on the agent's own list
export function deviceName(ua) {
  const u = String(ua || '');
  return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android device'
    : /Windows/.test(u) ? 'Windows computer' : /Macintosh/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : 'This device';
}
