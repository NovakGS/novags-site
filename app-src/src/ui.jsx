// Shared pieces: icons, loading and problem notes.
const P = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5',
  props: 'M3 20h18M5 20l5-9 3 5 2-3 4 7M15 7a2 2 0 1 0 0-.01',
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
  steps: 'M4 6h16M4 12h10M4 18h7M17 15l2 2 3-4',
  price: 'M20 12l-8 8-8-8V4h8zM8 8h.01',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7s-1-4-4-4-3 4 0 4h4zm0 0s1-4 4-4 3 4 0 4h-4z',
  request: 'M7 3h7l5 5v13H7zM14 3v5h5M10 14h6M13 11v6',
  drone: 'M5 5h4M15 5h4M7 5v3M17 5v3M7 8h10v4H7zM10 12l-1 4M14 12l1 4',
  text: 'M4 5h16v11H9l-5 4z',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
  copy: 'M8 8h11v13H8zM5 16V3h11',
  menu: 'M4 7h16M4 12h16M4 17h16',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
};
export const Icon = ({ n, size }) => (
  <svg viewBox="0 0 24 24" width={size || 22} height={size || 22} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);
export const Loading = () => <div className="loading" role="status">Loading…</div>;
