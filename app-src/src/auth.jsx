// Signing in: the company portal's own Agent Sign-In (a cell number and a texted 6-digit code), so the app and the portal
// share one account. A cell the app doesn't know yet gets the sign-up step: name, email and the company code, which picks
// the company portal (Gregg, Dec 20).
import { useState } from 'react';
import { post } from './api.js';
import { InstallCard } from './install.jsx';

const TEL = '(608) 820-0224';
const Logo = () => <div className="logo"><img src="/logo-light-v2.png" alt="Novak Geospatial Solutions" width="571" height="262" /></div>;
const Foot = () => <p className="foot">Novak Geospatial Solutions™,<br />a BUCK2NINETY LLC company<br /><a href="tel:+16088200224">{TEL}</a></p>;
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
      <div><p className="kicker">{sent.company ? 'New User Sign-Up' : 'Client Sign-In'}</p><h1>Enter Your Code</h1></div>
      <p className="muted">We sent a 6-digit code to {sent.phone}. It expires in 10 minutes.</p>
      {sent.company ? <p className="muted">The company code matched <b>{sent.company}</b>. You’ll join its company portal once you enter the code.</p> : null}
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

function RegisterStep({ info, phone, shown, testpw, onSent, onBack }) {
  const [first, setFirst] = useState(''), [last, setLast] = useState(''), [email, setEmail] = useState(''), [company, setCompany] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { onSent(await post('register', { phone, first, last, email, company, testpw })); } catch (x) { setError(x.message); setBusy(false); }
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">New User Sign-Up</p><h1>Welcome to the Novak App</h1></div>
      <p className="muted">We don’t have <b>{shown}</b> yet. Add your name and email, and type the company code your company gave you. We’ll text that number a 6-digit code to finish signing up.</p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <div className="two">
          <label className="l">First name<input type="text" autoComplete="given-name" maxLength={30} required autoFocus value={first} onChange={(e) => setFirst(e.target.value)} /></label>
          <label className="l">Last name<input type="text" autoComplete="family-name" maxLength={40} required value={last} onChange={(e) => setLast(e.target.value)} /></label>
        </div>
        <label className="l">Email<input type="email" inputMode="email" autoComplete="email" maxLength={120} required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="l">Company code<input type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} required value={company} onChange={(e) => setCompany(e.target.value)} /></label>
        <button className="btn big" type="submit" disabled={busy}>Text Me a Code</button>
      </form>
      <p className="faint">By signing up, you agree to get one-time sign-in texts from Novak Geospatial Solutions™. Message and data rates may apply. <a href="/privacy/">Privacy</a></p>
      <p className="faint"><a href="#/" onClick={(e) => { e.preventDefault(); onBack(); }}>Use a different number</a> · No company code? Call or text <a href="tel:+16088200224">{TEL}</a>.</p>
    </Solo>
  );
}

export function SignIn({ info, onDone }) {
  const [phone, setPhone] = useState(''), [testpw, setTestpw] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null), [isNew, setIsNew] = useState(null);
  if (sent) return <CodeStep info={info} sent={sent} onDone={onDone} onBack={() => { setSent(null); setIsNew(null); }} />;
  if (isNew) return <RegisterStep info={info} phone={phone} shown={isNew} testpw={testpw} onSent={setSent} onBack={() => setIsNew(null)} />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const r = await post('signin', { phone, testpw }); if (r.isNew) setIsNew(r.phone); else setSent(r); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Client Sign-In</p><h1>Company Portal Login</h1></div>
      {/* Gregg's wording, Dec 20 */}
      <p className="muted"><b>Returning users:</b> Sign in with your cell phone and you’ll stay signed in for 30 days.</p>
      <p className="muted"><b>New Users:</b> Have the ‘company code’ you were provided for the next screen to log-in for the first time.</p>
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
      <p className="faint">Questions? Call or text <a href="tel:+16088200224">{TEL}</a>.</p>
      <InstallCard compact />
    </Solo>
  );
}
