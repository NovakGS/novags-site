// Small, careful PDF text remover for Novak|GS's own Chromium-made PDFs (Type3 / Type0 fonts, one glyph per Tj).
// It deletes chosen glyph runs from page content streams and writes the change as an incremental update,
// so everything else in the file (pictures, fonts, layout) stays byte-for-byte as it was.

const toStr = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return s; };
const toBytes = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };

async function pipe(u, stream) {
  const r = new Blob([u]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(r).arrayBuffer());
}
const inflate = (u) => pipe(u, new DecompressionStream('deflate'));
const deflate = (u) => pipe(u, new CompressionStream('deflate'));

// ---- tokenizer (object syntax and content streams) ----
const WS = ' \t\r\n\f\0', DELIM = '()<>[]{}/%';
function tokens(s, from = 0, to = s.length) {
  const out = []; let i = from;
  while (i < to) {
    const c = s[i];
    if (WS.includes(c)) { i++; continue; }
    if (c === '%') { while (i < to && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
    const st = i;
    if (c === '/') { i++; while (i < to && !WS.includes(s[i]) && !DELIM.includes(s[i])) i++; out.push({ t: 'name', v: s.slice(st + 1, i), s: st, e: i }); continue; }
    if (c === '(') { let d = 1; i++; while (i < to && d) { if (s[i] === '\\') i++; else if (s[i] === '(') d++; else if (s[i] === ')') d--; i++; } out.push({ t: 'str', v: s.slice(st + 1, i - 1), s: st, e: i }); continue; }
    if (c === '<' && s[i + 1] === '<') { out.push({ t: '<<', s: st, e: i + 2 }); i += 2; continue; }
    if (c === '>' && s[i + 1] === '>') { out.push({ t: '>>', s: st, e: i + 2 }); i += 2; continue; }
    if (c === '<') { const j = s.indexOf('>', i); out.push({ t: 'hex', v: s.slice(i + 1, j).replace(/\s+/g, ''), s: st, e: j + 1 }); i = j + 1; continue; }
    if (c === '[' || c === ']' || c === '{' || c === '}') { out.push({ t: c, s: st, e: i + 1 }); i++; continue; }
    while (i < to && !WS.includes(s[i]) && !DELIM.includes(s[i])) i++;
    const w = s.slice(st, i);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) out.push({ t: 'num', v: Number(w), raw: w, s: st, e: i });
    else out.push({ t: 'op', v: w, s: st, e: i });
    if (i === st) i++;
  }
  return out;
}
// object value parser over a token list
function parseVal(tk, p) {
  const t = tk[p.i++];
  if (t.t === '<<') { const d = {}; while (tk[p.i].t !== '>>') { const k = tk[p.i++].v; d[k] = parseVal(tk, p); } p.i++; return d; }
  if (t.t === '[') { const a = []; while (tk[p.i].t !== ']') a.push(parseVal(tk, p)); p.i++; return a; }
  if (t.t === 'num' && tk[p.i] && tk[p.i].t === 'num' && tk[p.i + 1] && tk[p.i + 1].t === 'op' && tk[p.i + 1].v === 'R') { const r = { ref: t.v }; p.i += 2; return r; }
  if (t.t === 'num') return t.v;
  if (t.t === 'name') return { name: t.v };
  if (t.t === 'str' || t.t === 'hex') return { [t.t]: t.v };
  return { op: t.v };
}

export class Pdf {
  constructor(bytes) {
    this.b = bytes; this.s = toStr(bytes); this.off = {}; this.trailer = null;
    const sx = this.s.lastIndexOf('startxref');
    this.xref = Number(this.s.slice(sx + 9).trim().split(/\s+/)[0]);
    let x = this.xref;
    while (x != null) {
      if (this.s.slice(x, x + 4) !== 'xref') throw new Error('Only classic xref tables are handled');
      let i = x + 4; const tr = this.s.indexOf('trailer', i);
      const lines = this.s.slice(i, tr).trim().split(/\r?\n|\r/); let n = 0, k = 0;
      while (k < lines.length) {
        const [a, c] = lines[k++].trim().split(/\s+/).map(Number);
        for (n = 0; n < c; n++, k++) { const m = lines[k].trim().split(/\s+/); if (m[2] === 'n' && !(a + n in this.off)) this.off[a + n] = Number(m[0]); }
      }
      const tt = tokens(this.s, tr + 7, this.s.indexOf('startxref', tr)); const t = parseVal(tt, { i: 0 });
      if (!this.trailer) this.trailer = t;
      x = t.Prev != null ? t.Prev : null;
    }
  }
  obj(n) {
    const o = this.off[n]; if (o == null) return null;
    const hs = this.s.indexOf('obj', o) + 3; const se = this.s.indexOf('stream', hs), ee = this.s.indexOf('endobj', hs);
    const isStream = se >= 0 && se < ee;
    const tk = tokens(this.s, hs, isStream ? se : ee); const v = parseVal(tk, { i: 0 });
    if (isStream) {
      let ds = se + 6; if (this.s[ds] === '\r') ds++; if (this.s[ds] === '\n') ds++;
      const len = typeof v.Length === 'object' ? this.obj(v.Length.ref) : v.Length;
      return { dict: v, data: this.b.subarray(ds, ds + len) };
    }
    return { dict: v };
  }
  get(v) { return v && v.ref != null ? this.obj(v.ref).dict : v; }
  async streamText(n) {
    const o = this.obj(n); const f = o.dict.Filter;
    const filt = Array.isArray(f) ? f.map((x) => x.name) : f ? [f.name] : [];
    if (filt.some((x) => x !== 'FlateDecode')) throw new Error('Unsupported filter on object ' + n);
    return toStr(filt.length ? await inflate(o.data) : o.data);
  }
  pages() {
    const out = [], walk = (ref) => { const d = this.obj(ref).dict; if (d.Type && d.Type.name === 'Pages') d.Kids.forEach((k) => walk(k.ref)); else out.push({ ref, dict: d }); };
    walk(this.get(this.trailer.Root).Pages.ref); return out;
  }
  async fontMaps(page) {
    const res = this.get(page.dict.Resources), fonts = this.get(res.Font) || {}, out = {};
    for (const k of Object.keys(fonts)) {
      const fd = this.get(fonts[k]); const map = {}; const two = fd.Subtype && fd.Subtype.name === 'Type0';
      if (fd.ToUnicode) {
        const cm = await this.streamText(fd.ToUnicode.ref);
        const hexU = (h) => { let r = ''; for (let i = 0; i < h.length; i += 4) r += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return r; };
        cm.replace(/beginbfchar([\s\S]*?)endbfchar/g, (_, b) => { b.replace(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g, (__, c, u) => { map[parseInt(c, 16)] = hexU(u); }); });
        cm.replace(/beginbfrange([\s\S]*?)endbfrange/g, (_, b) => { b.replace(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g, (__, a, z, u) => { const A = parseInt(a, 16), Z = parseInt(z, 16), U = parseInt(u, 16); for (let c = A; c <= Z; c++) map[c] = String.fromCharCode(U + c - A); }); });
      }
      out[k] = { map, two };
    }
    return out;
  }
  // Text blocks of one page: [{text, glyphs:[{ch,s,e,after:[{s,e,dx}]}], tm:{s,e,nums}}]
  async blocks(page) {
    const cref = Array.isArray(page.dict.Contents) ? null : page.dict.Contents.ref;
    if (cref == null) throw new Error('Pages with several content streams are not handled');
    const s = await this.streamText(cref), fm = await this.fontMaps(page), tk = tokens(s);
    const out = []; let cur = null, font = null, stack = [];
    for (const t of tk) {
      if (t.t !== 'op') { stack.push(t); continue; }
      const op = t.v;
      if (op === 'BT') { cur = { glyphs: [], tm: null, text: '', bad: false }; out.push(cur); }
      else if (op === 'ET') cur = null;
      else if (cur && op === 'Tf') font = stack[0] && stack[0].v;
      else if (cur && op === 'Tm') { if (!cur.glyphs.length && !cur.tm) cur.tm = { s: stack[0].s, e: t.e, nums: stack.map((x) => x.v) }; else { cur.tms = (cur.tms || 0) + 1; const g = cur.glyphs[cur.glyphs.length - 1]; if (g) g.after.push({ s: stack[0].s, e: t.e, dx: 0, dy: NaN }); } }
      else if (cur && op === 'Td') { const g = cur.glyphs[cur.glyphs.length - 1]; const td = { s: stack[0].s, e: t.e, dx: stack[0].v, dy: stack[1].v }; if (g) g.after.push(td); else cur.lead = (cur.lead || []).concat(td); }
      else if (cur && op === 'Tj') {
        const h = stack[0] && stack[0].t === 'hex' ? stack[0].v : null, f = fm[font];
        if (!h || !f) { cur.bad = true; }
        else {
          const w = f.two ? 4 : 2; let ch = '';
          for (let i = 0; i < h.length; i += w) ch += f.map[parseInt(h.slice(i, i + w), 16)] || '�';
          cur.glyphs.push({ ch, s: stack[0].s, e: t.e, n: h.length / w, after: [] }); cur.text += ch;
        }
      } else if (cur && (op === 'TJ' || op === "'" || op === '"')) cur.bad = true;
      stack = [];
    }
    return { src: s, cref, blocks: out };
  }
}

// edits: [{page, context, remove, align:'left'|'right', count}]: context must match the glyph text exactly
// (this generator draws spaces as glyphs too).
export async function stripText(bytes, edits) {
  const pdf = new Pdf(bytes), pages = pdf.pages(), changed = {}, done = [];
  for (const ed of edits) {
    const pg = pages[ed.page]; if (!pg) throw new Error('No page ' + ed.page);
    const key = pg.ref; const info = changed[key] ? changed[key].info : await pdf.blocks(pg);
    if (!changed[key]) changed[key] = { info, cuts: [] };
    const sq = (x) => x, ctx = sq(ed.context), rem = sq(ed.remove), at = ctx.indexOf(rem);
    if (at < 0) throw new Error('remove is not inside context');
    let hits = 0;
    for (const bl of info.blocks) {
      let idx = bl.text.indexOf(ctx);
      while (idx >= 0) {
        if (bl.bad) throw new Error('Block uses text operators this tool does not edit');
        // map character offsets to glyph indices (every glyph here is one character)
        let pos = 0, a = -1, b = -1;
        for (let g = 0; g < bl.glyphs.length; g++) { if (pos === idx + at) a = g; pos += bl.glyphs[g].ch.length; if (pos === idx + at + rem.length) { b = g + 1; break; } }
        if (a < 0 || b < 0) throw new Error('Glyph boundaries do not line up');
        let removed = 0;
        for (let g = a; g < b; g++) {
          const G = bl.glyphs[g]; changed[key].cuts.push([G.s, G.e]);
          if (g < bl.glyphs.length - 1) for (const td of G.after) { if (td.dy !== 0) throw new Error('Removal crosses a line break'); changed[key].cuts.push([td.s, td.e]); removed += td.dx; }
        }
        if (ed.align === 'right') {
          if (a !== 0 || !bl.tm) throw new Error('Right-aligned removal must start the block');
          const n = bl.tm.nums.slice(); n[4] = Math.round((n[4] + removed) * 10000) / 10000;
          changed[key].cuts.push([bl.tm.s, bl.tm.e, n.join(' ') + ' Tm']);
        }
        hits++; done.push({ page: ed.page, removed: rem, shift: removed });
        idx = bl.text.indexOf(ctx, idx + ctx.length);
      }
    }
    if (!hits) throw new Error('Not found on page ' + (ed.page + 1) + ': ' + ed.context);
    if (ed.count != null && hits !== ed.count) throw new Error('Expected ' + ed.count + ' matches, found ' + hits);
  }
  // write each changed content stream as a new version of the same object number
  let tail = '\n'; const base = pdf.b.length, xs = [];
  for (const k of Object.keys(changed)) {
    const { info, cuts } = changed[k];
    cuts.sort((x, y) => y[0] - x[0]);
    let src = info.src;
    for (const c of cuts) src = src.slice(0, c[0]) + (c[2] || '') + src.slice(c[1]);
    const z = toStr(await deflate(toBytes(src)));
    xs.push([info.cref, base + tail.length]);
    tail += info.cref + ' 0 obj\n<</Filter /FlateDecode\n/Length ' + z.length + '>> stream\n' + z + '\nendstream\nendobj\n';
  }
  const xo = base + tail.length;
  tail += 'xref\n' + xs.sort((a, b) => a[0] - b[0]).map(([n, o]) => n + ' 1\n' + String(o).padStart(10, '0') + ' 00000 n \n').join('');
  const T = pdf.trailer;
  tail += 'trailer\n<</Size ' + T.Size + '\n/Root ' + T.Root.ref + ' 0 R' + (T.Info ? '\n/Info ' + T.Info.ref + ' 0 R' : '') + '\n/Prev ' + pdf.xref + '>>\nstartxref\n' + xo + '\n%%EOF\n';
  const out = new Uint8Array(base + tail.length); out.set(pdf.b); out.set(toBytes(tail), base);
  return { bytes: out, done };
}

// Every text block on every page, for checking what a file says
export async function pdfText(bytes) {
  const pdf = new Pdf(bytes), r = [];
  for (const [i, pg] of pdf.pages().entries()) { const { blocks } = await pdf.blocks(pg); r.push({ page: i + 1, blocks: blocks.map((b) => b.text + (b.bad ? ' [!]' : '') + (b.tms ? ' [+' + b.tms + 'Tm]' : '')) }); }
  return r;
}
