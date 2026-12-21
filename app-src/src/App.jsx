// The Novak app: who's signed in, which screen the address (#/...) asks for, and the frame around it.
//   #/                       the live company portal itself (the app opens here)
//   #/menu                   Menu: your listing pages (share, on site, downloads), account, Pilot Network, Get the App
//   #/portal/<section>       the live company portal, opened at How It Works, Pricing, What You Get, Listings or Request
//   #/portal/_passkey|_team  the portal's own Face ID / fingerprint page and (agency admins) Manage Team & Listings
//   #/listing/<id>[/<tab>]   the live listing page, opened at a tab, or on the map at your location (onsite)
//   #/add                    Add a Company: join another company portal with its company code
//   #/admin, #/open/<job>    Gregg signed in as admin: his admin page, or a company portal as admin (#/admin asks
//                            for the admin password first when the admin sign-in has run out)
//   #/get
import { useCallback, useEffect, useState } from 'react';
import { get, post } from './api.js';
import { Loading } from './ui.jsx';
import { SignIn, AdminSignIn } from './auth.jsx';
import { GetApp } from './install.jsx';
import { Menu, SECTIONS } from './screens.jsx';
import { LiveFrame } from './frame.jsx';
import { ShareSheet } from './share.jsx';
import { AddCompany, CompanySwitch } from './company.jsx';
import { AdminHome, AdminFrame } from './admin.jsx';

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

function ListingFrame({ me, id, part }) {
  const [sharing, setSharing] = useState(false);
  const l = me.listings.find((x) => x.id === id);
  if (!l) return <div className="solo"><div className="card"><h1>Listing not found</h1><p className="muted">It isn’t one of the listing pages your portal shows you. <a href="#/menu">See your listing pages</a>.</p></div></div>;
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
  // the Admin Page row in Menu, once the 24-hour admin sign-in has run out: the admin password again (Gregg, Dec 21)
  if (a === 'admin' && !me.admin) return <AdminSignIn info={info} onDone={refresh} onBack={() => { location.hash = '#/menu'; }} backText="Back to Menu" />;
  if (me.admin && a === 'admin') return <AdminFrame me={me} which="admin" />;
  if (me.admin && a === 'open' && b) return <AdminFrame me={me} which={b} />;
  if (!me.agent) return <AdminHome me={me} signOut={signOut} />;   // signed in as admin only
  if (a === 'add') return <AddCompany info={info} me={me} onDone={refresh} />;

  // the app opens on the company portal itself (Gregg, Dec 18: "it's a duplication of efforts...we don't need the first page")
  if (!a || a === 'portal') {
    const page = b && b.startsWith('_') ? b : '';
    const sec = SECTIONS.find(([k]) => k === b);
    const title = page === '_passkey' ? 'Face ID / Fingerprint' : page === '_team' ? 'Manage Team & Listings' : 'Company Portal';
    return <LiveFrame src={`${me.portal.url}${page}`} title={title} kind="portal" part={page ? '' : (sec ? sec[0] : '')} home={!page} onSignOut={signOut}
      switcher={page ? null : <CompanySwitch me={me} onSwitched={refresh} />} />;
  }
  if (a === 'listing' && b) return <ListingFrame me={me} id={b} part={c || ''} />;
  return <Menu me={me} signOut={signOut} onSwitched={refresh} />;
}
