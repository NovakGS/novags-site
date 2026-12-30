// New Job: hands out the next job number. The website keeps the numbers (functions/_lib/job-numbers.js), so one comes back
// even with the PC off; the PC makes the folders with New-Job.ps1 once it's awake.
import { api, esc } from '../app.js';

const MIN = 6e4, DRAFT = 'novak-ops-newjob';
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { add: I('M3.500 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM12 11v5M9.500 13.500h5'), x: I('M7 7l10 10M17 7L7 17') };
const when = (t) => { const d = new Date(t), clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `at ${clock}` : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at ${clock}`; };
const newAsk = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
const blank = () => ({ kind: '', client: '', site: '', flight: '', ask: newAsk() });

export default {
  id: 'new-job', title: 'New Job', icon: ICON.add,
  mount(el) {
    let b = null, problem = '', busy = false, done = null, gone = false, f = null;
    // The draft keeps its request key, so sending it again after a lost connection brings back the same number.
    try { f = JSON.parse(localStorage.getItem(DRAFT)); } catch {}
    if (!f || !f.ask) f = blank();
    const keep = () => { try { localStorage.setItem(DRAFT, JSON.stringify(f)); } catch {} };
    const typeName = (n) => (b.types.find(([k]) => k === Number(n)) || [0, ''])[1];
    const pcOn = () => b.pc && Date.now() - b.pc < 3 * MIN;

    async function load() {
      try { const r = await api('jobs'); if (gone) return; b = r; problem = ''; } catch (e) { if (gone) return; problem = e.message; }
      draw();
    }

    function status(j) {
      if (j.state === 'made') return 'Folder made';
      if (j.state === 'pc') return 'Started at your PC';
      if (j.state === 'making') return 'Making the folder';
      if (j.state === 'waiting') return j.note ? `The folder didn’t get made: ${j.note} Your PC will try again.` : pcOn() ? 'Folder is next in line' : 'Folder waiting for your PC';
      if (j.state === 'stopped') return `The folder didn’t get made: ${j.note || 'no reason came back.'}`;
      return '';
    }
    const line = (j) => `<li><b>${esc(j.number)}</b><div><span>${esc([j.client, j.site].filter(Boolean).join(', ') || 'No name')}</span>${status(j) ? `<small class="${j.state}">${esc(status(j))}</small>` : ''}</div>${j.state === 'stopped' ? `<button type="button" class="line-btn" data-again="${esc(j.number)}">Try Again</button>` : ''}</li>`;
    const pcLine = () => (pcOn() ? 'Your PC is awake, so the folder should take a minute or two.' : `${b.pc ? `Your PC last checked in ${when(b.pc)}.` : 'Your PC hasn’t checked in yet.'} You still get the number now. The folder gets made once your PC is awake and you’re signed in.`);

    function draw() {
      const typing = document.activeElement && el.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName) ? document.activeElement.id : '';
      const at = typing && document.activeElement.selectionStart;
      const head = '<div class="bar-top"><h1>New Job</h1></div>', note = problem ? `<p class="alert" role="alert">${esc(problem)}</p>` : '';
      if (!b) { el.innerHTML = `${head}${note}${problem ? '<button type="button" class="wide" id="reload">Try Again</button>' : '<section class="card"><p>Loading.</p></section>'}`; const r = el.querySelector('#reload'); if (r) r.onclick = load; return; }
      if (!b.on) { el.innerHTML = `${head}${note}<section class="card"><h2>Not Turned On Yet</h2><p>New Job turns on once your PC is set up for it. Until then, keep using New Job on your PC.</p></section>`; return; }
      const dated = b.dated.includes(Number(f.kind)), mine = done && (b.jobs.find((j) => j.number === done.number) || done);
      el.innerHTML = `${head}${note}<div class="job-cols">
        ${mine ? `<section class="card got" aria-live="polite"><h2>Your Job Number</h2><p class="number">${esc(mine.number)}</p><p>${esc(mine.client)}, ${esc(mine.site)}</p><p class="${mine.state}">${esc(status(mine))}</p>${mine.state === 'waiting' ? `<p class="hint">${esc(pcLine())}</p>` : ''}<button type="button" class="wide quiet" id="more">Start Another Job</button></section>`
        : `<section class="card"><form id="job"><p class="next">Next Number<b>${esc(b.next || 'None left')}</b></p>
          <label for="kind">Job Type</label><select id="kind" required><option value="">Choose a type</option>${b.types.map(([n, t]) => `<option value="${n}"${Number(f.kind) === n ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
          <label for="client">Client</label><input id="client" value="${esc(f.client)}" maxlength="60" autocomplete="off" autocapitalize="words" enterkeyhint="next" required>
          <label for="site">Site</label><input id="site" value="${esc(f.site)}" maxlength="80" autocomplete="off" autocapitalize="words" enterkeyhint="done" required>
          ${dated ? `<label for="flight">First Flight Date (Optional)</label><input id="flight" type="date" value="${esc(f.flight)}">` : ''}
          <button type="submit" class="wide"${busy || !b.next ? ' disabled' : ''}>Create Job</button></form><p class="hint">${esc(pcLine())}</p></section>`}
        <section class="card"><h2>Latest Jobs</h2><ul class="jobs">${b.jobs.map(line).join('')}</ul></section></div>`;
      wire();
      const t = typing && el.querySelector(`#${typing}`); if (t) { t.focus({ preventScroll: true }); try { t.setSelectionRange(at, at); } catch {} }
    }
    function wire() {
      const form = el.querySelector('#job');
      if (form) {
        form.oninput = (e) => { f[e.target.id] = e.target.value; keep(); };
        form.querySelector('#kind').onchange = (e) => { f.kind = e.target.value; keep(); draw(); };
        form.onsubmit = (e) => { e.preventDefault(); if (!busy) review(); };
      }
      const more = el.querySelector('#more'); if (more) more.onclick = () => { done = null; draw(); scrollTo(0, 0); };
      el.querySelectorAll('[data-again]').forEach((x) => { x.onclick = async () => { x.disabled = true; try { await api('jobs', { method: 'POST', body: JSON.stringify({ again: x.dataset.again }) }); } catch (e) { problem = e.message; } load(); }; });
    }

    // ------------------------------------------------------------------ the last look: a number can't be handed back
    const dlg = document.createElement('dialog'); dlg.className = 'sheet'; dlg.setAttribute('aria-labelledby', 'review-h'); document.body.append(dlg);
    dlg.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
    function review(say = '') {
      const rows = [['Type', typeName(f.kind)], ['Client', f.client.trim()], ['Site', f.site.trim()]];
      if (b.dated.includes(Number(f.kind)) && f.flight) rows.push(['First Flight', new Date(`${f.flight}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })]);
      dlg.innerHTML = `<div class="sheet-head"><h2 id="review-h">Create This Job?</h2>${busy ? '' : `<button type="button" class="icon" data-close aria-label="Close">${ICON.x}</button>`}</div>
        <dl class="review">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="hint">Once a number is given out, it stays used.</p>
        ${say ? `<p class="alert" role="alert">${esc(say)}</p>` : ''}<button type="button" class="wide" id="yes"${busy ? ' disabled' : ''}>${busy ? 'Getting your number' : say ? 'Try Again' : 'Create Job'}</button>`;
      dlg.querySelector('#yes').onclick = send;
      if (!dlg.open) dlg.showModal();
    }
    async function send() {
      busy = true; review(); keep();
      try {
        const r = await api('jobs', { method: 'POST', body: JSON.stringify(f) });
        if (gone) return;
        done = r.job; f = blank(); keep(); busy = false; dlg.close(); draw(); scrollTo(0, 0); load();
      } catch (e) { if (gone) return; busy = false; review(`${e.message} Nothing is lost: trying again brings back the same number.`); }
    }

    // while a job waits for its folder, look again every 15 seconds; otherwise once a minute
    let last = Date.now();
    const tick = setInterval(() => { if (document.hidden || busy || dlg.open || !b) return; if (Date.now() - last > (b.jobs.some((j) => ['waiting', 'making'].includes(j.state)) ? 14e3 : 59e3)) { last = Date.now(); load(); } }, 5000);
    const back = () => { if (!document.hidden && !busy) load(); };
    document.addEventListener('visibilitychange', back); addEventListener('online', back);
    draw(); load();
    return () => { gone = true; clearInterval(tick); document.removeEventListener('visibilitychange', back); removeEventListener('online', back); dlg.remove(); };
  },
};
