// Tracked Links: pick a page, title it, and get a novakgs.com/go/ link and its QR code. The list is the one on the admin
// page (functions/_lib/tracked-links.js), so a link made in either place shows in both.
import { api, esc } from '../app.js';

const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = { link: I('M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1.200 1.200M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1.200-1.200'), x: I('M7 7l10 10M17 7L7 17'), go: I('M9 6l6 6-6 6') };
const blank = () => ({ page: '/land-intelligence/', title: '', use: 'email', other: '', end: '' });
const url = (slug) => `https://novakgs.com/go/${slug}`, qrUrl = (slug) => `${url(slug)}?src=qr`;
const pageName = (p) => (p === '/' ? 'Home Page' : p.replace(/\/$/, ''));
const wrap = (s) => esc(s).replace(/[/-]/g, '$&<wbr>');      // long links break after a slash or a hyphen, not in the middle of a word
const some = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const phone = () => /Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const small = new Set(['a', 'an', 'and', 'for', 'of', 'the', 'to']);
const ago = (t) => { const d = new Date(t), clock = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `today at ${clock}` : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at ${clock}`; };

let maker = null;      // the site's own QR code maker, fetched the first time it's needed
const qrMaker = () => (maker = maker || new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/qr.js'; s.onload = () => ok(window.NovakQR); s.onerror = () => { maker = null; s.remove(); no(new Error('The QR code didn’t load. Check your connection and try again.')); }; document.head.append(s); }));
async function qrPng(slug) {
  const svg = (await qrMaker())(qrUrl(slug)).replace('<svg ', '<svg width="720" height="720" '), img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await img.decode();
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 720;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 720, 720); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 720, 720);
  return c;
}
const qrFile = async (slug) => { const c = await qrPng(slug), b = await new Promise((ok) => c.toBlob(ok, 'image/png')); return new File([b], `QR Code ${slug}.png`, { type: 'image/png' }); };

export default {
  id: 'links', title: 'Links', icon: ICON.link,
  mount(el) {
    let b = null, problem = '', wrong = '', busy = false, gone = false, f = blank(), find = '';

    async function load() {
      try { const r = await api('links'); if (gone) return; b = r; problem = ''; } catch (e) { if (gone) return; problem = e.message; }
      draw();
    }
    const counts = (x) => (x.visits ? `${some(x.visits, 'visit')}${x.qr ? `, ${x.qr} by QR code` : ''}. Last ${ago(x.last)}` : 'No visits yet');
    function list() {
      const t = find.trim().toLowerCase(), rows = b.links.filter((x) => !t || `${x.title} ${x.slug} ${x.to}`.toLowerCase().includes(t));
      return rows.length ? rows.map((x) => `<li><button type="button" data-open="${esc(x.slug)}"><span class="link-text"><b>${esc(x.title || x.slug)}</b><small>${wrap(`novakgs.com/go/${x.slug}`)}</small><small${x.visits ? ' class="hits"' : ''}>${x.on ? '' : 'Off. '}${esc(counts(x))}</small></span>${ICON.go}</button></li>`).join('') : `<li class="hint">${t ? 'No link matches that.' : 'No links yet.'}</li>`;
    }
    function draw() {
      const typing = document.activeElement && el.contains(document.activeElement) && document.activeElement.id, at = typing && document.activeElement.selectionStart;
      const head = '<div class="bar-top"><h1>Tracked Links</h1></div>', note = problem ? `<p class="alert" role="alert">${esc(problem)}</p>` : '';
      if (!b) { el.innerHTML = `${head}${note}${problem ? '<button type="button" class="wide" id="reload">Try Again</button>' : '<section class="card"><p>Loading.</p></section>'}`; const r = el.querySelector('#reload'); if (r) r.onclick = load; return; }
      el.innerHTML = `${head}${note}<div class="job-cols"><section class="card"><h2>New Tracked Link</h2><form id="new-link">
          <label for="page">Page It Opens</label><select id="page">${b.pages.map((p) => `<option value="${esc(p)}"${p === f.page ? ' selected' : ''}>${esc(pageName(p))}</option>`).join('')}<option value="custom"${f.page === 'custom' ? ' selected' : ''}>Other Address</option></select>
          <div id="other-row"${f.page === 'custom' ? '' : ' hidden'}><label for="other">Address</label><input id="other" value="${esc(f.other)}" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="https://" maxlength="2000"></div>
          <label for="title">Title</label><input id="title" value="${esc(f.title)}" maxlength="160" autocomplete="off" enterkeyhint="done" required aria-describedby="title-how"><p class="hint" id="title-how">Who it’s tracking. Only you see this.</p>
          <details id="more"${f.more ? ' open' : ''}><summary>More Options${I('M7 10l5 5 5-5')}</summary><label for="use">Where You’ll Use It</label><select id="use">${b.uses.map(([k, t]) => `<option value="${esc(k)}"${k === f.use ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
            <label for="end">Link Ending</label><input id="end" value="${esc(f.end)}" maxlength="41" autocapitalize="none" autocomplete="off" spellcheck="false" aria-describedby="end-how"><p class="hint" id="end-how">Leave this blank and one is made for you. Whoever gets the link can see it.</p></details>
          ${wrong ? `<p class="alert" role="alert">${esc(wrong)}</p>` : ''}<button type="submit" class="wide"${busy ? ' disabled' : ''}>${busy ? 'Making Your Link' : 'Make Link'}</button></form></section>
        <section class="card"><h2>Your Links</h2>${b.links.length > 8 ? `<input id="find-link" type="search" value="${esc(find)}" placeholder="Find a link" aria-label="Find a link" autocomplete="off">` : ''}<ul class="links">${list()}</ul></section></div>`;
      wire();
      const t = typing && el.querySelector(`#${typing}`); if (t) { t.focus({ preventScroll: true }); try { t.setSelectionRange(at, at); } catch {} }
    }
    const opens = () => el.querySelectorAll('[data-open]').forEach((x) => { x.onclick = () => open(x.dataset.open); });
    function wire() {
      const form = el.querySelector('#new-link');
      form.oninput = (e) => { if (e.target.id in f) f[e.target.id] = e.target.value; el.querySelector('#other-row').hidden = f.page !== 'custom'; };
      form.querySelector('#more').ontoggle = (e) => { f.more = e.target.open; };
      form.onsubmit = (e) => { e.preventDefault(); if (!busy) make(); };
      const q = el.querySelector('#find-link'); if (q) q.oninput = () => { find = q.value; el.querySelector('.links').innerHTML = list(); opens(); };
      opens();
    }
    const step = (body) => api('links', { method: 'POST', body: JSON.stringify(body) });
    async function make() {
      busy = true; wrong = ''; draw();
      try { const r = await step({ step: 'add', page: f.page, title: f.title, use: f.use, other: f.other, end: f.end }); if (gone) return; b = r.board; f = blank(); busy = false; draw(); open(r.slug, true); }
      catch (e) { if (gone) return; busy = false; wrong = e.message; draw(); }
    }

    // ------------------------------------------------------------------ one link: copy, QR code, Outlook, on and off
    const dlg = document.createElement('dialog'); dlg.className = 'sheet'; dlg.setAttribute('aria-labelledby', 'link-h'); document.body.append(dlg);
    const subject = (x) => { let p = ''; try { p = new URL(x.to).pathname.split('/').filter(Boolean).pop() || ''; } catch {} return p ? p.split('-').map((w, i) => (i && small.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ') : 'Novak Geospatial Solutions™'; };
    let x = null, say = '', bad = false, way = false, sure = false;
    const tell = (t, no = false) => { say = t; bad = no; const p = dlg.querySelector('#link-say'); if (p) { p.textContent = t; p.className = no ? 'alert' : 'link-say'; p.hidden = !t; } };
    function open(slug, fresh = false) { x = b.links.find((l) => l.slug === slug); if (!x) return; say = ''; bad = false; way = false; sure = false; sheet(fresh); }
    async function sheet(fresh) {
      const back = x.slug, m = phone(), text = encodeURIComponent(url(x.slug)), sub = encodeURIComponent(subject(x));
      dlg.innerHTML = `<div class="sheet-head"><h2 id="link-h">${esc(x.title || x.slug)}</h2><button type="button" class="icon" data-close aria-label="Close">${ICON.x}</button></div>
        <div class="link-top"><div class="qr" id="qr" role="img" aria-label="QR code"></div><div><p class="link-url">${wrap(`novakgs.com/go/${x.slug}`)}</p>${x.to ? `<p class="hint">Opens ${wrap((() => { try { const u = new URL(x.to); return u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')); } catch { return x.to; } })())}</p>` : ''}<p class="hint">${x.on ? '' : 'Off, so it opens your home page. '}${esc(counts(x))}${x.visits ? `. ${x.month} in the last 30 days` : ''}</p></div></div>
        <p id="link-say" role="status" class="${bad ? 'alert' : 'link-say'}"${say ? '' : ' hidden'}>${esc(say)}</p>
        ${way ? `<div class="way"><p>The website doesn’t have permission to add drafts to your Outlook yet. Until it does:</p><a class="wide" href="${m ? `ms-outlook://compose?subject=${sub}&body=${text}` : `https://outlook.office.com/mail/deeplink/compose?subject=${sub}&body=${text}`}"${m ? '' : ' target="_blank" rel="noopener"'}>New Outlook Email With the Link</a><button type="button" class="wide quiet" data-do="share">${m ? 'Share the Link and QR Code' : 'Save the QR Code to Attach'}</button></div>`
          : x.on ? '<button type="button" class="wide" data-do="draft">Put in an Outlook Draft</button>' : ''}
        <div class="pair"><button type="button" class="wide quiet" data-do="copy">Copy Link</button><button type="button" class="wide quiet" data-do="save">Save QR Code</button>
        ${x.mine ? `<button type="button" class="wide quiet" data-do="${x.on ? 'off' : 'on'}">${x.on ? 'Turn Off' : 'Turn On'}</button><button type="button" class="wide quiet${sure ? ' sure' : ''}" data-do="delete">${sure ? 'Yes, Delete It' : 'Delete'}</button>` : ''}</div>
        ${sure ? `<p class="hint">Deleting removes the link and its visit counts for good. The link stops opening that page.</p>` : ''}`;
      if (!dlg.open) dlg.showModal();
      dlg.querySelectorAll('[data-do]').forEach((n) => { n.onclick = () => act(n.dataset.do, n); });
      if (fresh) tell('Your link is ready.');
      try { const q = await qrMaker(); if (x && x.slug === back) dlg.querySelector('#qr').innerHTML = q(qrUrl(back)); } catch (e) { tell(e.message, true); }
    }
    const saveFile = (file) => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); };
    async function act(what, btn) {
      if (what === 'delete' && !sure) { sure = true; tell(''); sheet(); return; }
      btn.disabled = true;
      try {
        if (what === 'copy') { try { await navigator.clipboard.writeText(url(x.slug)); } catch { throw new Error(`Your browser didn’t allow copying. The link is ${url(x.slug)}`); } tell('Link copied.'); }
        else if (what === 'save') { saveFile(await qrFile(x.slug)); tell('QR code saved.'); }
        else if (what === 'share') {
          const file = await qrFile(x.slug), pack = { files: [file], text: url(x.slug), title: subject(x) };
          if (phone() && navigator.canShare && navigator.canShare(pack)) { try { await navigator.share(pack); } catch (e) { if (e.name !== 'AbortError') throw new Error('Your phone didn’t open its share list. Use Save QR Code instead.'); } } else { saveFile(file); tell('QR code saved.'); }
        } else if (what === 'draft') {
          tell('Making your draft.');
          const r = await step({ step: 'draft', slug: x.slug, subject: subject(x), png: (await qrPng(x.slug)).toDataURL('image/png').split(',')[1] });
          if (r.blocked) { way = true; tell(''); return sheet(); }
          tell('It’s in your Outlook Drafts, with no one in the To line.');
          const a = document.createElement('a'); a.className = 'wide'; a.textContent = 'Open Outlook'; a.href = phone() || !r.web ? 'ms-outlook://' : r.web; if (!phone()) { a.target = '_blank'; a.rel = 'noopener'; } btn.replaceWith(a); return;
        } else {
          const slug = x.slug, r = await step({ step: what, slug }); b = r.board; draw(); sure = false;
          x = b.links.find((l) => l.slug === slug);
          if (what === 'delete' || !x) { dlg.close(); return; }
          say = what === 'on' ? 'The link is on.' : 'The link is off. It opens your home page now.'; bad = false; sheet(); return;
        }
      } catch (e) { tell(e.message, true); }
      btn.disabled = false;
    }

    const back = () => { if (!document.hidden && !busy && !dlg.open && !(document.activeElement && el.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName))) load(); };
    document.addEventListener('visibilitychange', back); addEventListener('online', back);
    draw(); load();
    return () => { gone = true; document.removeEventListener('visibilitychange', back); removeEventListener('online', back); dlg.remove(); };
  },
};
