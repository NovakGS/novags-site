// Signing in: the company portal's own Agent Sign-In (a cell number and a texted 6-digit code), so the app and the portal
// share one account.
import { useState } from 'react';
import { post } from './api.js';
import { InstallCard } from './install.jsx';

const TEL = '(608) 820-0224';
const Logo = () => <div className="logo"><img src="/logo-light-v2.png" alt="Novak Geospatial Solutions" width="571" height="262" /></div>;
const Foot = () => <p className="foot">Novak Geospatial Solutions™, a BUCK2NINETY LLC company · <a href="tel:+16088200224">{TEL}</a></p>;
export const TestBanner = ({ on }) => (on ? <div className="banner dev"><b>Test copy</b><span>No texts are sent here. Codes show on the screen.</span></div> : null);

function Solo({ info, children }) {
  return (<><TestBanner on={info && info.test} /><div className="solo"><div className="card"><Logo />{children}<Foot /></div></div></>);
}

function CodeStep({ info, sent, onDone, onBack }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await post('verify', { code }); onDone(); } catch (x) { setError(x.message); setBusy(false); }
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Agent Sign-In</p><h1>Enter Your Code</h1></div>
      <p className="muted">We sent a 6-digit code to {sent.phone}. It expires in 10 minutes.</p>
      {sent.code ? <p className="test">Test copy, no text sent. Your code: <b>{sent.code}</b></p> : null}
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <label className="l">6-digit code<input className="code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required autoFocus
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        <button className="btn big" type="submit" disabled={busy}>Sign In</button>
      </form>
      <p className="faint"><a href="#/" onClick={(e) => { e.preventDefault(); onBack(); }}>Use a different number or send a new code</a></p>
    </Solo>
  );
}

export function SignIn({ info, onDone }) {
  const [phone, setPhone] = useState(''), [testpw, setTestpw] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  if (sent) return <CodeStep info={info} sent={sent} onDone={onDone} onBack={() => setSent(null)} />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setSent(await post('signin', { phone, testpw })); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Agent Sign-In</p><h1>Novak App</h1></div>
      <p className="muted">Enter your cell number, and we’ll text you a 6-digit code to sign in. It’s the same sign-in as your company portal. You’ll stay signed in on this device for 30 days.</p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <label className="l">Cell phone<input type="tel" inputMode="tel" autoComplete="tel" placeholder="(608) 555-0123" required value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        {info.test ? (<>
          <label className="l">Test copy password<input type="password" autoComplete="off" required value={testpw} onChange={(e) => setTestpw(e.target.value)} /></label>
          <p className="faint">This test copy asks for {info.testPassword}, so a stranger who finds its address can’t get in.
            {info.samples && info.samples.length ? <> Sample numbers: {info.samples.map((s) => `${s.phone} (${s.label})`).join(', ')}.</> : null}</p>
        </>) : null}
        <button className="btn big" type="submit" disabled={busy}>Continue</button>
      </form>
      <p className="faint">By entering your cell, you agree to get a one-time sign-in text from Novak Geospatial Solutions™. Message and data rates may apply. <a href="/privacy/">Privacy</a></p>
      <p className="faint">New to your company’s portal? Sign up once from the portal link you were sent, then sign in here with the same cell. Questions? Call or text <a href="tel:+16088200224">{TEL}</a>.</p>
      <InstallCard compact />
    </Solo>
  );
}
