(function () {
var INF='00000401000501010601010802010a02020c02020e03021004031204031405041706041907051b08051d09061f0a07220b07240c08260d08290e092b10092d110a30120a32140b34150b37160b39180c3c190c3e1b0c411c0c431e0c451f0c48210c4a230c4c240c4f260c51280b53290b552b0b572d0b592f0a5b310a5c320a5e340a5f3609613809623909633b09643d09653e0966400a67420a68440a68450a69470b6a490b6a4a0c6b4c0c6b4d0d6c4f0d6c510e6c520e6d540f6d550f6d57106e59106e5a116e5c126e5d126e5f136e61136e62146e64156e65156e67166e69166e6a176e6c186e6d186e6f196e71196e721a6e741a6e751b6e771c6d781c6d7a1d6d7c1d6d7d1e6d7f1e6c801f6c82206c84206b85216b87216b88226a8a226a8c23698d23698f24699025689225689326679526679727669827669a28659b29649d29649f2a63a02a63a22b62a32c61a52c60a62d60a82e5fa92e5eab2f5ead305dae305cb0315bb1325ab3325ab43359b63458b73557b93556ba3655bc3754bd3853bf3952c03a51c13a50c33b4fc43c4ec63d4dc73e4cc83f4bca404acb4149cc4248ce4347cf4446d04545d24644d34743d44842d54a41d74b3fd84c3ed94d3dda4e3cdb503bdd513ade5238df5337e05536e15635e25734e35933e45a31e55c30e65d2fe75e2ee8602de9612bea632aeb6429eb6628ec6726ed6925ee6a24ef6c23ef6e21f06f20f1711ff1731df2741cf3761bf37819f47918f57b17f57d15f67e14f68013f78212f78410f8850ff8870ef8890cf98b0bf98c0af98e09fa9008fa9207fa9407fb9606fb9706fb9906fb9b06fb9d07fc9f07fca108fca309fca50afca60cfca80dfcaa0ffcac11fcae12fcb014fcb216fcb418fbb61afbb81dfbba1ffbbc21fbbe23fac026fac228fac42afac62df9c72ff9c932f9cb35f8cd37f8cf3af7d13df7d340f6d543f6d746f5d949f5db4cf4dd4ff4df53f4e156f3e35af3e55df2e661f2e865f2ea69f1ec6df1ed71f1ef75f1f179f2f27df2f482f3f586f3f68af4f88ef5f992f6fa96f8fb9af9fc9dfafda1fcffa4',STC='00000a00000b01000d02000f03001004001205001406001607001708001909001b0a001c0b001e0c00200d00220e00230f002510002710002911002a12002c13002e14002f1500311600331700351800361900381a003a1b003c1c003d1d003f1e00411f004220004420004621004822004923004b24004d25004f2600502700522800542900552a00572b00592c005b2d005c2e005e2f006030006230006331006532006733006834006a35006c36006e37006f3800713900733a00743b00763c00773e00774000764201754401754601744801744a02734c02724e027250037152037054037057046f59046f5b046e5d056d5f056d61056c63066b65066b67066a69066a6b07696d07686f07687108677308667508667709657909657b09647d0a637f0a63810a62830b61850b61870b608a0c608c0c5f8e0c5e900c5e920d5d940d5c960d5c980e5b9a0e5a9c0e5a9e0f59a00f59a20f58a41057a61057a81056aa1155ac1155ae1154b01154b21253b41252b61252b81351ba1350bc1350be144fbf164ec0184dc11a4cc11b4bc21d4ac31f49c42048c52248c62447c72646c72745c82944c92b43ca2d42cb2e41cc3040cd323fcd333ece353dcf373cd0393bd13a3ad23c39d33e38d43f38d44137d54336d64535d74634d84833d94a32da4c31da4d30db4f2fdc512edd522dde542cdf562be0582ae05929e15b28e25d28e35f27e46026e56225e66424e66523e76722e86921e96b20ea6c1feb6e1eec701ded721ced731bee751aef7719f07818f17a18f27c17f37e16f37f15f48114f58315f58516f58817f58a19f68c1af68e1bf6901df6921ef79520f79721f79922f79b24f79d25f8a027f8a228f8a429f8a62bf9a82cf9ab2df9ad2ff9af30fab132fab333fab634fab836faba37fbbc39fbbe3afbc13bfbc33dfcc53efcc73ffcc941fccb42fdce44fdd045fdd246fdd448fdd649fed94bfedb4cfedd4dfedf4fffe153ffe35affe462ffe669ffe771fee879ffea80ffeb88ffed8fffee97fff09ffff1a6fff3aefff4b5fff6bdfff7c5fff9ccfffad4fffcdbfffde3ffffeb',TUR='30123b32154333184a341b51351e5836215f37246638276d392a733a2d793b2f803c32863d358b3e38913f3b973f3e9c4040a24143a74146ac4249b1424bb5434eba4451bf4454c34456c74559cb455ccf455ed34661d64664da4666dd4669e0466be3476ee64771e94773eb4776ee4778f0477bf2467df44680f64682f84685fa4687fb458afc458cfd448ffe4391fe4294ff4196ff4099ff3e9bfe3d9efe3ba0fd3aa3fc38a5fb37a8fa35abf833adf731aff52fb2f42eb4f22cb7f02ab9ee28bceb27bee925c0e723c3e422c5e220c7df1fc9dd1ecbda1ccdd81bd0d51ad2d21ad4d019d5cd18d7ca18d9c818dbc518ddc218dec018e0bd19e2bb19e3b91ae4b61ce6b41de7b21fe9af20eaac22ebaa25eca727eea42aefa12cf09e2ff19b32f29835f39438f4913cf58e3ff68a43f78746f8844af8804ef97d52fa7a55fa7659fb735dfc6f61fc6c65fd6969fd666dfe6271fe5f75fe5c79fe597dff5680ff5384ff5188ff4e8bff4b8fff4992ff4796fe4499fe429cfe409ffd3fa1fd3da4fc3ca7fc3aa9fb39acfb38affa37b1f936b4f836b7f735b9f635bcf534bef434c1f334c3f134c6f034c8ef34cbed34cdec34d0ea34d2e935d4e735d7e535d9e436dbe236dde037dfdf37e1dd37e3db38e5d938e7d739e9d539ebd339ecd13aeecf3aefcd3af1cb3af2c93af4c73af5c53af6c33af7c13af8be39f9bc39faba39fbb838fbb637fcb336fcb136fdae35fdac34fea933fea732fea431fea130fe9e2ffe9b2dfe992cfe962bfe932afe9029fd8d27fd8a26fc8725fc8423fb8122fb7e21fa7b1ff9781ef9751df8721cf76f1af66c19f56918f46617f36315f26014f15d13f05b12ef5811ed5510ec530feb500eea4e0de84b0ce7490ce5470be4450ae2430ae14109df3f08dd3d08dc3b07da3907d83706d63506d43305d23105d02f05ce2d04cc2b04ca2a04c82803c52603c32503c12302be2102bc2002b91e02b71d02b41b01b21a01af1801ac1701a91601a71401a41301a112019e10019b0f01980e01950d01920b018e0a018b09028808028507028106027e05027a0403';
/* Thermal palette switch for the listing map: recolors the night thermal picture in the browser.
   The picture holds colors, not temperatures, so each color is matched back to its place on the
   colder-to-warmer scale and redrawn in the chosen palette. Nothing is uploaded or saved. */
(function () {
  var stack = document.querySelector('[data-k="thermal"].tl');
  var mkey = document.getElementById('mkey');
  if (!stack || !mkey) return;
  function lut(h) { var a = new Uint8Array(768); for (var i = 0; i < 768; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  var SRC = { inferno: lut(INF), stitch: lut(STC) };
  var gray = new Uint8Array(768), grayR = new Uint8Array(768);
  for (var i = 0; i < 256; i++) { gray[i * 3] = gray[i * 3 + 1] = gray[i * 3 + 2] = i; grayR[i * 3] = grayR[i * 3 + 1] = grayR[i * 3 + 2] = 255 - i; }
  var PALS = [
    { id: 'iron', name: 'Ironbow', lut: null, grad: 'linear-gradient(90deg,#00000a,#1e0041,#3c0077,#7d0a63,#be144f,#da4c31,#f58315,#fcc941,#ffffeb)' },
    { id: 'white', name: 'White Hot', lut: gray, grad: 'linear-gradient(90deg,#000,#fff)' },
    { id: 'black', name: 'Black Hot', lut: grayR, grad: 'linear-gradient(90deg,#fff,#000)' },
    { id: 'rainbow', name: 'Rainbow', lut: lut(TUR), grad: 'linear-gradient(90deg,#30123b,#4669e0,#2ab9ee,#2ff19b,#a1fd3d,#ecd13a,#fb8122,#d23105,#7a0403)' }
  ];
  var cur = PALS[0], cube = null, fit = null, cache = {}, idxCache = new WeakMap();
  function nearest(src, r, g, b) {
    var best = 0, bd = 1e9;
    for (var k = 0; k < 256; k++) { var dr = src[k * 3] - r, dg = src[k * 3 + 1] - g, db = src[k * 3 + 2] - b, d = dr * dr + dg * dg + db * db; if (d < bd) { bd = d; best = k; } }
    return [best, bd];
  }
  function pickSource(data) {   // which colder-to-warmer scale the picture was drawn with
    var res = {};
    Object.keys(SRC).forEach(function (n) {
      var s = SRC[n], tot = 0, cnt = 0;
      for (var p = 0; p < data.length; p += 4 * 97) { if (data[p] + data[p + 1] + data[p + 2] < 12) continue; tot += Math.sqrt(nearest(s, data[p], data[p + 1], data[p + 2])[1]); cnt++; }
      res[n] = cnt ? tot / cnt : 1e9;
    });
    var n = res.inferno <= res.stitch ? 'inferno' : 'stitch';
    fit = { source: n, avgColorError: Math.round(res[n] * 10) / 10, other: Math.round(res[n === 'inferno' ? 'stitch' : 'inferno'] * 10) / 10 };
    var s = SRC[n]; cube = new Uint8Array(32768);
    for (var r = 0; r < 32; r++) for (var g = 0; g < 32; g++) for (var b = 0; b < 32; b++) cube[(r << 10) | (g << 5) | b] = nearest(s, r * 8 + 4, g * 8 + 4, b * 8 + 4)[0];
    window.__thermalPaletteFit = fit;
  }
  function orig(img) { if (!img.dataset.tpo) img.dataset.tpo = img.getAttribute('src'); return img.dataset.tpo; }
  function recolor(img) {
    var o = orig(img);
    if (!cur.lut) { if (img.getAttribute('src') !== o) img.src = o; return; }
    var key = o + '|' + cur.id;
    if (cache[key]) { if (img.src !== cache[key]) img.src = cache[key]; return; }
    if (img.getAttribute('src') !== o || !img.complete || !img.naturalWidth) { img.dataset.tpWant = '1'; if (img.getAttribute('src') !== o) img.src = o; return; }
    var w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0);
    var d = x.getImageData(0, 0, w, h), px = d.data, idx = idxCache.get(img);
    if (!cube) pickSource(px);
    if (!idx || idx.src !== o) {
      idx = new Uint8Array(w * h);
      for (var p = 0, q = 0; q < idx.length; p += 4, q++) idx[q] = cube[((px[p] >> 3) << 10) | ((px[p + 1] >> 3) << 5) | (px[p + 2] >> 3)];
      idx.src = o; idxCache.set(img, idx);
    }
    var L = cur.lut, want = cur.id;
    for (var p2 = 0, q2 = 0; q2 < idx.length; p2 += 4, q2++) { var k = idx[q2] * 3; px[p2] = L[k]; px[p2 + 1] = L[k + 1]; px[p2 + 2] = L[k + 2]; px[p2 + 3] = 255; }
    x.putImageData(d, 0, 0);
    c.toBlob(function (bl) {
      if (!bl) return; var u = URL.createObjectURL(bl); cache[o + '|' + want] = u;
      if (cur.id === want) { img.dataset.tpWant = ''; img.src = u; }
    }, 'image/jpeg', 0.92);
  }
  function onLoad(e) {
    var img = e.target; if (!img || img.tagName !== 'IMG') return;
    if (img.dataset.tpWant === '1' && img.getAttribute('src') === img.dataset.tpo) recolor(img);
  }
  stack.addEventListener('load', onLoad, true);
  function all() { return Array.prototype.slice.call(stack.querySelectorAll('img')); }
  function hook(img) { orig(img); if (cur.lut && !(img.src || '').startsWith('blob:')) recolor(img); }
  new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.tagName === 'IMG') hook(n); else if (n.querySelectorAll) n.querySelectorAll('img').forEach(hook); }); }); })
    .observe(stack, { childList: true, subtree: true });
  all().forEach(function (img) { orig(img); });

  var css = document.createElement('style');
  css.textContent = '.tp-sw{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center}' +
    '.tp-sw button{font:600 11px/1 "Open Sans","Helvetica Neue",Helvetica,Roboto,Arial,sans-serif;letter-spacing:.04em;padding:5px 8px;border-radius:6px;border:1px solid var(--edge2,#d0d5da);background:#fff;color:var(--ink,#2a2a2a);cursor:pointer;white-space:nowrap}' +
    '.tp-sw button:hover{border-color:var(--or,#e8711a)}' +
    '.tp-sw button[aria-pressed="true"]{background:var(--or,#e8711a);border-color:var(--or,#e8711a);color:#fff}' +
    '.tp-sw .tp-l{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#6b7280);margin-right:2px}' +
    '.tp-busy{font-size:11.5px;color:var(--muted,#6b7280)}';
  document.head.appendChild(css);

  function sideKey() { var b = document.querySelector('.row input[data-k="thermal"]'); return b && b.parentNode.querySelector('i.key'); }
  function decorate() {
    var sk = sideKey(); if (sk && sk.style.background !== cur.grad) sk.style.background = cur.grad;
    Array.prototype.forEach.call(mkey.querySelectorAll('.mkr'), function (r) {
      var h = r.querySelector('h5'); if (!h || !/thermal/i.test(h.textContent)) return;
      var i = r.querySelector('span > i'); if (i && i.style.background !== cur.grad) i.style.background = cur.grad;
      var sw = r.querySelector('.tp-sw');
      if (!sw) {
        sw = document.createElement('span'); sw.className = 'tp-sw'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Thermal color palette');
        sw.innerHTML = '<span class="tp-l">Palette</span>' + PALS.map(function (p) { return '<button type="button" data-tp="' + p.id + '">' + p.name + '</button>'; }).join('');
        r.appendChild(sw);
      }
      Array.prototype.forEach.call(sw.querySelectorAll('button'), function (b) { var on = b.getAttribute('data-tp') === cur.id ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
      if (/[?&]tpdebug/.test(location.search) && fit && !r.querySelector('.tp-busy')) { var dbg = document.createElement('span'); dbg.className = 'tp-busy'; dbg.textContent = 'fit ' + fit.source + ' ' + fit.avgColorError + ' (other ' + fit.other + ')'; r.appendChild(dbg); }
    });
  }
  // the same switch in the left pane's Thermal Map & Deer Count card, above the report button (Gregg, Dec 15)
  function leftSw() {
    var mcb = document.querySelector('.mapcard[data-view="thermal"] .mcb'); if (!mcb) return;
    var sw = mcb.querySelector('.tp-sw');
    if (!sw) {
      sw = document.createElement('div'); sw.className = 'tp-sw tp-left'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Thermal color palette');
      sw.innerHTML = '<span class="tp-l">Thermal Palette</span>' + PALS.map(function (p) { return '<button type="button" data-tp="' + p.id + '">' + p.name + '</button>'; }).join('');
      var btn = mcb.querySelector('.mc-btn'); mcb.insertBefore(sw, btn || mcb.firstChild);
    }
    Array.prototype.forEach.call(sw.querySelectorAll('button'), function (b) { var on = b.getAttribute('data-tp') === cur.id ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
  }
  var css2 = document.createElement('style');
  css2.textContent = '.tp-left{display:flex;gap:6px;margin:12px 0 14px}.tp-left .tp-l{flex-basis:100%;font-weight:800;color:var(--ink,#2a2a2a)}.tp-left button{font-size:12px;padding:7px 10px}';
  document.head.appendChild(css2);
  var _dec = decorate; decorate = function () { _dec(); leftSw(); };
  new MutationObserver(decorate).observe(mkey, { childList: true, subtree: true });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.tp-sw [data-tp]'); if (!b) return;
    var p = PALS.filter(function (x) { return x.id === b.getAttribute('data-tp'); })[0]; if (!p || p === cur) return;
    cur = p; decorate();
    setTimeout(function () { all().forEach(recolor); setTimeout(decorate, 50); }, 0);
  });
  decorate();
})();
})();

/* Quick Views: no Thermal & Deer button (Gregg, Dec 15); the Thermal Map & Deer Count card in the left pane
   opens the thermal view. The button stays in the page, hidden, because that card clicks it. */
(function () { var s = document.createElement('style'); s.textContent = '.qv .pre[data-p="thermal,deer,springs,boundary"]{display:none!important}'; document.head.appendChild(s); })();
