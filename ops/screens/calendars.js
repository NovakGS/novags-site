// Calendars: the open times on the public deer, livestock, and pet recovery pages. A tap saves by itself, and the pages ask
// for new times every 15 seconds. The hours are kept in functions/_lib/calendars.js.
import { api, esc } from '../app.js';

const KINDS = [['deer', 'Deer'], ['livestock', 'Livestock'], ['pet', 'Pet']], ALL = KINDS.map(([k]) => k);
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const X = I('M7 7l10 10M17 7L7 17');
const clock = (m) => `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${m % 60}` : ''} ${m >= 720 ? 'PM' : 'AM'}`;
const date = (day, o) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });

// Changes not saved yet, by day, time, and calendar. Kept outside the screen, so leaving it doesn't lose one.
const todo = new Map();
let sending = null, wait = 0, board = null, failed = '', redraw = () => {};
const put = (day, slot, kinds, open) => { for (const kind of kinds) todo.set(`${day} ${slot} ${kind}`, { day, slot, kind, open }); clearTimeout(wait); wait = setTimeout(send, 350); redraw(); };
const isOpen = (d, slot, kind) => { const c = todo.get(`${d.day} ${slot} ${kind}`) || (sending && sending.get(`${d.day} ${slot} ${kind}`)); return c ? c.open : d.open[kind].includes(slot); };
async function send() {
  clearTimeout(wait);
  if (sending || !todo.size) return;
  sending = new Map(todo); todo.clear(); failed = ''; redraw();
  const groups = new Map();
  for (const c of sending.values()) { const k = `${c.day} ${c.slot} ${c.open}`, g = groups.get(k) || { day: c.day, slot: c.slot, open: c.open, kinds: [] }; g.kinds.push(c.kind); groups.set(k, g); }
  try { board = await api('calendars', { method: 'POST', body: JSON.stringify({ changes: [...groups.values()] }), keepalive: groups.size < 300 }); }
  catch (e) { for (const [k, c] of sending) if (!todo.has(k)) todo.set(k, c); failed = e.message; }
  sending = null; redraw();
  if (todo.size && !failed) send();
}
addEventListener('online', send);

export default {
  id: 'calendars', title: 'Calendars', icon: I('M5 6.500h14a1.500 1.500 0 0 1 1.500 1.500v11a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 19V8A1.500 1.500 0 0 1 5 6.500zM3.500 11h17M8 4v4M16 4v4'),
  mount(el) {
    let pick = 'all', problem = '', hold = [], gone = false, turn = 0, shown = '';
    const kinds = () => (pick === 'all' ? ALL : [pick]);
    const who = () => (pick === 'all' ? 'Deer, Livestock, and Pet' : KINDS.find(([k]) => k === pick)[1]);
    // 'open', 'off', or 'some' when the calendars in view differ; 'past' when visitors can't pick the time any more
    const past = (d, m) => d.day === board.today && m < board.from;
    const state = (d, m) => { const n = kinds().filter((k) => isOpen(d, m, k)).length; return n === kinds().length ? 'open' : n ? 'some' : 'off'; };

    async function load() {
      if (sending || todo.size) return send();
      const mine = ++turn;
      try { const r = await api('calendars'); if (gone || mine !== turn || sending || todo.size) return; board = r; problem = ''; } catch (e) { if (gone) return; problem = e.message; }
      draw();
    }
    const loadHold = () => api('hold').then((r) => { hold = r.nogo; if (!gone) draw(); }).catch(() => {});

    function status() {
      if (failed) return `<div class="alert" role="alert"><p><b>Not saved.</b> ${esc(failed)} Your website still shows the old times.</p><button type="button" class="line-btn" id="again">Try Again</button></div>`;
      if (problem) return `<div class="alert" role="alert"><p>${esc(problem)}</p><button type="button" class="line-btn" id="again">Try Again</button></div>`;
      return `<p class="live" role="status">${sending || todo.size ? 'Saving' : 'Saved. Your website shows changes within about 20 seconds.'}</p>`;
    }
    function draw() {
      if (gone) return;
      const seg = `<div class="seg" role="group" aria-label="Calendar">${[['all', 'All Three'], ...KINDS].map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${k === pick}">${n}</button>`).join('')}</div>`;
      const head = `<div class="bar-top"><h1>Calendars</h1>${seg}</div>`;
      if (!board) { shown = ''; el.innerHTML = `${head}${problem ? status() : '<section class="card"><p>Loading.</p></section>'}`; return; }
      const label = (d, m) => `${date(d.day, { weekday: 'long', month: 'short', day: 'numeric' })}, ${clock(m)}`;
      const words = (d, m, s) => `${label(d, m)}: ${{ open: 'open', off: 'closed', some: `open for ${KINDS.filter(([k]) => isOpen(d, m, k)).map(([, n]) => n).join(' and ')} only` }[s]}`;
      const hour = (m) => (m % 60 ? '' : ' hour');
      const top = `${status()}${hold.length ? `<p class="held"><b>Weather hold on your calendars now.</b> ${hold.map((f) => esc(`${f.label} ${f.val}`)).join(', ')}.</p>` : ''}`;
      // The grid is built once and then only recolored: replacing a half hour under a finger would lose the tap.
      const now = JSON.stringify([board.today, board.from, board.days.map((d) => d.day), pick === 'all']);
      if (now !== shown) {
        shown = now;
        el.innerHTML = `${head}<div id="cal-top"></div><section class="card cal"><div class="cal-key" aria-hidden="true"><span><i class="slot open"></i>Open</span><span><i class="slot off"></i>Closed</span>${pick === 'all' ? '<span><i class="slot some"></i>Differs</span>' : ''}<span><i class="slot past"></i>Past or Too Soon</span></div>
        <div class="cal-grid"><span class="cal-corner"></span>${board.days.map((d) => `<button type="button" class="cal-day${d.day === board.today ? ' today' : ''}" data-day="${d.day}" aria-label="Set hours for ${date(d.day, { weekday: 'long', month: 'long', day: 'numeric' })}"><b>${d.day === board.today ? 'Today' : date(d.day, { weekday: 'short' })}</b><span>${date(d.day, { month: 'numeric', day: 'numeric' })}</span></button>`).join('')}
        ${board.slots.map((m) => `<span class="cal-time${hour(m)}">${m % 60 ? '' : clock(m)}</span>${board.days.map((d) => (past(d, m) ? `<span class="slot past${hour(m)}" title="${label(d, m)}: past or too soon to book"></span>` : `<button type="button" class="slot${hour(m)}" data-at="${d.day} ${m}"></button>`)).join('')}`).join('')}</div>
        <p class="hint">Tap a half hour to open or close it. Tap a day to set more of it at once.</p></section>`;
      }
      el.querySelectorAll('[data-kind]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.kind === pick));
      const box = el.querySelector('#cal-top');
      if (box.dataset.is !== top) { box.dataset.is = top; box.innerHTML = top; }
      const byDay = new Map(board.days.map((d) => [d.day, d]));
      el.querySelectorAll('[data-at]').forEach((x) => {
        const [day, m] = x.dataset.at.split(' '), d = byDay.get(day), s = state(d, Number(m)), say = words(d, Number(m), s);
        if (x.title !== say) { x.className = `slot ${s}${hour(m)}`; x.title = say; x.setAttribute('aria-label', say); }
      });
    }
    redraw = draw;

    // ------------------------------------------------------------------ a whole day, or part of it
    const dlg = document.createElement('dialog'); dlg.className = 'sheet'; dlg.setAttribute('aria-labelledby', 'day-h'); document.body.append(dlg);
    function daySheet(day) {
      const d = board.days.find((x) => x.day === day), left = d && board.slots.filter((m) => !past(d, m)), time = (list, sel) => list.map((m) => `<option value="${m}"${m === sel ? ' selected' : ''}>${clock(m)}</option>`).join('');
      if (!d) return;
      dlg.innerHTML = `<div class="sheet-head"><h2 id="day-h">${date(day, { weekday: 'long', month: 'long', day: 'numeric' })}</h2><button type="button" class="icon" data-close aria-label="Close">${X}</button></div><p class="hint day-who">Changes ${who()}.</p>
        ${left.length ? `<div class="span"><div><label for="day-a">From</label><select id="day-a">${time(left, left[0])}</select></div><div><label for="day-b">To</label><select id="day-b">${time(left.map((m) => m + 30), left.at(-1) + 30)}</select></div></div>
        <div class="span"><button type="button" class="wide" data-set="open">Open Times</button><button type="button" class="wide quiet" data-set="close">Close Times</button></div>
        <button type="button" class="row" data-set="off">Close the Whole Day</button><button type="button" class="row" data-set="standard">Back to Standard Hours</button>` : '<p>There’s nothing left to change today.</p>'}`;
      const a = dlg.querySelector('#day-a'), b = dlg.querySelector('#day-b');
      if (a) a.onchange = () => { if (Number(b.value) <= Number(a.value)) b.value = String(Number(a.value) + 30); };
      if (b) b.onchange = () => { if (Number(b.value) <= Number(a.value)) a.value = String(Number(b.value) - 30); };
      dlg.querySelectorAll('[data-set]').forEach((x) => { x.onclick = () => {
        const how = x.dataset.set, part = how === 'open' || how === 'close';
        for (const m of left) if (!part || (m >= Number(a.value) && m < Number(b.value))) put(day, m, kinds(), how === 'open' || (how === 'standard' && d.standard.includes(m)));
        dlg.close(); send();
      }; });
      dlg.showModal();
    }

    const click = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.kind) { pick = b.dataset.kind; draw(); }
      else if (b.dataset.day) daySheet(b.dataset.day);
      else if (b.dataset.at) { const [day, m] = b.dataset.at.split(' '), d = board.days.find((x) => x.day === day); put(day, Number(m), kinds(), state(d, Number(m)) !== 'open'); }
      else if (b.id === 'again') load();
    };
    el.addEventListener('click', click);
    const tick = setInterval(() => { if (!document.hidden && !dlg.open) load(); }, 30000), slow = setInterval(() => { if (!document.hidden) loadHold(); }, 3e5);
    const back = () => { if (document.hidden) send(); else { load(); loadHold(); } };
    document.addEventListener('visibilitychange', back);
    draw(); load(); loadHold();
    return () => { gone = true; redraw = () => {}; send(); clearInterval(tick); clearInterval(slow); el.removeEventListener('click', click); document.removeEventListener('visibilitychange', back); dlg.remove(); };
  },
};
