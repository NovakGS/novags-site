// The Novak app: who's signed in, which screen the address (#/...) asks for, and the frame around it.
//   #/                       Home: the portal's sections, the agent's listing pages, Pilot Network (coming later)
//   #/listings               Your Listing Pages
//   #/portal/<section>       the live company portal, opened at How It Works, Pricing, What You Get, Listings or Request
//   #/portal/_passkey|_team  the portal's own Face ID / fingerprint page and (agency admins) Manage Team & Listings
//   #/listing/<id>[/<tab>]   the live listing page, opened at a tab, or on the map at your location (onsite)
//   #/account, #/get
import { useCallback, useEffect, useState } from 'react';
import { get, post } from './api.js';
import { Icon, Loading } from './ui.jsx';
import { SignIn, TestBanner } from './auth.jsx';
import { GetApp } from './install.jsx';
import { Home, Listings, Account, SECTIONS } from './screens.jsx';
import { LiveFrame } from './frame.jsx';
import { ShareSheet } from './share.jsx';

function readHash() { return location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(decodeURIComponent); }
function useHash() {
  const [r, set] = useState(readHash);
  useEffect(() => {
    const f = () => { set(readHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}

const TABS = [['', 'Home', 'home'], ['listings', 'Listings', 'props'], ['portal/request', 'Request', 'request'], ['account', 'Account', 'user']];

function Frame({ me, tab, children }) {
  return (<>
    <TestBanner on={me.test} />
    <header className="hd"><div className="hd-in">
      <a href="#/" aria-label="Home"><img src="/logo-light-v2.png" alt="Novak Geospatial Solutions" width="571" height="262" /></a>
      <div className="co"><b>{me.portal.company}</b><span>Company Portal</span></div>
      <div className="me"><a className="pill" href="#/account" aria-label="Account"><Icon n="user" size={18} /><span className="hide-sm">{me.agent.first}</span></a></div>
    </div></header>
    <div className="wrap">
      <nav className="side" aria-label="Main">
        <a className={tab === '' ? 'on' : ''} href="#/"><Icon n="home" />Home</a>
        <a className={tab === 'listings' ? 'on' : ''} href="#/listings"><Icon n="props" />Your Listing Pages</a>
        {SECTIONS.filter(([k]) => k !== 'request' && k !== 'listings').map(([k, label, ic]) => <a key={k} href={`#/portal/${k}`}><Icon n={ic} />{label}</a>)}
        <a className={tab === 'account' ? 'on' : ''} href="#/account"><Icon n="user" />Account</a>
        <a className="req" href="#/portal/request"><Icon n="request" />Request</a>
      </nav>
      <main>{children}<p className="foot">Novak Geospatial Solutions™, a BUCK2NINETY LLC company · <a href="tel:+16088200224">(608) 820-0224</a></p></main>
    </div>
    <nav className="tabs" aria-label="Main">
      {TABS.map(([k, label, ic]) => <a key={k} className={`${tab === k ? 'on' : ''}${k === 'portal/request' ? ' req' : ''}`} href={`#/${k}`}><Icon n={ic} /><span>{label}</span></a>)}
    </nav>
  </>);
}

function ListingFrame({ me, id, part }) {
  const [sharing, setSharing] = useState(false);
  const l = me.listings.find((x) => x.id === id);
  if (!l) return <Frame me={me} tab="listings"><div className="card"><h1>Listing not found</h1><p className="muted">It isn’t one of the listing pages your portal shows you. <a href="#/listings">See your listing pages</a>.</p></div></Frame>;
  return (<>
    <LiveFrame src={l.href} title={l.name} kind="listing" part={part} onShare={() => setSharing(true)} />
    {sharing ? <ShareSheet l={l} close={() => setSharing(false)} /> : null}
  </>);
}

export default function App() {
  const parts = useHash();
  const [info, setInfo] = useState(null);
  const [me, setMe] = useState(undefined);   // undefined: still checking; null: signed out
  const refresh = useCallback(() => get('me').then(setMe, (e) => setMe(e.status === 401 ? null : { error: e.message })), []);
  useEffect(() => { get('info').then(setInfo, () => setInfo({})); refresh(); }, [refresh]);
  const signOut = async () => { try { await post('signout'); } catch {} setMe(null); location.hash = '#/'; };
  const [a, b, c] = parts;

  if (a === 'get') return <GetApp />;
  if (me === undefined || !info) return <div className="solo"><Loading /></div>;
  if (me && me.error) return <div className="solo"><div className="card"><p className="err">{me.error}</p><button className="btn" onClick={refresh}>Try Again</button></div></div>;
  if (!me) return <SignIn info={info} onDone={refresh} />;

  if (a === 'portal') {
    const page = b && b.startsWith('_') ? b : '';
    const sec = SECTIONS.find(([k]) => k === b);
    const title = page === '_passkey' ? 'Face ID / Fingerprint' : page === '_team' ? 'Manage Team & Listings' : sec ? sec[1] : 'Company Portal';
    return <LiveFrame src={`${me.portal.url}${page}`} title={title} kind="portal" part={page ? '' : (sec ? sec[0] : '')} />;
  }
  if (a === 'listing' && b) return <ListingFrame me={me} id={b} part={c || ''} />;

  let screen, tab = a || '';
  switch (a || '') {
    case '': screen = <Home me={me} />; break;
    case 'listings': screen = <Listings me={me} />; break;
    case 'account': screen = <Account me={me} signOut={signOut} />; break;
    default: screen = <div className="card"><h1>Not found</h1><p className="muted" style={{ marginTop: 8 }}><a href="#/">Go home</a></p></div>;
  }
  return <Frame me={me} tab={tab}>{screen}</Frame>;
}
