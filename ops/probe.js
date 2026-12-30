// Temporary: shows what Cloudflare adds to a page (Zaraz / GA4). Holds no data. Removed once the check is done.
const seen = [];
const note = (d) => seen.push(`${d.effectiveDirective} ${d.blockedURI || d.blockedURL || ''}`.slice(0, 160));
document.addEventListener('securitypolicyviolation', note);
if (window.ReportingObserver) new ReportingObserver((rs) => rs.forEach((r) => note(r.body)), { types: ['csp-violation'], buffered: true }).observe();
const pre = document.getElementById('out');
const track = /zaraz|google|gtag|analytics|cloudflareinsights|cdn-cgi/i;
function look(w, label) {
  const lines = [`== ${label} | ${w.location.pathname}${w.location.search} | ${w.document.title}`];
  lines.push('SCRIPTS: ' + [...w.document.scripts].map((s) => (s.src ? new URL(s.src).pathname : `inline(${track.test(s.textContent) ? 'TRACKING' : 'other'}):${s.textContent.slice(0, 60).replace(/\s+/g, ' ')}`)).join(' ; '));
  lines.push('REQUESTS: ' + w.performance.getEntriesByType('resource').map((r) => { const u = new URL(r.name); return `${r.initiatorType}:${u.host === location.host ? '' : u.host}${u.pathname}`; }).join(' ; '));
  lines.push('zaraz object: ' + typeof w.zaraz + ', zarazData: ' + typeof w.zarazData + ', page view sent from: ' + (w.performance.getEntriesByType('resource').some((r) => /cdn-cgi\/zaraz|google-analytics/.test(r.name)) ? 'YES' : 'NO'));
  lines.push('COOKIE NAMES: ' + w.document.cookie.split('; ').map((c) => c.split('=')[0]).join(', '));
  return lines.join('\n');
}
setTimeout(() => { pre.textContent = look(window, 'this page') + '\nBLOCKED: ' + (seen.join(' ; ') || 'nothing') + '\nDONE'; }, 6000);
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
  const w = window.open(b.dataset.open, '_blank'); pre.textContent = 'opening';
  setTimeout(() => { let t; try { t = look(w, 'opened'); } catch (e) { t = String(e); } w.close(); pre.textContent = t + '\nDONE'; }, 9000);
}));
