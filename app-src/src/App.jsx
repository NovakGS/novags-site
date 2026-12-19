// The Novak app: who's signed in, which screen the address (#/...) asks for, and the frame around it.
import { useCallback, useEffect, useState } from 'react';
import { get, post } from './api.js';
import { Icon, Loading } from './ui.jsx';
import { SignIn, Join, ChooseCompany, PasskeyOffer, DevBanner } from './auth.jsx';
import { GetApp } from './install.jsx';
import { Home, Properties, Property, Projects, Project, RequestView, Files, Team, Account, Listings, Listing, Pilots } from './screens.jsx';
import { RequestForm } from './request.jsx';

// #/projects/12?f=all -> { parts: ['projects', '12'], query }
function readHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [p, q] = h.split('?');
  return { parts: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q || '') };
}
function useHash() {
  const [r, set] = useState(readHash);
  useEffect(() => {
    const f = () => { set(readHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}

const T = { home: ['', 'Home', 'home'], properties: ['properties', 'Properties', 'props'], projects: ['projects', 'Projects', 'projects'], files: ['files', 'Files', 'files'],
  listings: ['listings', 'Listings', 'share'], request: ['request', 'Request', 'plus'] };
// the bottom bar has room for five: a company with listings gets a Listings tab; one with listings only (a realtor with
// no full portal) doesn't get Properties or Projects in the bar
function tabsFor(f) {
  if (f && f.listings && !f.properties && !f.projects) return [T.home, T.listings, T.files, T.request];
  if (f && f.listings) return [T.home, T.properties, T.listings, T.projects, T.request];
  return [T.home, T.properties, T.projects, T.files, T.request];
}

function Frame({ me, info, tab, children }) {
  const can = me.company && (me.company.role === 'owner' || me.company.role === 'admin');
  const f = me.features || {};
  const side = [T.home, T.properties, ...(f.listings ? [T.listings] : []), T.projects, T.files];
  const tabs = tabsFor(f);
  return (<>
    <DevBanner info={info} />
    <header className="hd"><div className="hd-in">
      <a href="#/" aria-label="Home"><img src="/logo-light-v2.png" alt="Novak Geospatial Solutions" width="571" height="262" /></a>
      <div className="co"><b>{me.company.name}</b><span>{me.company.roleName}</span></div>
      <div className="me"><a className="pill" href="#/account" aria-label="Account"><Icon n="user" size={18} /><span className="hide-sm">{me.user.first}</span></a></div>
    </div></header>
    <div className="wrap">
      <nav className="side" aria-label="Main">
        {side.map(([k, label, ic]) => <a key={k} className={tab === k ? 'on' : ''} href={`#/${k}`}><Icon n={ic} />{label}</a>)}
        {can ? <a className={tab === 'team' ? 'on' : ''} href="#/team"><Icon n="team" />Team &amp; Access</a> : null}
        <a className={tab === 'account' ? 'on' : ''} href="#/account"><Icon n="user" />Account</a>
        <a className="req" href="#/request"><Icon n="plus" />Request New Project</a>
      </nav>
      <main>{children}<p className="foot">Novak Geospatial Solutions™, a BUCK2NINETY LLC company · <a href="tel:+16088200224">(608) 820-0224</a></p></main>
    </div>
    <nav className="tabs" aria-label="Main">
      {tabs.map(([k, label, ic]) => <a key={k} className={`${tab === k ? 'on' : ''}${k === 'request' ? ' req' : ''}`} href={`#/${k}`}><Icon n={ic} /><span>{label}</span></a>)}
    </nav>
  </>);
}

export default function App() {
  const { parts, query } = useHash();
  const [info, setInfo] = useState(null);
  const [me, setMe] = useState(undefined);   // undefined: still checking; null: signed out
  const refresh = useCallback(() => get('me').then(setMe, (e) => setMe(e.status === 401 ? null : { error: e.message })), []);
  useEffect(() => { get('info').then(setInfo, () => setInfo({})); refresh(); }, [refresh]);
  const signOut = async () => { try { await post('signout'); } catch {} setMe(null); location.hash = '#/'; };
  const [a, b] = parts;

  if (a === 'get') return <GetApp />;
  if (a === 'join' && b) return <Join info={info} token={b} onDone={() => { location.hash = '#/'; refresh(); }} />;
  if (me === undefined || !info) return <div className="solo"><Loading /></div>;
  if (me && me.error) return <div className="solo"><div className="card"><p className="err">{me.error}</p><button className="btn" onClick={refresh}>Try again</button></div></div>;
  if (!me) return <SignIn info={info} onDone={refresh} />;
  if (!me.company) return <ChooseCompany info={info} me={me} onDone={refresh} onSignOut={signOut} />;

  let screen, tab = a || '';
  switch (a || '') {
    case '': screen = <Home me={me} />; break;
    case 'join': screen = <Home me={me} />; tab = ''; break;
    case 'properties': screen = b ? <Property pid={b} key={b} /> : <Properties />; break;
    case 'projects': screen = b ? <Project pid={b} key={b} /> : <Projects query={query} />; break;
    case 'requests': screen = <RequestView rid={b} key={b} sent={query.get('sent') === '1'} />; tab = 'projects'; break;
    case 'request': screen = <RequestForm query={query} />; break;
    case 'files': screen = <Files query={query} />; break;
    case 'team': screen = <Team me={me} />; break;
    case 'listings': screen = b ? <Listing lid={b} key={b} /> : <Listings />; break;
    case 'pilots': screen = <Pilots />; tab = 'account'; break;
    case 'account': screen = <Account me={me} refresh={refresh} signOut={signOut} />; break;
    default: screen = <div className="card"><h1>Not found</h1><p className="muted" style={{ marginTop: 8 }}><a href="#/">Go home</a></p></div>;
  }
  return (<Frame me={me} info={info} tab={tab}>{screen}<PasskeyOffer me={me} onChange={refresh} /></Frame>);
}
