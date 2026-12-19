// Shared pieces: icons, dates, chips, the stage track, and the property, project and file rows.
import { useEffect, useState } from 'react';

const P = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5',
  props: 'M3 20h18M5 20l5-9 3 5 2-3 4 7M15 7a2 2 0 1 0 0-.01',
  projects: 'M4 6h16M4 12h10M4 18h7M17 15l2 2 3-4',
  files: 'M7 3h7l5 5v13H7zM14 3v5h5M9.5 13h6M9.5 17h6',
  plus: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.9 2.6 2.5 3 5.2',
  back: 'M15 5l-7 7 7 7',
  pin: 'M12 21s-6.5-6.2-6.5-11.5a6.5 6.5 0 1 1 13 0C18.5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  share: 'M12 15V3M7 8l5-5 5 5M5 12v8h14v-8',
  face: 'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8.5 9v1.2M15.5 9v1.2M12 9v3.6h-.9M8.8 15.4c1.8 1.6 4.6 1.6 6.4 0',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
};
export const Icon = ({ n, size }) => (
  <svg viewBox="0 0 24 24" width={size || 22} height={size || 22} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);

const TZ = 'America/Chicago';
export const day = (t) => (t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: TZ }) : '');
export const when = (t) => (t ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ }) : '');
export function ago(t) {
  if (!t) return '';
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? '1 day ago' : d < 45 ? `${d} days ago` : day(t);
}
export const acres = (a) => (a ? `${Number(a).toLocaleString('en-US', { maximumFractionDigits: 2 })} acres` : '');
export const place = (p) => [p.city, p.county ? `${p.county} County` : '', p.state].filter(Boolean).join(', ');
export function size(n) {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
}

export const StageChip = ({ stage, done }) => <span className={`chip${done ? ' done' : ''}`}><i className="dot" />{stage}</span>;
export function RequestChip({ status }) {
  const tone = status === 'Accepted' ? 'done' : status === 'Declined' || status === 'Withdrawn' ? 'gray' : 'warn';
  return <span className={`chip ${tone}`}>{status}</span>;
}

export function Progress({ stages, step }) {
  const at = step - 1;
  return (
    <div>
      <div className="bar" role="img" aria-label={`Stage ${step} of ${stages.length}`}><i style={{ width: `${(step / stages.length) * 100}%` }} /></div>
      <ol className="track" style={{ marginTop: 14 }}>
        {stages.map((s, i) => (
          <li key={s} className={i < at ? 'done' : i === at ? 'now' : 'todo'}><i className="b">{i < at ? '✓' : ''}</i><span>{s}</span></li>
        ))}
      </ol>
    </div>
  );
}

export function PropCard({ p }) {
  return (
    <a className="prop" href={`#/properties/${p.id}`}>
      <div className="th" style={p.thumb ? { backgroundImage: `url("${p.thumb}")` } : undefined}>{p.thumb ? null : <span className="ph">No image yet</span>}</div>
      <div className="bd">
        <h3>{p.name}</h3>
        <div className="meta">{place(p) && <span>{place(p)}</span>}{p.acres ? <span>{acres(p.acres)}</span> : null}</div>
        <div className="meta">{p.lastStage ? <StageChip stage={p.lastStage} /> : <span className="chip gray">No projects yet</span>}{p.lastUpdate ? <span>Updated {ago(p.lastUpdate)}</span> : null}</div>
      </div>
    </a>
  );
}

export const ProjectRow = ({ p }) => (
  <a className="row pr" href={`#/projects/${p.id}`}>
    <span className="ic">{p.step}/{p.steps}</span>
    <span className="tx"><b>{p.name}</b><span className="faint">{[p.property, p.type].filter(Boolean).join(' · ')}</span></span>
    <span className="end"><StageChip stage={p.stage} done={p.done} /><span className="faint">{ago(p.updated)}</span></span>
  </a>
);

export function FileRow({ f }) {
  return (
    <div className="row">
      <span className="ic">{f.type.slice(0, 4).toUpperCase()}</span>
      <span className="tx"><b>{f.name}{f.version > 1 ? <> <span className="chip gray">v{f.version}</span></> : null}</b>
        <span className="faint">{[f.property, f.project].filter(Boolean).join(' · ')}</span>
        <span className="faint">{[f.type, size(f.size), day(f.when)].filter(Boolean).join(' · ')}</span>
        {f.description ? <span className="sm muted">{f.description}</span> : null}</span>
      <span className="end">{f.open ? <a className="btn small" href={f.open} {...(f.link ? { target: '_blank', rel: 'noopener' } : { download: '' })}>{f.link ? 'Open' : 'Download'}</a> : null}</span>
    </div>
  );
}

export const Empty = ({ children }) => <div className="empty">{children}</div>;
export const Loading = () => <div className="loading" role="status">Loading…</div>;
export const Problem = ({ error, retry }) => (
  <div className="card"><p className="err" role="alert">{error}</p>{retry ? <button className="btn ghost small" style={{ marginTop: 10 }} onClick={retry}>Try again</button> : null}</div>
);

// loads one API answer for a screen; reload() fetches it again
export function useLoad(fn, deps) {
  const [s, set] = useState({ loading: true });
  const run = () => { set((x) => ({ ...x, loading: true, error: '' })); fn().then((data) => set({ data }), (e) => set({ error: e.message, status: e.status })); };
  useEffect(run, deps);   // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, reload: run };
}
