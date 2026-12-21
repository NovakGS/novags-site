// Add Company (Gregg, Dec 21: "a single phone number can register to multiple portals"): a signed-in person types another
// company's code once, confirms it with a texted code to the same cell, and joins that company portal. The switcher at the
// top of the app (CompanySwitch) then moves between their companies with no new code.
import { useState } from 'react';
import { post } from './api.js';
import { Solo, CodeStep } from './auth.jsx';

export function AddCompany({ info, me, onDone }) {
  const [company, setCompany] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(null);
  const done = async () => { await onDone(); location.hash = '#/'; };
  if (sent) return <CodeStep info={info} sent={sent} onDone={done} onBack={() => setSent(null)} kicker="Add a Company" backText="Go back and send a new code" />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setSent(await post('addcompany', { company })); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return (
    <Solo info={info}>
      <div><p className="kicker">Add a Company</p><h1>Join Another Company Portal</h1></div>
      <p className="muted">Enter the company code you were given. We’ll text a 6-digit code to {me.agent.phone} to confirm it’s you.</p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      <form className="f" onSubmit={submit}>
        <label className="l">Company code<input type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} required autoFocus
          value={company} onChange={(e) => setCompany(e.target.value)} /></label>
        <button className="btn big" type="submit" disabled={busy}>Text Me a Code</button>
      </form>
      <p className="faint"><a href="#/menu">Cancel</a></p>
    </Solo>
  );
}

// the company name at the top of the app, as a picker when this cell belongs to more than one company
export function CompanySwitch({ me, onSwitched }) {
  const [busy, setBusy] = useState(false);
  const list = me.portals || [];
  if (list.length < 2) return null;
  const change = async (e) => {
    const job = e.target.value;
    if (job === me.portal.job) return;
    setBusy(true);
    try { await post('switch', { job }); location.hash = '#/'; await onSwitched(); } catch (x) { alert(x.message); }
    setBusy(false);
  };
  return (
    <label className="live-sw">
      <span className="sr">Company</span>
      <select value={me.portal.job} onChange={change} disabled={busy} aria-label="Switch company">
        {list.map((p) => <option key={p.job} value={p.job}>{p.company}</option>)}
      </select>
    </label>
  );
}
