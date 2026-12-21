// Gregg signed in as admin (Dec 21): his admin page and every company portal, opened as admin, with a picker at the top.
import { LiveFrame } from './frame.jsx';
import { Icon } from './ui.jsx';
import { TestBanner } from './auth.jsx';

export function AdminSwitch({ admin, value }) {
  const go = (e) => { const v = e.target.value; location.hash = v === 'admin' ? '#/admin' : `#/open/${encodeURIComponent(v)}`; };
  return (
    <label className="live-sw">
      <span className="sr">Open</span>
      <select value={value} onChange={go} aria-label="Open the admin page or a company portal">
        <option value="admin">Admin Page</option>
        {admin.portals.map((p) => <option key={p.job} value={p.job}>{p.company}</option>)}
      </select>
    </label>
  );
}

export function AdminHome({ me, signOut }) {
  return (
    <div className="menu">
      <div className="live-bar"><span className="live-back live-logo"><img src="/app/icons/icon-64.png" alt="" width="28" height="28" /></span>
        <b className="live-t">Novak Admin</b><span className="live-act" /></div>
      <TestBanner on={me.test} />
      <main className="menu-in">
        <section className="card">
          <p className="kicker">Signed In as Admin</p>
          <div className="cos">
            <div className="co-row"><div><b>Admin Page</b><div className="faint">Activity, company codes, passwords and links</div></div>
              <a className="btn small" href="#/admin">Open</a></div>
            {me.admin.portals.map((p) => (
              <div className="co-row" key={p.job}><div><b>{p.company}</b><div className="faint">Company portal, as admin</div></div>
                <a className="btn small ghost" href={`#/open/${encodeURIComponent(p.job)}`}>Open</a></div>
            ))}
          </div>
          <div className="stack-btns"><button className="btn ghost" type="button" onClick={signOut}>Sign Out</button></div>
        </section>
      </main>
    </div>
  );
}

// the admin page or one portal, full screen, with the picker in the top bar
export function AdminFrame({ me, which }) {
  const p = which === 'admin' ? null : me.admin.portals.find((x) => x.job === which);
  if (which !== 'admin' && !p) { location.hash = '#/'; return null; }
  return <LiveFrame src={p ? p.url : me.admin.page} title={p ? p.company : 'Admin Page'} kind={p ? 'portal' : 'admin'}
    switcher={<AdminSwitch admin={me.admin} value={p ? p.job : 'admin'} />} />;
}

// for someone signed in both ways: the admin card in Menu
export function AdminCard({ me }) {
  if (!me.admin) return null;
  return (
    <section className="card">
      <p className="kicker">Novak Admin</p>
      <div className="cos">
        <div className="co-row"><div><b>Admin Page</b></div><a className="btn small" href="#/admin">Open</a></div>
        {me.admin.portals.map((p) => (
          <div className="co-row" key={p.job}><div><b>{p.company}</b><div className="faint">As admin</div></div>
            <a className="btn small ghost" href={`#/open/${encodeURIComponent(p.job)}`}><Icon n="open" size={16} />Open</a></div>
        ))}
      </div>
    </section>
  );
}
