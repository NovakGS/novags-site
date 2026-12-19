// Signing in: a cell number and a texted 6-digit code (an invite link the first time), then Face ID or fingerprint.
import { useEffect, useState } from 'react';
import { get, post, canUsePasskeys, passkeySignIn, passkeyAdd, passkeyError } from './api.js';
import { Icon } from './ui.jsx';
import { InstallCard } from './install.jsx';

const TEL = '(608) 820-0224';
const Logo = () => <div className="logo"><img src="/logo-light-v2.png" alt="Novak Geospatial Solutions" width="571" height="262" /></div>;
const Foot = () => <p className="foot">Novak Geospatial Solutions™, a BUCK2NINETY LLC company · <a href="tel:+16088200224">{TEL}</a></p>;
export const DevBanner = ({ info }) => (info && info.dev ? <div className="banner dev"><b>Test copy</b><span>No texts are sent here. Codes show on the screen.</span></div> : null);

function Solo({ info, children }) {
  return (<><DevBanner info={info} /><div className="solo"><div className="card"><Logo />{children}<Foot /></div></div></>);
}

function DevPw({ info, value, set }) {
  if (!info || !info.dev) return null;
  return (<>
    <label className="l">Test copy password<input type="password" autoComplete="off" required value={value} onChange={(e) => set(e.target.value)} /></label>
    <p className="faint">This test copy asks for {info.devPassword} so a stranger who finds the address can’t get in.</p>
  </>);
}

function CodeStep({ info, sent, onDone, onBack }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await post('verify', { code }); onDone(); } catch (x) { setError(x.message); setBusy(false); }
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Novak App</p><h1>Enter your code</h1></div>
      <p className="muted">We sent a 6-digit code to {sent.phone}. It expires in 10 minutes.</p>
      {sent.code ? <p className="test">Test copy, no text sent. Your code: <b>{sent.code}</b></p> : null}
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <label className="l">6-digit code<input className="code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required autoFocus
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        <button className="btn big" type="submit" disabled={busy}>Sign in</button>
      </form>
      <p className="faint"><a href="#/" onClick={(e) => { e.preventDefault(); onBack(); }}>Use a different number or send a new code</a></p>
    </Solo>
  );
}

export function SignIn({ info, onDone }) {
  const [phone, setPhone] = useState(''), [devpw, setDevpw] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null), [pk, setPk] = useState(false);
  useEffect(() => { if (info && info.hasPasskey) canUsePasskeys().then(setPk); }, [info]);
  if (sent) return <CodeStep info={info} sent={sent} onDone={onDone} onBack={() => setSent(null)} />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setSent(await post('signin', { phone, devpw })); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  const face = async () => {
    setBusy(true); setError('');
    try { await passkeySignIn(); onDone(); } catch (x) { setError(passkeyError(x)); setBusy(false); }
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Novak App</p><h1>Sign in</h1></div>
      {pk ? <button className="btn big face" type="button" onClick={face} disabled={busy}><Icon n="face" /> Sign in with Face ID or fingerprint</button> : null}
      <p className="muted">{pk ? 'Or enter' : 'Enter'} your cell number and we’ll text you a 6-digit code.{info && info.dev ? ' (Test copy: the code shows on the next screen; no text is sent.)' : ''}</p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <label className="l">Cell phone<input type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <DevPw info={info} value={devpw} set={setDevpw} />
        <button className="btn big" type="submit" disabled={busy}>Text me a code</button>
      </form>
      <p className="faint">New here? Use the invite link your company or Novak sent you. Questions? Call or text <a href="tel:+16088200224">{TEL}</a>.</p>
      <InstallCard compact />
    </Solo>
  );
}

export function Join({ info, token, onDone }) {
  const [inv, setInv] = useState(null), [bad, setBad] = useState('');
  const [f, setF] = useState({ first: '', last: '', email: '', phone: '' }), [devpw, setDevpw] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(null);
  useEffect(() => { get(`invite/${encodeURIComponent(token)}`).then(setInv, (e) => setBad(e.message)); }, [token]);
  if (sent) return <CodeStep info={info} sent={sent} onDone={onDone} onBack={() => setSent(null)} />;
  if (bad) return (<Solo info={info}><div><p className="kicker">Novak App</p><h1>{bad}</h1></div>
    <p className="muted">Ask your company for a new invite link, or call or text Novak Geospatial Solutions at <a href="tel:+16088200224">{TEL}</a>.</p>
    <p className="faint"><a href="#/">Already have an account? Sign in</a></p></Solo>);
  if (!inv) return <Solo info={info}><p className="muted">Checking your invite link…</p></Solo>;
  const ch = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setSent(await post('join', { token, devpw, ...f })); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Invite</p><h1>Join {inv.company}</h1></div>
      <p className="muted">You’ve been invited to the Novak Geospatial Solutions app for <b>{inv.company}</b> as a {inv.role}. We’ll text your cell a 6-digit code to confirm it’s you.</p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <div className="two">
          <label className="l">First name<input type="text" autoComplete="given-name" required value={f.first} onChange={ch('first')} /></label>
          <label className="l">Last name<input type="text" autoComplete="family-name" required value={f.last} onChange={ch('last')} /></label>
        </div>
        <label className="l">Email<input type="email" autoComplete="email" required value={f.email} onChange={ch('email')} /></label>
        <label className="l">Cell phone<input type="tel" inputMode="tel" autoComplete="tel" required value={f.phone} onChange={ch('phone')} /></label>
        <DevPw info={info} value={devpw} set={setDevpw} />
        <button className="btn big" type="submit" disabled={busy}>Text me a code</button>
      </form>
      <p className="faint">Already have an account with this number? Enter it above and you’ll be added to {inv.company} after the code. We use your number only for sign-in codes and your email only about your projects.</p>
    </Solo>
  );
}

export function ChooseCompany({ info, me, onDone, onSignOut }) {
  const pick = async (cid) => { await post('company', { id: cid }); onDone(); };
  return (
    <Solo info={info}>
      <div><p className="kicker">Novak App</p><h1>{me.companies.length ? 'Choose a company' : 'No company yet'}</h1></div>
      {me.companies.length ? me.companies.map((c) => (
        <button key={c.id} className="btn ghost big pick" type="button" onClick={() => pick(c.id)}>{c.name}<span className="faint">{c.roleName}</span></button>
      )) : <p className="muted">Your account isn’t part of any company’s portal right now. Use your company’s invite link, or call {TEL}.</p>}
      <p className="faint"><a href="#/" onClick={(e) => { e.preventDefault(); onSignOut(); }}>Sign out</a></p>
    </Solo>
  );
}

// After a sign-in with a code: offer Face ID / fingerprint once, on a phone that can do it. Not Now lasts until the next sign-in.
export function PasskeyOffer({ me, onChange }) {
  const [show, setShow] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  useEffect(() => { if (!me.pkHere && !me.pkDeclined) canUsePasskeys().then(setShow); }, [me.pkHere, me.pkDeclined]);
  if (!show) return null;
  const add = async () => {
    setBusy(true); setError('');
    try { await passkeyAdd(); setDone(true); onChange(); } catch (x) { setError(passkeyError(x)); }
    setBusy(false);
  };
  const later = () => { setShow(false); if (!done) post('pk', { step: 'later' }).catch(() => {}); };
  return (
    <div className="sheet-back" role="dialog" aria-modal="true" aria-labelledby="pk-h">
      <div className="sheet">
        <span className="big-ic"><Icon n="face" size={52} /></span>
        <h2 id="pk-h">{done ? 'You’re All Set' : 'Skip the Code Next Time?'}</h2>
        <p className="muted">{done ? 'Next time, open the app and sign in with your face, fingerprint, or device PIN.' : 'Sign in on this phone with your face, fingerprint, or device PIN.'}</p>
        {error ? <p className="err" role="alert">{error}</p> : null}
        {done ? <button className="btn big" type="button" onClick={later}>Done</button> : (<>
          <button className="btn big" type="button" onClick={add} disabled={busy}>Set Up Face ID or Fingerprint</button>
          <button className="btn ghost big" type="button" onClick={later}>Not Now</button>
        </>)}
      </div>
    </div>
  );
}
