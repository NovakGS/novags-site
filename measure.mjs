export const measure = () => {
  const R = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  const stage = document.querySelector('.stage') || document.querySelector('.mapwrap'); const sr = R(stage);
  const stack = document.getElementById('stack');
  // every control on top of the map: what sits above it at a grid of points
  const ctl = []; const seen = new Set();
  const skip = (e) => !e || stack.contains(e) || e.contains(stack);
  for (let y = sr[1] + 3; y < sr[3]; y += 6) for (let x = sr[0] + 3; x < sr[2]; x += 6) { let e = document.elementFromPoint(x, y); if (skip(e)) continue; while (e.parentElement && !e.parentElement.contains(stack)) e = e.parentElement; }
  const labs = [...document.querySelectorAll('.pw-ly-svg.pw-near text')].filter(t => t.getClientRects().length && t.textContent.trim());
  const out = []; for (const t of labs) { const r = R(t); if (r[2] < sr[0] || r[0] > sr[2] || r[3] < sr[1] || r[1] > sr[3]) continue; if (/ ft$/.test(t.textContent) && !/Bedrock/.test(t.textContent)) continue; if (/Perimeter/.test(t.textContent)) continue;
    const hid = new Set(); let n = 0, k = 0; for (let y = r[1] + 2; y < r[3]; y += 3) for (let x = r[0] + 2; x < r[2]; x += 4) { k++; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { n++; hid.add('OFF'); continue; } const e = document.elementsFromPoint(x, y).find(z => !stack.contains(z)); if (!skip(e)) { n++; hid.add((e.closest('[id]')?.id || '') + '.' + String(e.className.baseVal ?? e.className).slice(0, 22)); } }
    out.push([t.textContent, r.join(','), k ? Math.round(100 * n / k) + '%' : '', [...hid].join('|').slice(0, 90)].join(' ; ')); }
  return { sr, out };
};
