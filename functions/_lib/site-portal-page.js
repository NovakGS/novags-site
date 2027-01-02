// Draws a company's portal from the Sample Company Portal (site-portals.js says why). Nothing here keeps a copy of the
// portal: it reads samples/company-portal/index.html and client-order/sample/*.js as they are now, and puts the company's
// name, logo, colors and font where the sample's are.
//
// Each change below says what it expects to find. When the sample is reworded and one isn't there any more, it lands in
// `problems`: tools/portals/check.mjs (run on every website update) stops the update and names the line to fix here, so a
// company never sees "Your Brokerage" on its own portal.
export const MASTER = '/samples/company-portal/';
export const MASTER_SCRIPTS = '/client-order/sample/';
export const SCRIPTS = ['order-hub.js', 'mls-package.js', 'portal-tour.js', 'pricing-fp.js'];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
// dark words on a light color, white on a dark one (WCAG relative luminance)
export function onColor(h) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0556 ? '#fff' : '#12161c';
}

// edits: [what it is, the text or pattern to find, what goes in (text, never a $ pattern), how many it expects at least]
function apply(t, edits, problems, where) {
  for (const [what, find, put, least = 1] of edits) {
    let n = 0;
    if (typeof find === 'string') { const parts = t.split(find); n = parts.length - 1; t = parts.join(typeof put === 'function' ? put(find) : put); }
    else t = t.replace(find, (...m) => { n++; return typeof put === 'function' ? put(...m) : put; });
    if (n < least) problems.push(`${where}: ${what}`);
  }
  return t;
}

/** What a finished page or script must never still say. */
const LEFT = [/Your Brokerage/, /Your Logo/, /sample-logo/, /Your Name, Broker/, /Your Office Loc/, /Sample Company Portal/, /Sample Portal</, /Sample Company,/];
const leftovers = (t, where, problems) => LEFT.forEach((re) => { const m = re.exec(t); if (m) problems.push(`${where}: still says "${m[0].replace(/<$/, '')}"`); });

/** The portal's page. preview: what the New Company Portal button shows before anything is live. */
export function drawPage(src, p, base, { preview = false } = {}) {
  const problems = [], co = esc(p.company), logo = `width="${p.logo.width}" height="${p.logo.height}"`;
  const who = [p.contact, p.role].filter(Boolean).map(esc).join(', ');
  let t = apply(src, [
    ['the title', /<title>Sample Company Portal \|/g, () => `<title>${esc(p.title)} |`],
    ['the description', /<meta name="description" content="[^"]*">/g, () => `<meta name="description" content="${esc(p.title)}, by Novak Geospatial Solutions™.">`],
    // the sample's one listing card; the website puts the company's own here (clients/[[path]].js)
    ['the sample listing card', /<script>window\.NV_LISTINGS=[\s\S]*?<\/script>/g, () => (preview ? '<script>window.NV_LISTINGS=[];window.NV_LISTINGS_TOTAL=0;window.NV_PROJECTS=[];</script>' : '')],
    ['the page scripts', /\/client-order\/sample\/order-hub\.js(\?v=[\w.-]+)?/g, () => `${base}hub/order-hub.js`],
    ['the logo’s size', /(sample-logo\.png"[^>]*?) width="\d+" height="\d+"/g, (m, a) => `${a} ${logo}`, 3],
    ['the logo', /\/samples\/company-portal\/brand\/sample-logo\.(webp|png)/g, (m, e) => `${base}brand/logo.${e}`, 6],
    ['the logo’s name', 'alt="Branded Under Your Logo"', `alt="${co}"`, 2],
    ['the logo’s link', 'aria-label="Your Logo"', `aria-label="${co}"`, 2],
    ['the logo pair’s name', 'aria-label="Your logo and Novak Geospatial Solutions"', `aria-label="${co} and Novak Geospatial Solutions"`],
    ['the badge', /<span class="for"><i><\/i>Sample Portal<\/span>/g, '', 2],
    ['who it is for', /<b>Your Brokerage<\/b><br>Your Name, Broker or Owner<br>Your Office Locations/g, () => `<b>${co}</b><br>${who}${p.office ? `<br>${esc(p.office)}` : ''}`],
    ['who it is for, in the small header', '<span class="uch-co">, Sample Company Portal</span>', ''],
    ['the company’s name', 'Your Brokerage', co],
    ['the introduction', 'This is a sample of the company portal your brokerage gets: one place', `This is the company portal for ${co}: one place`],
    ['the listings review', /<h2>What I Saw in Your Listings<\/h2>\s*<p class="body">In your own portal, this section[\s\S]*?<\/p>/g, '<h2>Which of Your Listings Fit</h2>'],
    ['the note under What You Get', /<p class="note">This tab is a sample\.[^<]*<\/p>/g, () => `<p class="note">The pictures on this tab are from a sample listing. Your finished listings go under ${esc(p.tab)}.</p>`],
    ['the thermal question', 'Was the thermal flight flown on this property?', 'Is the thermal flight flown on my property?'],
    ['the thermal answer', /<p>Yes\. The thermal map and deer count on the sample listing come from[^<]*<\/p>/g, '<p>Yes. Your thermal map and deer count come from Matrice 4T night flights of your own property, and your aerial is flown with the Matrice 4E. The pictures in this portal are from a sample listing.</p>'],
    ['the portal’s own address', '/samples/company-portal/', base, 8],
  ], problems, 'The page');
  // a preview isn't a visit: no visitor counting on it
  if (preview) t = apply(t, [['the visitor counting', /<script[^>]*src="(?:https:\/\/www\.googletagmanager\.com|\/_ov\/)[^>]*><\/script>/g, '', 2]], problems, 'The page');
  // the website adds the phone layout to every portal page itself, and the newest version to its style sheet
  if (!preview) {
    t = apply(t, [
      ['the phone layout', /<link rel="stylesheet" href="\/phone\/v1\/phone\.css[^"]*"><script src="\/phone\/v1\/phone\.js[^"]*"><\/script>/g, ''],
      ['the style sheet', /(\/client-order\/order-hub\.css)\?v=[\w.-]+/g, (m, a) => a],
    ], problems, 'The page');
  }
  leftovers(t, 'The page', problems);
  return { text: t, problems };
}

/** One of the portal's scripts. */
export function drawScript(name, src, p, base, { preview = false } = {}) {
  const problems = [], where = name, { light: l, dark: d } = p.theme, plain = p.company, path = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\//g, '\\/');
  const fontCss = p.fontCss || `${p.font.replace(/ /g, '+')}:wght@400;500;600;700;800`;
  let edits = [];
  if (name === 'order-hub.js') {
    edits = [
      ['the dark colors', /--or:#8fb0cf;--or-rgb:143,176,207;--on-or:#12161c;--blue:#f39a5c;--blue-rgb:243,154,92/g, () => `--or:${d.accent};--or-rgb:${rgb(d.accent)};--on-or:${onColor(d.accent)};--blue:${d.second};--blue-rgb:${rgb(d.second)}`, 2],
      ['the light colors', /--or:#1F3444;--or-rgb:31,52,68;--on-or:#fff;--blue:#e8711a;--blue-rgb:232,113,26/g, () => `--or:${l.accent};--or-rgb:${rgb(l.accent)};--on-or:${onColor(l.accent)};--blue:${l.second};--blue-rgb:${rgb(l.second)}`],
      ['the tint', "'#edf1f5'", `'${p.theme.tint}'`], ['the lighter tint', "'#f6f8fa'", `'${p.theme.tint2}'`],
      ['the button color', 'var(--or,#1F3444)', `var(--or,${l.accent})`, 2],
      ['the font file', 'family=Roboto:wght@400;500;600;700;800&display', `family=${fontCss}&display`],
      ['the color words', "'navy column'", "'highlighted column'"],
      ['the sentence about the brand', 'branded for Your Brokerage.', `branded for ${plain.replace(/\.$/, '')}.`],
      ['the company’s name', 'Your Brokerage', plain, 4],
      ['the window title', "'Sample Company Portal |", `'${p.title} |`],
      ['the listings tab', "tab.textContent = 'Your Listing Pages'", `tab.textContent = '${p.tab}'`],
      ['the listings headings', /(<p class="kick">|<h1 class="uc-h">)Your Listing Pages</g, (m, a) => `${a}${p.tab}<`, 2],
      // tests of the page's address: this portal's in place of the sample's. The ones that start with ^ make the Request
      // form send nothing, so on a real portal they stay as they are and never match
      ['the address tests', /([^^])\\\/samples\\\/company-portal\\\//g, (m, a) => `${a}${path}`, 2],
    ];
    if (preview) edits.push(
      ['the address tests that send nothing', /\^\\\/samples\\\/company-portal\\\//g, () => `^${path}`, 2],
      ['the sample tests', /\/\^\\\/samples\\\/\//g, () => `/^${path}/`, 2],
      ['the request’s heading', 'This Is a Sample Request', 'This Is a Preview'],
      ['the request’s note', /This is a sample portal, so nothing was sent\. To request[^']*?\(608\) 820-0224\./g, 'This is a preview, so nothing was sent. On the live portal, the request goes to Novak Geospatial Solutions™.'],
      ['the sign-out note', /This is a sample portal, so there\\u2019s nothing to sign out of\. In your company\\u2019s portal, Sign Out/g, 'This is a preview, so there\\u2019s nothing to sign out of. On the live portal, Sign Out'],
    );
  } else if (name === 'portal-tour.js') {
    edits = [
      ['the light color', 'var(--or,#1F3444)', `var(--or,${l.accent})`], ['the dark color', 'var(--or,#8fb0cf)', `var(--or,${d.accent})`, 4],
      ['the listings tab', "'Your Listing Pages'", `'${p.tab}'`],
      // "Summit Ridge Land Co." brings its own period
      ...(/\.$/.test(plain) ? [['the welcome’s period', "esc(c) + '</b>. '", "esc(c) + '</b> '"]] : []),
      ...(preview ? [['the address test', /\^\\\/samples\\\/company-portal\\\//g, () => `^${path}`], ['its wording', "'a sample of the portal'", "'a preview of the portal'"]] : []),
    ];
  }
  let t = apply(src, edits, problems, where);
  if (p.font !== 'Roboto') {
    // the font's name where the sample names Roboto for its own look (the pattern that finds Roboto in the page stays)
    t = t.replace(/(["'])Roboto\1(?=[,";}]|\))/g, (m, q) => `${q}${p.font}${q}`).replace(/\\'Roboto\\'/g, `\\'${p.font}\\'`);
    if (name === 'order-hub.js' && !t.includes(`\\'${p.font}\\',Helvetica`)) problems.push(`${where}: the font`);
  }
  leftovers(t, where, problems);
  return { text: t, problems };
}
