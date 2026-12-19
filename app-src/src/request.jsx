// Request a new project: the same Step 1 "Requested Land Package/Service" form as the company portal, with the same
// Land Packages and prices (sent by the server), for one of your properties or a new one.
import { useMemo, useState } from 'react';
import { get, post } from './api.js';
import { Icon, Loading, Problem, useLoad } from './ui.jsx';

const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rate = (o) => `${usd(o.base)} + $${o.rate.toFixed(2)}/acre`;

export function RequestForm({ query }) {
  const load = useLoad(() => get('request'), []);
  if (load.error) return <Problem error={load.error} retry={load.reload} />;
  if (!load.data) return <Loading />;
  return <Form m={load.data} startProperty={query.get('property') || ''} />;
}

function Form({ m, startProperty }) {
  const [f, setF] = useState({
    propertyId: m.properties.some((p) => String(p.id) === startProperty) ? startProperty : (m.properties.length ? '' : 'new'),
    package: '', addOn3d: false, skipSee: false, noGroundPhotos: false,
    name: m.you.name, email: m.you.email, address: '', parcel: '', lat: '', lng: '', acres: '', listPrice: '', listDate: '',
    listStatus: '', propertyType: '', propertyTypeOther: '', notes: '', landowner: '', notifyBeforeVisits: false, accessNotes: '', notesNA: false,
  });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [gps, setGps] = useState('');
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const existing = m.properties.find((p) => String(p.id) === f.propertyId);
  const pk = m.packages.find((p) => p.key === f.package);
  const ac = Number(String(f.acres || (existing && existing.acres) || '').replace(/,/g, '')) || 0;
  const price = (o) => Math.round(o.base + o.rate * ac);

  const est = useMemo(() => {
    if (!pk || !ac) return null;
    const lines = [[`‘${pk.name}’ Land Package: ${pk.full}`, usd(price(pk))]];
    let tot = price(pk);
    if (pk.key === 'exp') lines.push(['3D Interactive Parcel Map', 'Included']);
    else if (f.addOn3d) { tot += price(m.add3d); lines.push(['3D Interactive Parcel Map', `+${usd(price(m.add3d))}`]); }
    if (f.skipSee && pk.key !== 'see') { const s = Math.round(price(m.packages[0]) * 0.75); tot -= s; lines.push(['Leave out ‘See’ Land Package', `−${usd(s)}`]); }
    if (f.noGroundPhotos && !f.skipSee) { tot -= m.noGround; lines.push(['No ground-level photos', `−${usd(m.noGround)}`]); }
    return { lines, tot };
  }, [pk, ac, f.addOn3d, f.skipSee, f.noGroundPhotos]);   // eslint-disable-line react-hooks/exhaustive-deps

  const here = () => {
    if (!navigator.geolocation) { setGps('This phone can’t share its location.'); return; }
    setGps('Finding where you are…');
    navigator.geolocation.getCurrentPosition(
      (p) => { set('lat', p.coords.latitude.toFixed(6)); set('lng', p.coords.longitude.toFixed(6)); setGps(`Pin set where you’re standing (within about ${Math.round(p.coords.accuracy)} m).`); },
      () => setGps('Location is off or was declined. Type the address or parcel number instead.'),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };

  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (!f.propertyId) { setError('Choose one of your properties, or a new property.'); return; }
    if (!f.package) { setError('Please pick a Land Package.'); return; }
    setBusy(true);
    try {
      const r = await post('request', { ...f, propertyId: f.propertyId === 'new' ? '' : f.propertyId });
      location.hash = `#/requests/${r.id}?sent=1`;
    } catch (x) { setError(x.message); setBusy(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  };

  const chip = (k, v) => (
    <label key={v} className={`chipbtn${f[k] === v ? ' on' : ''}`}><input type="radio" name={k} value={v} checked={f[k] === v} onChange={() => set(k, v)} />{v}</label>
  );

  return (<>
    <section><p className="kicker">Step 1</p><h1>Requested Land Package/Service</h1>
      <p className="muted" style={{ marginTop: 6 }}>Pick the Land Package and fill in what you know about the property. Prices update as you go.</p></section>
    {error ? <p className="err" role="alert">{error}</p> : null}
    <form className="f" onSubmit={submit} noValidate>
      <section className="card f">
        <h2>Property</h2>
        <label className="l">Which property?
          <select value={f.propertyId} onChange={(e) => set('propertyId', e.target.value)}>
            {m.properties.length ? <option value="" disabled>Choose a property</option> : null}
            {m.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="new">A new property</option>
          </select></label>
        {f.propertyId === 'new' ? (<>
          <p className="faint">Give at least one: the address or location, the parcel number, or a pin where you’re standing.</p>
          <div className="two">
            <label className="l">Address or location<input type="text" placeholder="Street address, or road and town" value={f.address} onChange={(e) => set('address', e.target.value)} /></label>
            <label className="l">Parcel number<input type="text" value={f.parcel} onChange={(e) => set('parcel', e.target.value)} /></label>
          </div>
          <div className="gps"><button type="button" className="btn ghost" onClick={here}><Icon n="pin" size={18} /> Use where I’m standing</button>
            {f.lat ? <button type="button" className="linkbtn" onClick={() => { set('lat', ''); set('lng', ''); setGps(''); }}>Clear the pin</button> : null}
            {gps ? <p className="faint" role="status">{gps}</p> : null}</div>
        </>) : existing ? <p className="faint">{[existing.address, existing.acres ? `${existing.acres} acres` : ''].filter(Boolean).join(' · ') || 'Novak has this property on file.'}</p> : null}
        <div className="two">
          <label className="l">Total acres<input type="text" inputMode="decimal" placeholder={existing && existing.acres ? String(existing.acres) : 'e.g. 80'} value={f.acres} onChange={(e) => set('acres', e.target.value)} /></label>
          <label className="l">Approximate listing price<input type="text" inputMode="numeric" placeholder="$" value={f.listPrice} onChange={(e) => set('listPrice', e.target.value)} /></label>
          <label className="l">Target listing date<input type="date" value={f.listDate} onChange={(e) => set('listDate', e.target.value)} /></label>
        </div>
        <div className="l">Current listing status<div className="chipbtns">{m.choices.listStatus.map((v) => chip('listStatus', v))}</div></div>
        <div className="l">Property type<div className="chipbtns">{m.choices.propertyType.map((v) => chip('propertyType', v))}</div></div>
        {f.propertyType === 'Other' ? <input type="text" placeholder="Describe the property type" value={f.propertyTypeOther} onChange={(e) => set('propertyTypeOther', e.target.value)} /> : null}
      </section>

      <section className="card f">
        <h2>Land Package</h2>
        <a className="pdf" href={m.comparisonPdf} target="_blank" rel="noopener"><img src="/land-intelligence/comparison-thumb.webp?v=3" alt="" loading="lazy" />
          <span><b>Land Package Comparison Chart</b><small>PDF · Every feature in each Land Package, side by side</small></span></a>
        <p className="faint">Not sure which Land Package fits? The chart shows what each one includes.</p>
        <div className="pks">{m.packages.map((o) => (
          <label key={o.key} className={`pk${f.package === o.key ? ' on' : ''}`}>
            <input type="radio" name="package" value={o.key} checked={f.package === o.key} onChange={() => setF((x) => ({ ...x, package: o.key, addOn3d: o.key === 'exp' ? true : (x.package === 'exp' ? false : x.addOn3d), skipSee: o.key === 'see' ? false : x.skipSee }))} />
            <span className="pkn"><b>‘{o.name}’</b> {o.full}{o.key === 'exp' ? <em>3D included</em> : null}</span>
            <span className="pkp">{ac ? usd(price(o)) : rate(o)}</span>
          </label>
        ))}</div>
        <h3>Add or Leave Out</h3>
        <label className={`check${!pk || pk.key === 'exp' ? ' dis' : ''}`}><input type="checkbox" disabled={!pk || pk.key === 'exp'} checked={!!(pk && (pk.key === 'exp' || f.addOn3d))} onChange={(e) => set('addOn3d', e.target.checked)} />
          <span><b>3D Interactive Parcel Map</b><small>{pk && pk.key === 'exp' ? 'Included with ‘Experience’ Land Package.' : pk ? 'The whole property as a true-to-scale 3D model buyers can fly around and measure.' : 'Pick ‘See,’ ‘Read,’ or ‘Know’ Land Packages to add it.'}</small></span>
          <em>{pk && pk.key === 'exp' ? 'Included' : ac ? `+${usd(price(m.add3d))}` : `+${rate(m.add3d)}`}</em></label>
        <label className={`check${!pk || pk.key === 'see' ? ' dis' : ''}`}><input type="checkbox" disabled={!pk || pk.key === 'see'} checked={f.skipSee} onChange={(e) => setF((x) => ({ ...x, skipSee: e.target.checked, noGroundPhotos: e.target.checked ? false : x.noGroundPhotos }))} />
          <span><b>Leave out ‘See’ Land Package (Listing Media)</b><small>Already have someone doing your standard aerial photos and videos? Works with ‘Read,’ ‘Know,’ or ‘Experience’ Land Packages.</small></span>
          <em>{ac ? `−${usd(Math.round(price(m.packages[0]) * 0.75))}` : '− 75% of ‘See’'}</em></label>
        <label className={`check${f.skipSee ? ' dis' : ''}`}><input type="checkbox" disabled={f.skipSee} checked={f.noGroundPhotos} onChange={(e) => set('noGroundPhotos', e.target.checked)} />
          <span><b>No ground-level photos</b><small>Can’t be combined with leaving out ‘See’ Land Package.</small></span><em>−{usd(m.noGround)}</em></label>
      </section>

      <section className="card f">
        <h2>Land Access Consent</h2>
        <p className="faint">These go on the Land Access Consent for this property.</p>
        <label className="l">Landowner<input type="text" autoComplete="off" value={f.landowner} onChange={(e) => set('landowner', e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={f.notifyBeforeVisits} onChange={(e) => set('notifyBeforeVisits', e.target.checked)} />
          <span><b>Notify before any trips to the land</b><small>Check this if the realtor or the owner wants a heads-up before each visit.</small></span></label>
        <label className="l">Access notes
          <span className="faint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>Land access, codes, gates, things to feature or leave out of the pictures, hazards, and who to contact before visits.</span>
          <textarea rows={5} disabled={f.notesNA} value={f.accessNotes} onChange={(e) => set('accessNotes', e.target.value)} /></label>
        <label className="check small"><input type="checkbox" checked={f.notesNA} onChange={(e) => setF((x) => ({ ...x, notesNA: e.target.checked, accessNotes: e.target.checked ? '' : x.accessNotes }))} /><span>N/A</span></label>
        <label className="l">Anything else I should know?<textarea rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></label>
      </section>

      <section className="card f">
        <h2>Your Information</h2>
        <div className="two">
          <label className="l">Name<input type="text" autoComplete="name" required value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label className="l">Email<input type="email" autoComplete="email" required value={f.email} onChange={(e) => set('email', e.target.value)} /></label>
        </div>
        <p className="faint">{m.you.company} · {m.you.phone}</p>
      </section>

      <section className="card est" aria-live="polite">
        {est ? est.lines.map(([k, v]) => <div className="estl" key={k}><span>{k}</span><em>{v}</em></div>)
          : <p className="faint">{!pk && !ac ? 'Pick a Land Package and enter total acres to see the estimate.' : !pk ? 'Pick a Land Package to see the estimate.' : 'Enter total acres to see the estimate.'}</p>}
        <div className="estt"><span>Estimated Total, Before Discounts</span><b>{est ? usd(est.tot) : '—'}</b></div>
        <p className="faint">This estimate is before any discount we’ve already agreed on. Each Land Package is a base price plus a rate for each acre. Your final price, with any agreed discount applied, comes on the Scope of Work and Quote in Step 2.</p>
        <button className="btn big accent" type="submit" disabled={busy}>Send My Request</button>
        <p className="faint">Sending this doesn’t book or charge anything. Novak reviews every request and follows up before anything is scheduled.</p>
      </section>
    </form>
  </>);
}
