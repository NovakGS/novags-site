// The app's own screens. Everything they show comes from the agent's live company portal: its name, its sections, and
// the listing cards it shows this agent (the same fields, in the same words). Tapping into a section or a listing opens
// the live page itself (frame.jsx).
import { useState } from 'react';
import { Icon } from './ui.jsx';
import { ShareSheet } from './share.jsx';
import { InstallCard, installed } from './install.jsx';

export const SECTIONS = [
  ['how', 'How It Works', 'steps'], ['pricing', 'Pricing', 'price'], ['get', 'What You Get', 'gift'],
  ['listings', 'Listings', 'props'], ['request', 'Request', 'request'],
];

// one listing, as the portal's Listings section shows it, plus the app's ways to use it
export function ListingCard({ l, onShare }) {
  return (
    <article className="lcard">
      <a className="lcard-img" href={`#/listing/${l.id}`} style={l.img ? { backgroundImage: `url("${l.img}")` } : undefined} aria-label={`Open the ${l.name} listing page`} />
      <div className="lcard-bd">
        <div className="lcard-h"><h3>{l.name}</h3>{l.status ? <span className="chip done"><i className="dot" />{l.status}</span> : null}</div>
        {l.agent ? <p className="sm"><b>Listing Agent:</b> {l.agent}</p> : null}
        <p className="sm muted">{[l.where, l.ac, l.pkg].filter(Boolean).join(' · ')}</p>
        {l.flown || l.note ? <p className="faint sm">{[l.flown, l.note].filter(Boolean).join('. ')}{l.note ? '.' : ''}</p> : null}
        <div className="lcard-act">
          <a className="btn small" href={`#/listing/${l.id}`}><Icon n="open" size={16} />Open Listing Page</a>
          <a className="btn small ghost" href={`#/listing/${l.id}/onsite`}><Icon n="pin" size={16} />On Site</a>
          <a className="btn small ghost" href={`#/listing/${l.id}/downloads`}><Icon n="download" size={16} />Downloads</a>
          <button className="btn small accent" type="button" onClick={() => onShare(l)}><Icon n="share" size={16} />Share with a Buyer</button>
        </div>
      </div>
    </article>
  );
}

function ListingList({ me }) {
  const [sharing, setSharing] = useState(null);
  if (!me.listings.length) return <div className="empty">Your next listing will appear here once its Land Package is delivered.</div>;
  return (<>
    <div className="lcards">{me.listings.map((l) => <ListingCard key={l.id} l={l} onShare={setSharing} />)}</div>
    {sharing ? <ShareSheet l={sharing} close={() => setSharing(null)} /> : null}
  </>);
}

export function Home({ me }) {
  return (<>
    <section className="card welcome">
      <p className="kicker">Company Portal</p>
      <h1>Welcome, {me.agent.first}</h1>
      <p className="muted">{me.portal.company}{me.agent.admin ? ' · Agency Admin' : ''}</p>
      <div className="secs">
        {SECTIONS.map(([k, label, ic]) => (
          <a key={k} className={`sec${k === 'request' ? ' req' : ''}`} href={`#/portal/${k}`}><Icon n={ic} /><span>{label}</span></a>
        ))}
      </div>
    </section>
    <section className="stack">
      <div className="sh"><h2>Your Listing Pages</h2><a className="faint" href="#/listings">{me.listings.length} {me.listings.length === 1 ? 'listing' : 'listings'}</a></div>
      <ListingList me={me} />
    </section>
    <section className="card soon">
      <div className="soon-h"><Icon n="drone" /><h2>Pilot Network</h2><span className="chip gray">Coming Later</span></div>
      <p className="muted sm">A place for out-of-area drone operators to sign up and for Novak to track the captures they fly.</p>
    </section>
    {installed() ? null : <InstallCard compact />}
  </>);
}

export function Listings({ me }) {
  return (<>
    <section className="card">
      <p className="kicker">UC Listing Pages</p>
      <h1>Your Listing Pages</h1>
      <p className="muted">Every Land Package delivered for {me.portal.company} that your portal shows you, each with its customer-facing listing page. Share one with a buyer, open its downloads, or open the map on site to see where you’re standing.</p>
    </section>
    <ListingList me={me} />
  </>);
}

export function Account({ me, signOut }) {
  return (<>
    <section className="card">
      <p className="kicker">Account</p>
      <h1>{me.agent.name}</h1>
      <p className="muted">{me.agent.role} · {me.portal.company}</p>
      <p className="muted">{me.agent.phone}</p>
      <div className="stack-btns">
        <a className="btn ghost" href="#/portal/_passkey"><Icon n="face" size={18} />Face ID / Fingerprint</a>
        {me.agent.admin ? <a className="btn ghost" href="#/portal/_team"><Icon n="team" size={18} />Manage Team &amp; Listings</a> : null}
        <a className="btn ghost" href="#/get"><Icon n="phone" size={18} />Get the App</a>
        <button className="btn ghost" type="button" onClick={signOut}>Sign Out</button>
      </div>
    </section>
    <section className="card">
      <h2>Questions?</h2>
      <p className="muted">Call or text anytime.</p>
      <div className="stack-btns">
        <a className="btn ghost" href="sms:+16088200224">Text Novak|GS</a>
        <a className="btn ghost" href="tel:+16088200224">(608) 820-0224</a>
        <a className="btn ghost" href="mailto:info@novakgs.com">info@novakgs.com</a>
      </div>
    </section>
  </>);
}
