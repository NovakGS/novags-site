// The company screens: Home, Properties, Projects, Files, Team & Access, Account.
import { useState } from 'react';
import { get, post, canUsePasskeys, passkeyAdd, passkeyError } from './api.js';
import { OnSiteMap, ShareButtons } from './onsite.jsx';
import { Icon, StageChip, RequestChip, Progress, PropCard, ProjectRow, FileRow, Empty, Loading, Problem, useLoad, ago, day, when, acres, place } from './ui.jsx';

const Sec = ({ kicker, title, link, linkText, children, id }) => (
  <section className="card" id={id}>
    <div className="sec-hd"><div>{kicker ? <p className="kicker">{kicker}</p> : null}<h2>{title}</h2></div>{link ? <a href={link}>{linkText}</a> : null}</div>
    {children}
  </section>
);
const Back = ({ href, children }) => <p className="sm"><a href={href}>← {children}</a></p>;
function Screen({ load, children }) {
  if (load.error) return <Problem error={load.error} retry={load.reload} />;
  if (!load.data) return <Loading />;
  return children(load.data);
}

export function Home({ me }) {
  const load = useLoad(() => get('home'), []);
  const f = me.features || {};
  const listOnly = f.listings && !f.properties && !f.projects;   // a realtor with listings and no full portal
  return (<>
    <section className="card welcome">
      <div><p className="kicker">{me.company.name}</p><h1>Welcome back, {me.user.first}</h1>
        <p className="muted">{listOnly ? 'Your listings from Novak Geospatial Solutions, ready to share with buyers.' : 'Your properties, projects and files from Novak Geospatial Solutions, in one place.'}</p></div>
      <a className="btn accent" href="#/request"><Icon n="plus" size={18} /> Request New Project</a>
    </section>
    <Screen load={load}>{(h) => (<>
      {listOnly ? null : <div className="stats">
        <a className="stat" href="#/projects"><b>{h.counts.active}</b><span>Active projects</span></a>
        <a className="stat" href="#/projects?f=done"><b>{h.counts.completed}</b><span>Completed</span></a>
        <a className="stat" href="#/files"><b>{h.counts.recent}</b><span>New files (30 days)</span></a>
        <a className="stat" href="#/projects?f=requests"><b>{h.counts.open}</b><span>Open requests</span></a>
      </div>}
      {h.listings.length ? (
        <Sec kicker="Listings" title="Your Listings" link="#/listings" linkText="All listings">
          <div className="list">{h.listings.slice(0, 3).map((l) => <ListingRow key={l.id} l={l} />)}</div>
        </Sec>) : null}
      {h.properties.length || !listOnly ? <section>
        <div className="sec-hd"><div><p className="kicker">My Properties</p><h2>Properties</h2></div>{h.properties.length > 3 ? <a href="#/properties">See all</a> : null}</div>
        {h.properties.length ? <div className="grid three">{h.properties.slice(0, 3).map((p) => <PropCard key={p.id} p={p} />)}</div>
          : <Empty>Your properties show here once Novak adds them, or after your first request is accepted.</Empty>}
      </section> : null}
      <div className="two-col">
        {listOnly && !h.active.length ? null : <Sec kicker="In Progress" title="Active Projects" link="#/projects" linkText="All projects">
          {h.active.length ? <div className="list">{h.active.map((p) => <ProjectRow key={p.id} p={p} />)}</div> : <Empty>No projects in progress right now.</Empty>}
          {h.openRequests.length ? <p className="sm" style={{ marginTop: 12 }}><b>{h.openRequests.length}</b> request{h.openRequests.length > 1 ? 's' : ''} waiting on Novak’s review. <a href="#/projects?f=requests">See requests</a></p> : null}
        </Sec>}
        <Sec kicker="Recent Activity" title="What’s New">
          {h.activity.length ? <div className="list">{h.activity.map((a, i) => <div className="row" key={i}><span className="tx"><b>{a.text}</b><span className="faint">{when(a.when)}</span></span></div>)}</div>
            : <Empty>Updates from Novak show here.</Empty>}
        </Sec>
      </div>
      <Sec kicker="Deliverables" title="Recent Files" link="#/files" linkText="All files">
        {h.files.length ? <div className="list">{h.files.map((f) => <FileRow key={f.id} f={f} />)}</div> : <Empty>Files show here once Novak publishes them.</Empty>}
      </Sec>
    </>)}</Screen>
  </>);
}

export function Properties() {
  const load = useLoad(() => get('properties'), []);
  return (<>
    <section><p className="kicker">Property Library</p><h1>Properties</h1></section>
    <Screen load={load}>{(d) => (d.properties.length
      ? <div className="grid three">{d.properties.map((p) => <PropCard key={p.id} p={p} />)}</div>
      : <Empty>No properties yet. <a href="#/request">Request a project</a> for a new property.</Empty>)}</Screen>
  </>);
}

export function Property({ pid }) {
  const load = useLoad(() => get(`properties/${pid}`), [pid]);
  return (<>
    <Back href="#/properties">Properties</Back>
    <Screen load={load}>{({ property: p, projects, files }) => (<>
      {p.thumb ? <div className="hero" style={{ backgroundImage: `url("${p.thumb}")` }} role="img" aria-label={p.name} /> : null}
      <section className="card">
        <p className="kicker">Property</p><h1>{p.name}</h1>
        {p.summary ? <p className="muted" style={{ marginTop: 8 }}>{p.summary}</p> : null}
        <dl className="facts" style={{ marginTop: 14 }}>
          {place(p) ? <div><dt>Location</dt><dd>{place(p)}</dd></div> : null}
          {p.address ? <div><dt>Address</dt><dd>{p.address}</dd></div> : null}
          {p.acres ? <div><dt>Acreage</dt><dd>{acres(p.acres)}</dd></div> : null}
          <div><dt>Projects</dt><dd>{p.projects}</dd></div>
        </dl>
        <div className="inline" style={{ marginTop: 16 }}>
          {p.listing ? <a className="btn" href={p.listing} target="_blank" rel="noopener"><Icon n="map" size={18} /> Open Maps &amp; Media</a> : null}
          <a className="btn ghost" href={`#/request?property=${p.id}`}>Request a project here</a>
        </div>
        {p.listing ? <p className="faint" style={{ marginTop: 8 }}>Opens this property’s interactive maps, imagery, layers, measuring and downloads.</p> : null}
      </section>
      {p.lat && p.lon ? <Sec kicker="On Site" title="Where You Are"><OnSiteMap lat={p.lat} lon={p.lon} name={p.name} /></Sec> : null}
      <Sec kicker="History" title="Projects">
        {projects.length ? <div className="list">{projects.map((x) => <ProjectRow key={x.id} p={x} />)}</div> : <Empty>No projects on this property yet.</Empty>}
      </Sec>
      <Sec kicker="Deliverables" title="Files">
        {files.length ? <div className="list">{files.map((f) => <FileRow key={f.id} f={f} />)}</div> : <Empty>Files show here once Novak publishes them.</Empty>}
      </Sec>
    </>)}</Screen>
  </>);
}

export function Projects({ query }) {
  const f = query.get('f') || 'active';
  const load = useLoad(() => get('projects'), []);
  const tab = (k, label) => <a className={f === k ? 'on' : ''} href={`#/projects?f=${k}`}>{label}</a>;
  return (<>
    <section><p className="kicker">Project History</p><h1>Projects</h1></section>
    <div className="filters">{tab('active', 'Active')}{tab('done', 'Completed')}{tab('all', 'All')}{tab('requests', 'Requests')}</div>
    <Screen load={load}>{(d) => {
      if (f === 'requests') return (
        <Sec kicker="Requests" title="Your Requests" link="#/request" linkText="New request">
          <p className="faint" style={{ marginBottom: 8 }}>A request becomes a project once Novak reviews and accepts it.</p>
          {d.requests.length ? <div className="list">{d.requests.map((r) => (
            <a className="row" key={r.id} href={`#/requests/${r.id}`}><span className="tx"><b>{r.property}: {r.services.join(', ')}</b>
              <span className="faint">Sent {day(r.when)}{r.by ? ` by ${r.by}` : ''}{r.estimate ? ` · Estimate ${r.estimate}` : ''}</span></span>
              <span className="end"><RequestChip status={r.status} /></span></a>
          ))}</div> : <Empty>No requests yet.</Empty>}
        </Sec>
      );
      const list = d.projects.filter((p) => (f === 'active' ? !p.done : f === 'done' ? p.done : true));
      return <section className="card">{list.length ? <div className="list">{list.map((p) => <ProjectRow key={p.id} p={p} />)}</div>
        : <Empty>{f === 'active' ? 'No projects in progress right now.' : f === 'done' ? 'No completed projects yet.' : 'No projects yet.'}</Empty>}</section>;
    }}</Screen>
  </>);
}

export function Project({ pid }) {
  const load = useLoad(() => get(`projects/${pid}`), [pid]);
  return (<>
    <Back href="#/projects">Projects</Back>
    <Screen load={load}>{({ project: p, stages, updates, files }) => (<>
      <section className="card">
        <p className="kicker">Project</p><h1>{p.name}</h1>
        <div className="inline" style={{ marginTop: 10 }}><StageChip stage={p.stage} done={p.done} /></div>
        {p.description ? <p className="muted" style={{ marginTop: 12 }}>{p.description}</p> : null}
        <dl className="facts" style={{ marginTop: 14 }}>
          {p.property ? <div><dt>Property</dt><dd><a href={`#/properties/${p.propertyId}`}>{p.property}</a></dd></div> : null}
          {p.type ? <div><dt>Type</dt><dd>{p.type}</dd></div> : null}
          {p.requested ? <div><dt>Requested</dt><dd>{day(p.requested)}</dd></div> : null}
          {p.completed ? <div><dt>Completed</dt><dd>{day(p.completed)}</dd></div> : null}
        </dl>
      </section>
      <div className="two-col">
        <Sec kicker="Progress" title="Where It Stands"><Progress stages={stages} step={p.step} /></Sec>
        <Sec kicker="Updates" title="Project Updates">
          {updates.length ? <div className="list">{updates.map((u, i) => <div className="row" key={i}><span className="tx">{u.stage ? <StageChip stage={u.stage} /> : null}
            <span style={{ display: 'block', marginTop: 6, whiteSpace: 'pre-line' }}>{u.text}</span><span className="faint">{when(u.when)}</span></span></div>)}</div>
            : <Empty>No updates yet.</Empty>}
        </Sec>
      </div>
      <Sec kicker="Deliverables" title="Files">
        {files.length ? <div className="list">{files.map((f) => <FileRow key={f.id} f={f} />)}</div> : <Empty>Files show here once Novak publishes them.</Empty>}
      </Sec>
    </>)}</Screen>
  </>);
}

export function RequestView({ rid, sent }) {
  const load = useLoad(() => get(`requests/${rid}`), [rid]);
  return (<>
    <Back href="#/projects?f=requests">Requests</Back>
    {sent ? <p className="ok" role="status">Request sent. Novak will review it and follow up with a Scope of Work and Quote before anything is scheduled.</p> : null}
    <Screen load={load}>{({ request: r }) => (
      <section className="card">
        <p className="kicker">Project Request</p><h1>{r.property}</h1>
        <div className="inline" style={{ marginTop: 10 }}><RequestChip status={r.status} /><span className="faint">Sent {when(r.when)}{r.by ? ` by ${r.by}` : ''}</span></div>
        {r.note ? <p className="note" style={{ marginTop: 12 }}><b>From Novak:</b> {r.note}</p> : null}
        {r.lines.length ? <dl className="facts" style={{ marginTop: 14 }}>{r.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          : <p style={{ marginTop: 12, whiteSpace: 'pre-line' }}>{r.description}</p>}
        {r.estimate ? <p className="faint" style={{ marginTop: 12 }}>The estimate is before any discount already agreed on. Your final price comes on the Scope of Work and Quote.</p> : null}
        {r.projectId ? <p style={{ marginTop: 14 }}><a className="btn" href={`#/projects/${r.projectId}`}>Open the project</a></p> : null}
      </section>
    )}</Screen>
  </>);
}

export function Files({ query }) {
  const g = query.get('g') || '';
  const load = useLoad(() => get('files'), []);
  return (<>
    <section><p className="kicker">Deliverables Library</p><h1>Files</h1><p className="muted" style={{ marginTop: 6 }}>Every file Novak has delivered, kept as delivered.</p></section>
    <Screen load={load}>{(d) => {
      const groups = [...new Set(d.files.map((f) => f.group))];
      const list = g ? d.files.filter((f) => f.group === g) : d.files;
      return (<>
        {groups.length > 1 ? <div className="filters"><a className={!g ? 'on' : ''} href="#/files">All</a>{groups.map((x) => <a key={x} className={g === x ? 'on' : ''} href={`#/files?g=${encodeURIComponent(x)}`}>{x}</a>)}</div> : null}
        <section className="card">{list.length ? <div className="list">{list.map((f) => <FileRow key={f.id} f={f} />)}</div> : <Empty>Files show here once Novak publishes them.</Empty>}</section>
      </>);
    }}</Screen>
  </>);
}

export function Team({ me }) {
  const load = useLoad(() => get('team'), []);
  const [link, setLink] = useState(''), [msg, setMsg] = useState(''), [error, setError] = useState('');
  const [inv, setInv] = useState({ role: 'member', label: '', days: 14, uses: 1 });
  const act = async (body, done) => {
    setError(''); setMsg('');
    try { const r = await post('team', body); if (done) done(r); load.reload(); } catch (x) { setError(x.message); }
  };
  const share = async () => {
    const text = `Join ${me.company.name} in the Novak Geospatial Solutions app: ${link}`;
    if (navigator.share) { try { await navigator.share({ title: 'Novak app invite', text, url: link }); return; } catch { return; } }
    try { await navigator.clipboard.writeText(link); setMsg('Link copied.'); } catch { setMsg('Press and hold the link to copy it.'); }
  };
  return (<>
    <section><p className="kicker">Team &amp; Access</p><h1>People at {me.company.name}</h1></section>
    {error ? <p className="err" role="alert">{error}</p> : null}
    {msg ? <p className="ok" role="status">{msg}</p> : null}
    <Screen load={load}>{(d) => (<>
      <section className="card"><div className="list">{d.members.map((m) => (
        <div className="row" key={m.id}><span className="tx"><b>{m.name}{m.me ? ' (you)' : ''}</b><span className="faint">{m.roleName} · {m.phone}</span>
          <span className="faint">{m.lastSeen ? `Last seen ${ago(m.lastSeen)}` : 'Not signed in yet'}</span></span>
          <span className="end">{m.canChange ? <button className={`btn small${m.on ? ' ghost' : ''}`} onClick={() => act({ act: 'member', id: m.id, status: m.on ? 'off' : 'on' })}>{m.on ? 'Turn off' : 'Turn on'}</button>
            : <span className={`chip${m.on ? '' : ' gray'}`}>{m.on ? 'On' : 'Off'}</span>}</span></div>
      ))}</div></section>
      <section className="card">
        <p className="kicker">Invite Links</p><h2 style={{ marginBottom: 8 }}>Invite someone</h2>
        <p className="muted sm" style={{ marginBottom: 12 }}>Anyone with a link can join {me.company.name} after confirming their cell with a code. Links expire, can be limited to a number of uses, and can be turned off.</p>
        {link ? (<div className="f" style={{ marginBottom: 14 }}><code className="link">{link}</code><p className="faint">This link shows only once. Send it now.</p>
          <button className="btn" type="button" onClick={share}><Icon n="share" size={18} /> Send the Link</button></div>) : null}
        <form className="f" onSubmit={(e) => { e.preventDefault(); act({ act: 'invite', ...inv }, (r) => setLink(r.link)); }}>
          <div className="two">
            <label className="l">Role<select value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value })}><option value="member">Standard User</option>{d.canInviteAdmin ? <option value="admin">Company Administrator</option> : null}</select></label>
            <label className="l">Label (for you)<input type="text" placeholder="For example: Field team" value={inv.label} onChange={(e) => setInv({ ...inv, label: e.target.value })} /></label>
            <label className="l">Expires after<select value={inv.days} onChange={(e) => setInv({ ...inv, days: Number(e.target.value) })}><option value={1}>1 day</option><option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option></select></label>
            <label className="l">Uses<select value={inv.uses} onChange={(e) => setInv({ ...inv, uses: Number(e.target.value) })}><option value={1}>1 person</option><option value={5}>5 people</option><option value={0}>No limit</option></select></label>
          </div>
          <button className="btn" type="submit">Make invite link</button>
        </form>
        {d.invites.length ? (<><h3 style={{ marginTop: 18 }}>Open links</h3><div className="list">{d.invites.map((i) => (
          <div className="row" key={i.id}><span className="tx"><b>{i.label || i.roleName}</b><span className="faint">{i.roleName} · {i.uses}{i.maxUses ? ` of ${i.maxUses}` : ''} used · expires {day(i.expires) || 'never'}</span></span>
            <span className="end"><button className="btn small ghost" onClick={() => act({ act: 'revoke', id: i.id })}>Turn off</button></span></div>
        ))}</div></>) : null}
      </section>
    </>)}</Screen>
  </>);
}

export function Account({ me, refresh, signOut }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [can, setCan] = useState(null);
  if (can === null) canUsePasskeys().then(setCan);
  const add = async () => { setBusy(true); setError(''); try { await passkeyAdd(); refresh(); } catch (x) { setError(passkeyError(x)); } setBusy(false); };
  const remove = async (kid) => { setError(''); try { await post('pk', { step: 'remove', id: kid }); refresh(); } catch (x) { setError(x.message); } };
  const everywhere = async () => { await post('signout-all'); signOut(true); };
  return (<>
    <section><p className="kicker">Account</p><h1>{me.user.first} {me.user.last}</h1><p className="muted">{me.user.phone}{me.user.email ? ` · ${me.user.email}` : ''}</p></section>
    {me.companies.length > 1 ? (
      <section className="card"><h2 style={{ marginBottom: 10 }}>Company</h2><div className="list">{me.companies.map((c) => (
        <div className="row" key={c.id}><span className="tx"><b>{c.name}</b><span className="faint">{c.roleName}</span></span>
          <span className="end">{me.company && me.company.id === c.id ? <span className="chip">Open</span>
            : <button className="btn small ghost" onClick={async () => { await post('company', { id: c.id }); refresh(); location.hash = '#/'; }}>Switch</button>}</span></div>
      ))}</div></section>) : null}
    <section className="card">
      <h2 style={{ marginBottom: 6 }}>Face ID / Fingerprint</h2>
      <p className="muted sm">Sign in with your face, fingerprint, or device PIN instead of a texted code. It stays on your phone and is never sent to Novak.</p>
      {error ? <p className="err" role="alert" style={{ marginTop: 8 }}>{error}</p> : null}
      {me.passkeys.length ? <div className="list" style={{ marginTop: 10 }}>{me.passkeys.map((k) => (
        <div className="row" key={k.id}><span className="tx"><b>{k.device}</b><span className="faint">{k.lastUsed ? `Last used ${when(k.lastUsed)}` : `Added ${when(k.created)}`}</span></span>
          <span className="end"><button className="btn small ghost" onClick={() => remove(k.id)}>Remove</button></span></div>
      ))}</div> : null}
      {can && !me.pkHere ? <button className="btn" style={{ marginTop: 12 }} onClick={add} disabled={busy}><Icon n="face" size={18} /> {me.passkeys.length ? 'Add This Device' : 'Set Up Face ID or Fingerprint'}</button> : null}
      {can === false ? <p className="faint" style={{ marginTop: 10 }}>This browser can’t use Face ID or fingerprint. Keep signing in with a texted code.</p> : null}
    </section>
    <section className="card"><div className="inline">
      <a className="btn ghost" href="#/get">Get the App</a>
      <a className="btn ghost" href="#/pilots">Pilot Network</a>
      <button className="btn ghost" onClick={() => signOut(false)}>Sign out</button>
      <button className="btn ghost" onClick={everywhere}>Sign out on every device</button>
    </div><p className="faint" style={{ marginTop: 10 }}>Questions? Call or text <a href="tel:+16088200224">(608) 820-0224</a>.</p></section>
  </>);
}

const ListingRow = ({ l }) => (
  <a className="row" href={`#/listings/${l.id}`}>
    <span className="ic thumb" style={l.thumb ? { backgroundImage: `url("${l.thumb}")` } : undefined}>{l.thumb ? '' : 'LIST'}</span>
    <span className="tx"><b>{l.name}</b><span className="faint">{[l.place, l.acres].filter(Boolean).join(' · ')}</span></span>
    <span className="end"><span className={`chip${l.status === 'Sold' ? ' gray' : l.status === 'Active' ? ' done' : ''}`}>{l.status}</span></span>
  </a>
);

function ListingCard({ l }) {
  return (
    <section className="card listing">
      {l.thumb ? <a className="hero" href={`#/listings/${l.id}`} style={{ backgroundImage: `url("${l.thumb}")` }} aria-label={l.name} /> : null}
      <div className="sec-hd" style={{ marginTop: l.thumb ? 12 : 0 }}><div><p className="kicker">{l.status}</p><h2><a href={`#/listings/${l.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{l.name}</a></h2>
        <p className="faint">{[l.place, l.acres, l.agent ? `Listed by ${l.agent}` : ''].filter(Boolean).join(' · ')}</p></div></div>
      <div className="inline" style={{ marginBottom: 10 }}>{l.open ? <a className="btn small" href={l.open} target="_blank" rel="noopener"><Icon n="open" size={16} /> Open Listing</a> : null}</div>
      {l.share ? <ShareButtons l={l} /> : null}
    </section>
  );
}

export function Listings() {
  const load = useLoad(() => get('listings'), []);
  return (<>
    <section><p className="kicker">Listings</p><h1>Your Listings</h1><p className="muted" style={{ marginTop: 6 }}>Open a listing, or send it to a buyer by text, your phone’s share menu, or a QR code. Buyers don’t need an account.</p></section>
    <Screen load={load}>{(d) => (d.listings.length ? d.listings.map((l) => <ListingCard key={l.id} l={l} />)
      : <Empty>Your listings show here once Novak adds them.</Empty>)}</Screen>
  </>);
}

export function Listing({ lid }) {
  const load = useLoad(() => get(`listings/${lid}`), [lid]);
  return (<>
    <Back href="#/listings">Listings</Back>
    <Screen load={load}>{({ listing: l }) => (<>
      <ListingCard l={l} />
      {l.note ? <section className="card"><p className="muted">{l.note}</p></section> : null}
      {l.lat && l.lon ? <Sec kicker="On Site" title="Where You Are"><OnSiteMap lat={l.lat} lon={l.lon} name={l.name} /></Sec> : null}
    </>)}</Screen>
  </>);
}

export function Pilots() {
  return (<>
    <section><p className="kicker">Coming Later</p><h1>Pilot Network</h1></section>
    <section className="card"><p className="muted">This is where drone operators outside the Madison area will sign up, and where Novak will keep track of who can fly where for data capture. It isn’t open yet.</p></section>
  </>);
}
