# Novak Geospatial Solutions(TM) - Land Intelligence program: New Company Portal (Jan 2, 2027).
# The New Company Portal button. Four steps in one window: the company, its portal's details, a preview, then live and checked.
#
# No page is made or stored for a company. The website draws every one of these portals from its Sample Company Portal, in the
# company's name, logo, colors and font, so a change to the sample is on all of them at once. This program only saves:
#   _portals/previews/<key>/         a preview: portal.json and the logo. Its link works for 14 days and sends nothing
#   <address>-portal/brand/          the company's logo, when the portal goes live
#   _portals/_portals.json           one record for each company. This is what makes a portal live, changed, or off
# and, on this PC:
#   portals.json                     the company's line, so listings published later put their own cards in its portal
#   new_portals\<client>.json        what was typed here, and new_portals\backups\ the record file as it was before each change
# New portals start with the standard prices and the 10% company portal discount. Founding Partner prices are never given here.
# The key is the one the other programs publish with (99_Tools\_secrets\r2_upload_key.ini). It is read, never shown or copied.
#   li_new_portal.py --selftest <picture.png>      a made-up company, no key, no internet: draws the window and stops
#   li_new_portal.py --connection                  reads the list of companies and asks novakgs.com if it is ready. Changes and sends nothing
import os, re, sys, json, time, shutil, hashlib, hmac, secrets, datetime, configparser, urllib.request, urllib.parse, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.dirname(HERE)
SITE = 'https://novakgs.com'
KEYFILE = os.path.join(TOOLS, '_secrets', 'r2_upload_key.ini')
STORE, PREVIEWS = '_portals/_portals.json', '_portals/previews/'
AGENT = 'NovakGS-NewCompanyPortal/1.0'
TAKEN = {'admin', 'sample', 'preview', 'status', 'novak', 'novakgs', 'clients', 'portal', 'portals', 'test', 'exit', 'uchp-ucmlp'}
SLUG = re.compile(r'[a-z0-9][a-z0-9-]{0,38}[a-z0-9]')
COMMON = {'realty', 'realtors', 'realtor', 'real', 'estate', 'land', 'group', 'properties', 'property', 'company', 'co', 'llc', 'inc', 'ltd', 'corp', 'brokerage', 'brokers', 'services', 'and', 'of', 'the'}


class Stop(Exception):
    """Something to put right first. The words are shown as they are."""


def now(): return time.strftime('%Y-%m-%d %H:%M:%S')


def read_json(p):
    try:
        with open(p, encoding='utf-8-sig') as fh: return json.load(fh)
    except (OSError, ValueError): return None


def write_json(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + '.tmp', 'w', encoding='utf-8') as fh: json.dump(d, fh, indent=1, ensure_ascii=False)
    os.replace(p + '.tmp', p)


# ------------------------------------------------------------------------------------------------ the website and its storage
def send(method, url, headers=None, body=None, timeout=60):
    """(status, headers in small letters, bytes). Only a missing connection is an error."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=body, method=method, headers={'User-Agent': AGENT, **(headers or {})}), timeout=timeout) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read()
    except urllib.error.HTTPError as e:
        with e: return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()
    except (urllib.error.URLError, OSError):
        host = urllib.parse.urlsplit(url).hostname or ''
        raise Stop('%s isn\'t answering. Check your internet connection, then press the button again.' % ('novakgs.com' if 'novakgs' in host else 'The website\'s storage')) from None


class Storage:
    """The website's private storage, signed the way the other programs do it."""
    def __init__(s, keyfile=''):
        cp = configparser.ConfigParser(interpolation=None)
        try: ok = cp.read(keyfile or KEYFILE, encoding='utf-8-sig')
        except (configparser.Error, UnicodeDecodeError): ok = []
        r = cp['r2'] if ok and 'r2' in cp else {}
        s.k = {k: (r.get(k) or '').strip() for k in ('account_id', 'access_key_id', 'secret_access_key', 'bucket')}
        if not all(s.k.values()): raise Stop('The upload key your other programs use can\'t be read (99_Tools\\_secrets\\r2_upload_key.ini), so nothing was sent.')
        s.end = (r.get('endpoint') or 'https://%s.r2.cloudflarestorage.com' % s.k['account_id']).rstrip('/')

    def call(s, method, key, body=b'', headers=None):
        host = urllib.parse.urlsplit(s.end).netloc; path = '/%s/%s' % (s.k['bucket'], urllib.parse.quote(key, safe='/-_.~')); t = datetime.datetime.now(datetime.timezone.utc)
        stamp, day = t.strftime('%Y%m%dT%H%M%SZ'), t.strftime('%Y%m%d'); sha = lambda b: hashlib.sha256(b).hexdigest(); digest = sha(body)
        h = {'host': host, 'x-amz-content-sha256': digest, 'x-amz-date': stamp, **{a.lower(): b for a, b in (headers or {}).items()}}; names = sorted(h)
        canon = '\n'.join([method, path, '', ''.join('%s:%s\n' % (n, ' '.join(h[n].split())) for n in names), ';'.join(names), digest]); scope = day + '/auto/s3/aws4_request'
        sign = ('AWS4' + s.k['secret_access_key']).encode()
        for part in (day, 'auto', 's3', 'aws4_request'): sign = hmac.new(sign, part.encode(), hashlib.sha256).digest()
        h['authorization'] = 'AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s' % (s.k['access_key_id'], scope, ';'.join(names), hmac.new(sign, '\n'.join(['AWS4-HMAC-SHA256', stamp, scope, sha(canon.encode())]).encode(), hashlib.sha256).hexdigest())
        h.pop('host'); st, rh, rb = send(method, s.end + path, h, body if method == 'PUT' else None)
        if st in (401, 403): raise Stop('The website\'s storage didn\'t accept the upload key your programs use. Nothing was changed.')
        if st >= 500: raise Stop('The website\'s storage isn\'t answering right now. Try again in a minute.')
        return st, rh, rb

    def get(s, key):
        """(bytes, tag), or (None, '') when there is none."""
        st, h, b = s.call('GET', key)
        if st == 404: return None, ''
        if st != 200: raise Stop('A file on the website couldn\'t be read (answer %d). Nothing was changed.' % st)
        return b, h.get('etag', '')

    def has(s, key):
        st = s.call('HEAD', key)[0]
        if st not in (200, 404): raise Stop('The website\'s storage gave an answer this program doesn\'t know (%d). Nothing was changed.' % st)
        return st == 200

    def put(s, key, data, kind, was=None):
        """Puts a file up and reads it back. was: the tag it must still have ('' = it must not be there yet), so nobody else's change is lost."""
        h = {'content-type': kind}
        if was is not None: h.update({'if-match': was} if was else {'if-none-match': '*'})
        st = s.call('PUT', key, data, h)[0]
        if st in (409, 412): raise Stop('The list of portals was changed somewhere else just now. Press the button again.')
        if st not in (200, 201, 204): raise Stop('A file didn\'t go up (answer %d). Press the button again.' % st)
        if s.get(key)[0] != data: raise Stop('A file didn\'t arrive whole. Press the button again.')


# ------------------------------------------------------------------------------------------------ one company
def squash(t): return re.sub(r'[^a-z0-9]', '', str(t or '').lower())
def dashed(t): return re.sub(r'[^a-z0-9]+', '-', str(t or '').lower().replace('\'', '').replace('\u2019', '')).strip('-')


def suggest(d):
    """A short name, a portal address and a company code from the company's own name."""
    w = [x for x in re.split(r'[\s,]+', d.get('name') or '') if x]
    while len(w) > 1 and (squash(w[-1]) in COMMON or not squash(w[-1])): w.pop()
    while len(w) > 1 and len(' '.join(w)) > 24: w.pop()
    short = ' '.join(w)[:24].strip(); code = squash(d.get('brand')) or squash(short)
    return dict(short=short, slug=dashed(short)[:40].strip('-'), code=(code if 3 <= len(code) <= 20 else squash(short)[:20]))


def problem(d, x, others=None, mine=''):
    """What still has to be filled in or changed ('' = nothing). d: the client's look. x: what was typed. others: the companies already saved."""
    if not d: return 'Pick a client, or press New Client.'
    if not d.get('logos'): return 'This client has no logo yet. Add it with Edit Client.'
    if not (x.get('contact') or '').strip(): return 'Add the contact\'s name.'
    if len(x['contact']) > 60 or len(x.get('role') or '') > 60: return 'The contact\'s name and title can each have up to 60 letters.'
    if not x.get('short'): return 'Add a short name for the company.'
    if len(x['short']) > 24: return 'The short name can have up to 24 letters.'
    if len(x.get('office') or '') > 90: return 'The office line can have up to 90 letters.'
    if not re.fullmatch(r'[A-Za-z0-9]{3,20}', x.get('code') or ''): return 'The company code needs 3 to 20 letters and numbers, with no spaces.'
    if not SLUG.fullmatch(x.get('slug') or ''): return 'The address can have small letters, numbers, and dashes.'
    if x['slug'] in TAKEN: return 'That address is already used on the website. Pick another.'
    for s, r in (others or {}).items():
        if s == mine: continue
        if s == x['slug']: return 'That address belongs to %s.' % r.get('company', 'another company')
        if squash(r.get('code')) == squash(x['code']): return 'That company code belongs to %s.' % r.get('company', 'another company')
    return ''


def pictures(d):
    """({'logo.webp': bytes, 'logo.png': bytes}, width, height): the client's logo, without its empty edge, at most 900 wide and 600 high."""
    import client_setup as CS
    from PyQt6.QtCore import Qt, QBuffer, QIODevice
    try: im = CS.trimmed(CS.load(os.path.join(d['dir'], d['logos'][0]['file'])))
    except (ValueError, OSError, KeyError, IndexError): raise Stop('The client\'s logo can\'t be read. Add it again with Edit Client.') from None
    if im.width() > 900 or im.height() > 600: im = im.scaled(900, 600, Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation)
    if im.width() < 20 or im.height() < 20: raise Stop('The client\'s logo is too small. Add a larger one with Edit Client.')
    out = {}
    for n, kind, q in (('logo.webp', 'webp', 92), ('logo.png', 'png', -1)):
        b = QBuffer(); b.open(QIODevice.OpenModeFlag.WriteOnly)
        if not im.save(b, kind, q) or not b.size(): raise Stop('This PC couldn\'t save the logo as a %s picture.' % kind)
        out[n] = bytes(b.data())
    return out, im.width(), im.height()


def record(d, x, size, key, made=''):
    """What the website keeps for a company (functions/_lib/site-portals.js reads it)."""
    t, p = d['theme'], d['portal_theme']; css = t.get('font_css') or ''
    return dict(company=d['name'], short=x['short'].strip(), code=x['code'].strip(), contact=x['contact'].strip(), role=(x.get('role') or '').strip(), office=(x.get('office') or '').strip(),
                theme=dict(light={k: p['light'][k] for k in ('accent', 'second')}, dark={k: p['dark'][k] for k in ('accent', 'second')}, tint=p['tint'], tint2=p['tint2']),
                font=t.get('font') or 'Roboto', font_css=css if 'wght@' in css else '', logo=dict(width=size[0], height=size[1]), key=key, made=made or time.strftime('%Y-%m-%d'), style=d['id'])


def sign(rec, files):
    """Changes whenever anything a visitor sees changes, so what goes live is always what was previewed."""
    h = hashlib.sha256(json.dumps({k: v for k, v in rec.items() if k not in ('key', 'made', 'off')}, sort_keys=True).encode())
    for n in sorted(files): h.update(files[n])
    return h.hexdigest()[:24]


def address(slug): return '%s/client-portals/%s/' % (SITE, slug)


# ------------------------------------------------------------------------------------------------ the four steps
def saved(st):
    """(the whole record file, its tag). A file that can't be read is never written over."""
    raw, tag = st.get(STORE)
    if raw is None: return dict(v=1, portals={}), ''
    try: d = json.loads(raw.decode('utf-8')); assert isinstance(d['portals'], dict)
    except (ValueError, KeyError, TypeError, AssertionError): raise Stop('The website\'s list of portals can\'t be read, so it was left alone.') from None
    return d, tag


def preview(st, rec, files, slug):
    """Puts a private preview up and opens it once, to be sure it works. -> its address"""
    k = secrets.token_hex(16); base = PREVIEWS + k + '/'
    for n, b in files.items(): st.put(base + n, b, 'image/' + n.rsplit('.', 1)[1])
    st.put(base + 'portal.json', json.dumps(dict(rec, slug=slug), ensure_ascii=False).encode('utf-8'), 'application/json')
    url = '%s/portal-preview/%s/' % (SITE, k); code, _, page = send('GET', url, {'Cache-Control': 'no-cache'})
    if code == 422: raise Stop(page.decode('utf-8', 'replace')[:200])
    if code != 200 or b'nv-pre' not in page: raise Stop('novakgs.com can\'t show company portals from this button yet. Its update has to go live first.')
    return url


def go_live(st, rec, files, slug, backups, say=lambda t: None):
    """Saves the company's record. Nothing that was already there is lost: the file is copied here first, and only this company's part changes."""
    d, tag = saved(st); had = d['portals'].get(slug)
    if had and had.get('key') != rec['key']: raise Stop('That address belongs to %s.' % had.get('company', 'another company'))
    bad = next((r for s, r in d['portals'].items() if s != slug and squash(r.get('code')) == squash(rec['code'])), None)
    if bad: raise Stop('That company code belongs to %s.' % bad.get('company', 'another company'))
    if st.has(slug + '-portal/index.html'): raise Stop('The website already has a portal stored at that address. Pick another address.')
    keep(d, backups); say('Uploading the logo...')
    for n, b in files.items(): st.put('%s-portal/brand/%s' % (slug, n), b, 'image/' + n.rsplit('.', 1)[1])
    say('Saving the portal...'); write(st, d, tag, slug, rec)


def keep(d, backups): write_json(os.path.join(backups, time.strftime('%Y%m%d_%H%M%S_') + '%03d_portals.json' % (time.time() * 1000 % 1000)), d)


def write(st, d, tag, slug, rec): st.put(STORE, json.dumps(dict(d, portals={**d['portals'], slug: rec}), indent=1, ensure_ascii=False).encode('utf-8'), 'application/json', was=tag)


def switch(st, slug, key, off, backups):
    """Turns a live portal off, or back on."""
    d, tag = saved(st); r = d['portals'].get(slug)
    if not r or r.get('key') != key: raise Stop('That portal isn\'t on the website.')
    keep(d, backups); r = {k: v for k, v in r.items() if k != 'off'}; write(st, d, tag, slug, dict(r, off=True) if off else r)


def status(slug, key):
    """What the website says about a portal: {ready, problems, ...}"""
    code, _, b = send('GET', '%s/portal-preview/status/%s?key=%s' % (SITE, slug, key), {'Cache-Control': 'no-cache'})
    if code == 404: return dict(ready=False, waiting=True, problems=[])
    try: assert code == 200; return json.loads(b.decode('utf-8'))
    except (ValueError, AssertionError): raise Stop('novakgs.com couldn\'t check the portal just now. Press Check Again.') from None


def wait(slug, key, say=lambda t: None, seconds=150, every=5, sleep=time.sleep):
    """Asks until the website has the change. It looks for new portals about once a minute."""
    end = time.time() + seconds
    while True:
        r = status(slug, key)
        if r.get('ready') or not r.get('waiting') and not (r.get('off') and not r['ready']): return r
        if time.time() > end: return r
        say('Saved. Waiting for novakgs.com to pick it up. This can take a minute or two...'); sleep(every)


def line(file, d, slug, on, backups):
    """The company's line in portals.json, so a listing published for this client puts its card in the portal. Other lines are never touched."""
    L = read_json(file)
    if not isinstance(L, list): raise Stop('portals.json can\'t be read, so listings won\'t find this portal yet.')
    i = slug + '-portal'; was = next((p for p in L if p.get('id') == i), None); rest = [p for p in L if p.get('id') != i]
    if on:
        styles = sorted(set((was or {}).get('styles', [])) | {d['id']}); brand = [d['brand']] if d.get('brand') else []
        new = dict(id=i, name=d['name'], folder=i, address=address(slug), styles=styles, brands=brand, how='website'); at = L.index(was) if was else len(rest); rest.insert(at, new)
    if rest == L: return
    os.makedirs(backups, exist_ok=True); shutil.copy2(file, os.path.join(backups, time.strftime('%Y%m%d_%H%M%S_') + 'portals.json')); write_json(file, rest)


# ------------------------------------------------------------------------------------------------ the window
def window(styles_dir):
    sys.path.insert(0, HERE)
    import li_app as A
    import client_setup as CS
    from PyQt6.QtCore import QThread, QTimer, pyqtSignal, Qt, QUrl
    from PyQt6.QtGui import QPixmap, QIcon, QDesktopServices
    from PyQt6.QtWidgets import QDialog, QVBoxLayout, QHBoxLayout, QFormLayout, QLineEdit, QLabel, QScrollArea, QWidget, QFrame, QMessageBox, QComboBox
    home = os.path.join(os.path.dirname(styles_dir), 'new_portals'); backups = os.path.join(home, 'backups'); lines = os.path.join(os.path.dirname(styles_dir), 'portals.json')

    class Work(QThread):
        say, done, bad = pyqtSignal(str), pyqtSignal(object), pyqtSignal(str)
        def __init__(s, fn): super().__init__(); s.fn = fn
        def run(s):
            try: s.done.emit(s.fn(s.say.emit))
            except Stop as e: s.bad.emit(str(e))
            except Exception as e: s.bad.emit('Something went wrong (%s: %s). Try again.' % (type(e).__name__, str(e)[:160]))

    class Portal(QDialog):
        FIELDS = [('contact', 'Contact name', ''), ('role', 'Title', 'Broker and Owner'), ('office', 'Office locations', 'Optional, like Portage, Wisconsin'), ('short', 'Short name', 'Shown on the tab: Summit Ridge Listing Pages'), ('code', 'Company code', 'Their agents type this to sign up'), ('slug', 'Portal address', '')]

        def __init__(s, parent=None, style='', live=True, load=True):
            super().__init__(parent); s.setWindowTitle('New Company Portal'); s.resize(900, 900); s.setMinimumWidth(780); s.live = live; s.job = None; s.others = None; s.filling = False; s.note = ''; s.v = {}; s.pic = (None, None)
            if os.path.exists(A.ICON): s.setWindowIcon(QIcon(A.ICON))
            o = QVBoxLayout(s); o.setContentsMargins(0, 0, 0, 0); sc = QScrollArea(); sc.setWidgetResizable(True); sc.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff); o.addWidget(sc); s.scroll = sc; w = QWidget(); w.setObjectName('page'); sc.setWidget(w); v = QVBoxLayout(w); v.setContentsMargins(24, 20, 24, 20); v.setSpacing(14)
            B = lambda t, fn, n='': s.plain(A.button(t, fn, n))
            f, c = A.card(); v.addWidget(f); c.addWidget(A.label('1. The Company', 'h2')); c.addWidget(A.label('New Client reads the company\'s website for its colors and font, and takes the logo, headshot, and contact.', 'muted')); h = QHBoxLayout(); c.addLayout(h)
            s.who = QComboBox(); h.addWidget(s.who, 1); h.addWidget(B('New Client...', lambda: s.client(False))); s.edit = B('Edit Client...', lambda: s.client(True)); h.addWidget(s.edit)
            h = QHBoxLayout(); c.addLayout(h); s.logo = QLabel(); s.logo.setFixedSize(210, 76); s.logo.setAlignment(Qt.AlignmentFlag.AlignCenter); s.logo.setStyleSheet('background:#ffffff;border:1px solid #dde3e8;border-radius:4px'); h.addWidget(s.logo); h.addSpacing(8); s.about = QLabel(); s.about.setTextFormat(Qt.TextFormat.RichText); s.about.setWordWrap(True); h.addWidget(s.about, 1)
            f, c = A.card(); v.addWidget(f); c.addWidget(A.label('2. Their Portal', 'h2')); c.addWidget(A.label('Filled in from the client. Change anything you like.', 'muted')); g = QFormLayout(); c.addLayout(g); s.x = {}
            for k, t, p in s.FIELDS: s.x[k] = e = QLineEdit(); e.setPlaceholderText(p); g.addRow(t, e); e.textChanged.connect(s.changed)
            s.at = A.label('', 'bold'); s.at.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse); c.addWidget(s.at); c.addWidget(A.label('It starts with your standard prices and the 10% company portal discount.', 'muted'))
            f, c = A.card(); v.addWidget(f); c.addWidget(A.label('3. Preview', 'h2')); c.addWidget(A.label('Opens the finished portal in your browser at a private link. Nothing is live, and nothing sent from it goes anywhere.', 'muted')); h = QHBoxLayout(); c.addLayout(h); s.pre = B('Preview the Portal', s.preview); h.addWidget(s.pre); s.again = B('Open It Again', lambda: s.open(s.v.get('preview', {}).get('url')), 'link'); h.addWidget(s.again); h.addStretch(); s.psay = A.label('', 'muted'); c.addWidget(s.psay)
            f, c = A.card(); v.addWidget(f); c.addWidget(A.label('4. Put It Live', 'h2')); s.lsay = A.label('', 'muted'); c.addWidget(s.lsay); s.list = A.label(''); c.addWidget(s.list); h = QHBoxLayout(); c.addLayout(h)
            s.page = B('Open the Portal', lambda: s.open(address(s.v['live']['slug']))); s.adm = B('Open Admin Page', lambda: s.open(SITE + '/clients/admin/')); s.chk = B('Check Again', s.check); s.off = B('Turn Portal Off', s.turn, 'link')
            for b in (s.page, s.adm, s.chk): h.addWidget(b)
            h.addStretch(); h.addWidget(s.off); v.addStretch()
            foot = QFrame(); foot.setObjectName('side'); h = QHBoxLayout(foot); h.setContentsMargins(24, 12, 24, 12); s.msg = A.label('', 'muted'); h.addWidget(s.msg, 1); h.addWidget(B('Close', s.reject)); s.go = B('Put It Live', s.golive, 'main'); h.addWidget(s.go); o.addWidget(foot)
            s.who.currentIndexChanged.connect(s.pick); s.fill(style)
            if load and live: s.look()

        def plain(s, b): b.setAutoDefault(False); return b
        def open(s, u):
            if u: QDesktopServices.openUrl(QUrl(u))

        # ---- the client
        def fill(s, want=''):
            """Every client that can have one: not Novak's own look, and not a client whose portal was made by hand."""
            s.styles = {}; hand = {x for p in (read_json(lines) or []) if p.get('id') != p.get('folder') for x in p.get('styles', [])}
            for i in sorted(os.listdir(styles_dir) if os.path.isdir(styles_dir) else []):
                d = read_json(os.path.join(styles_dir, i, 'style.json'))
                if d and i != 'novak' and i not in hand and not i.startswith('_') and d.get('portal_theme'): d.update(id=i, dir=os.path.join(styles_dir, i)); s.styles[i] = d
            s.who.blockSignals(True); s.who.clear(); s.who.addItem('Pick a client', '')
            for i, d in sorted(s.styles.items(), key=lambda kv: kv[1]['name'].lower()): s.who.addItem(d['name'], i)
            s.who.setCurrentIndex(max(0, s.who.findData(want))); s.who.blockSignals(False); s.pick()

        def d(s): return s.styles.get(s.who.currentData() or '')
        def file(s): return os.path.join(home, s.d()['id'] + '.json')

        def pick(s, *_):
            d = s.d(); s.filling = True; s.note = ''; s.v = (read_json(s.file()) if d else None) or {}; s.pic = (None, None); s.logo.clear(); s.logo.setText('' if d else 'Logo'); s.edit.setEnabled(bool(d and d.get('made')))
            if d:
                try:
                    s.pic = (pictures(d), ''); p = QPixmap(); p.loadFromData(s.pic[0][0]['logo.png']); s.logo.setPixmap(p.scaled(198, 66, Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation))
                except Stop as e: s.pic = (None, str(e))
                c = d.get('contact') or {}; x = {**dict(contact=c.get('name', ''), role=s.title_of(c.get('role', ''), d['name']), office='', **suggest(d)), **(s.v.get('x') or {})}; q = CS.html.escape
                s.about.setText('<b>%s</b><br>%s' % (q(d['name']), '<br>'.join(q(t) for t in (c.get('name', ''), ' \u00b7 '.join(y for y in (c.get('phone'), c.get('email')) if y), re.sub(r'^https?://|/$', '', d.get('website') or '')) if t)))
            else: x = {}; s.about.setText('')
            for k, e in s.x.items(): e.setText(x.get(k, ''))
            s.filling = False; s.draw()

        def title_of(s, role, name): return re.sub(r'[\s,|\u00b7-]*%s\s*$' % re.escape(name), '', role or '', flags=re.I).strip()[:60]

        def client(s, edit):
            w = CS.window(styles_dir)[1](s, s.d() if edit else None)
            if w.exec() and w.saved:
                i = os.path.basename(w.saved); old = s.d() if edit else None
                if old and old['id'] != i and os.path.exists(s.file()) and not os.path.exists(os.path.join(home, i + '.json')): shutil.copy2(s.file(), os.path.join(home, i + '.json'))      # renamed: its portal goes with it
                s.fill(i)

        # ---- what is typed
        def values(s): return {k: re.sub(r'\s+', ' ', e.text()).strip() for k, e in s.x.items()}

        def changed(s, *_):
            if s.filling: return
            if s.d(): s.v['x'] = s.values(); s.keep()
            s.draw()

        def keep(s): write_json(s.file(), s.v)
        def rec(s): L = s.v.get('live') or {}; return record(s.d(), s.values(), s.pic[0][1:], L.get('key') or '0' * 32, L.get('made', ''))
        def key(s): return sign(s.rec(), s.pic[0][0]) + s.values()['slug'] if s.pic[0] else ''

        def why(s):
            """What stands in the way of a preview."""
            return problem(s.d(), s.values(), s.others, (s.v.get('live') or {}).get('slug', '')) or s.pic[1] or ''

        def draw(s):
            d = s.d(); L = s.v.get('live') or {}; busy = bool(s.job); bad = s.why(); x = s.values(); k = '' if bad else s.key(); P = s.v.get('preview') or {}; seen = bool(k) and P.get('sig') == k; same = bool(k) and L.get('sig') == k
            for e in s.x.values(): e.setEnabled(bool(d) and not busy)
            s.x['slug'].setEnabled(bool(d) and not busy and not L); s.who.setEnabled(not busy); s.edit.setEnabled(bool(d and d.get('made')) and not busy)
            s.at.setText('%s%s/' % (address('')[8:-1], x['slug']) if x['slug'] else ''); s.pre.setEnabled(not bad and not busy); s.again.setVisible(seen)
            s.psay.setText(s.note if s.note and not seen else 'The preview matches what is above. Its link works until %s.' % P.get('until', '') if seen else 'Something changed since the last preview. Preview it again.' if P and d and not bad else ''); s.psay.setVisible(bool(s.psay.text()))
            on = bool(L) and not L.get('off')
            for b in (s.page, s.adm): b.setVisible(on and bool(L.get('ok')))
            s.chk.setVisible(bool(L) and not L.get('ok')); s.off.setVisible(bool(L)); s.off.setText('Turn Portal Off' if on else 'Turn Portal Back On')
            for b in (s.chk, s.off): b.setEnabled(not busy)
            s.list.setVisible(on and bool(L.get('ok'))); s.list.setText('\n'.join('\u2713  ' + t for t in ('The portal opens at its address', 'The company code %s opens this portal' % L.get('code', ''), 'Sign-in is on in the app', 'It is on your admin page', 'New listings you publish for %s add their own cards' % (d or {}).get('name', ''))))
            s.lsay.setText(s.v.get('said') or ('The portal goes live only when you press Put It Live and say yes.' if not L else '')); s.lsay.setVisible(bool(s.lsay.text()))
            s.go.setText('Update the Portal' if on else 'Put It Live'); s.go.setEnabled(seen and not same and not busy and not L.get('off'))
            s.msg.setText('Working. Keep this window open...' if busy else bad or ('This portal is off.' if L.get('off') else 'Live and up to date.' if same and L.get('ok') else 'Ready to go live.' if seen and not same else '' if same else 'Next: preview it.'))

        # ---- work that talks to the website
        def down(s):
            """Step 4 is at the bottom: bring it into view when something happens there."""
            b = s.scroll.verticalScrollBar(); QTimer.singleShot(60, lambda: b.setValue(b.maximum()))

        def start(s, fn, done, bad):
            s.job = Work(fn)
            def end(f, a): s.job.wait(); s.job = None; f(a); s.draw()
            s.job.say.connect(lambda t: (s.v.update(said=t), s.draw())); s.job.done.connect(lambda a: end(done, a)); s.job.bad.connect(lambda t: end(bad, t)); s.draw(); s.job.start()

        def test(s):
            if not s.live: QMessageBox.information(s, 'New Company Portal', 'This is a test folder. Nothing in it is ever sent to the website.')
            return not s.live

        def look(s):
            """The companies already on the website, so an address or a code is never used twice. Not being online is fine until Preview."""
            def got(a): s.others = a['portals']
            s.start(lambda say: saved(Storage())[0], got, lambda t: None)

        def preview(s):
            if s.test() or s.why(): return
            r, files, slug, k = s.rec(), s.pic[0][0], s.values()['slug'], s.key(); s.note = 'Making the preview...'; s.v['said'] = ''
            def go(say): st = Storage(); return preview(st, r, files, slug), saved(st)[0]['portals']
            def done(a): s.others = a[1]; s.note = ''; s.v['preview'] = dict(sig=k, url=a[0], at=now(), until=(datetime.date.today() + datetime.timedelta(days=14)).strftime('%B %d, %Y').replace(' 0', ' ')); s.keep(); s.open(a[0])
            def bad(t): s.note = t
            s.start(go, done, bad)

        def golive(s):
            if s.test(): return
            x, d, L = s.values(), s.d(), s.v.get('live') or {}; M = QMessageBox.StandardButton
            t = '%s\n\n%s\n%s\nCompany code: %s\n\n%s' % ('Update this portal?' if L else 'Put this portal live?', d['name'], address(x['slug']), x['code'], 'Everyone who uses it sees the change in a minute or two.' if L else 'Anyone with the company code can then sign up in the app and open it. Nothing is sent to the company: you tell them when you\'re ready.')
            if QMessageBox.question(s, 'New Company Portal', t, M.Yes | M.No, M.No) != M.Yes: return
            r = s.rec(); files, slug, k = s.pic[0][0], x['slug'], s.key(); r['key'] = L.get('key') or secrets.token_hex(16)
            s.v['going'] = s.v.get('going') if (s.v.get('going') or {}).get('slug') == slug else dict(slug=slug, key=r['key'])      # kept first: if the PC stops halfway, the same portal is carried on with
            r['key'] = s.v['going']['key']; s.keep()
            def go(say): go_live(Storage(), r, files, slug, backups, say); return True
            def done(_): s.v.pop('going', None); s.v['live'] = dict(slug=slug, key=r['key'], code=r['code'], made=r['made'], sig=k, at=now(), ok=False); s.v['said'] = 'Saved. Waiting for novakgs.com to pick it up. This can take a minute or two...'; s.keep()
            s.start(go, lambda a: (done(a), s.check()), s.fail); s.down()

        def fail(s, t): s.v['said'] = t; s.keep()

        def check(s):
            L, d = s.v['live'], s.d()
            def go(say):
                r = wait(L['slug'], L['key'], say)
                if r.get('ready'): line(lines, d, L['slug'], not L.get('off'), backups)
                return r
            def done(r):
                L['ok'] = bool(r.get('ready')) and (bool(L.get('off')) or bool(r.get('signIn')))
                s.v['said'] = ('The portal is off. Its address and company code don\'t open anything.' if L.get('off') else 'The portal is live. To see it the way an agent does, sign up at novakgs.com/app with the company code.') if L['ok'] else \
                    'The portal is saved, but novakgs.com hasn\'t picked it up yet. Press Check Again in a minute.' if r.get('waiting') or L.get('off') else 'The portal is live, but sign-in is off in the app right now.' if r.get('ready') else 'The portal is saved, but the website found something: ' + ' '.join(r.get('problems') or [])
                s.keep(); s.down()
            s.start(go, done, s.fail); s.down()

        def turn(s):
            if s.test(): return
            L = s.v['live']; off = not L.get('off'); M = QMessageBox.StandardButton
            if QMessageBox.question(s, 'New Company Portal', ('Turn this portal off?\n\n%s\n\nIts address, company code, and sign-in stop working. Nothing is deleted, and you can turn it back on here.' if off else 'Turn this portal back on?\n\n%s') % address(L['slug']), M.Yes | M.No, M.No) != M.Yes: return
            def done(_): L.update(off=off, ok=False); s.v['said'] = 'Saved. Waiting for novakgs.com...'; s.keep(); s.check()
            s.start(lambda say: switch(Storage(), L['slug'], L['key'], off, backups), done, s.fail)

        def reject(s):
            if s.job and s.job.isRunning() and (s.v.get('said') or '').startswith(('Uploading', 'Saving')): return      # a few seconds: never stopped halfway
            if s.job: s.job.blockSignals(True); s.job.wait(6000); Portal.left = s.job; s.job = None      # a check can end by itself after the window closes
            super().reject()
    return A, Portal


def selftest(picture):
    """Draws the window with a made-up company in a temporary folder. No key, no internet, nothing of Gregg's."""
    import tempfile
    from PyQt6.QtGui import QImage, QPainter, QColor, QFont
    from PyQt6.QtWidgets import QApplication
    sys.path.insert(0, HERE); import li_app as A, client_setup as CS
    app = QApplication.instance() or QApplication(sys.argv[:1]); app.setStyle('Fusion'); app.setStyleSheet(A.QSS); t = tempfile.mkdtemp(prefix='new_portal_test_')
    try:
        st = os.path.join(t, 'page_styles', 'summit-ridge-realty'); os.makedirs(st); write_json(os.path.join(t, 'portals.json'), [])
        im = QImage(900, 260, QImage.Format.Format_ARGB32); im.fill(0); p = QPainter(im); p.setPen(QColor('#7a2e3a')); f = QFont('Georgia'); f.setPixelSize(120); p.setFont(f); p.drawText(im.rect(), 0x84, 'Summit Ridge'); p.end(); im.save(os.path.join(st, 'logo.png'))
        th, po = CS.theme('#7a2e3a', '#1d4e89'); d = dict(name='Summit Ridge Realty & Land Co.', theme=dict(th, font='Lora', font_css='Lora:wght@400;500;600;700'), portal_theme=po, logos=[dict(file='logo.png')], contact=dict(name='Jordan Sample', role='Broker and Owner'), website='https://example.com/', made='2027-01-02'); write_json(os.path.join(st, 'style.json'), d)
        w = window(os.path.join(t, 'page_styles'))[1](None, 'summit-ridge-realty', live=False, load=False); w.show(); app.processEvents(); app.processEvents()
        r = not w.why() and w.values()['slug'] == 'summit-ridge' and sorted(w.pic[0][0]) == ['logo.png', 'logo.webp'] and w.pic[0][0]['logo.webp'][8:12] == b'WEBP'
        w.grab().save(picture); print('New Company Portal self-test: %s%s' % ('passed' if r else 'FAILED', '' if r else ' (%s)' % (w.why() or w.values()))); return 0 if r else 1
    finally: shutil.rmtree(t, ignore_errors=True)


def connection():
    """Can this PC read the website's storage, and is the website ready for the button? Only looks."""
    try:
        n = len(saved(Storage())[0]['portals']); code, _, b = send('GET', SITE + '/client-order/portal-listings.json?folder=none', {'Cache-Control': 'no-cache'})
        if code != 200 or b'"portals"' not in b: raise Stop('novakgs.com can\'t show company portals from this button yet. Its update has to go live first.')
    except Stop as e: print('Connection check: FAILED. %s' % e); return 1
    print('Connection check: passed. Companies saved with this button so far: %d.' % n); return 0


if __name__ == '__main__': sys.exit(connection() if sys.argv[1:] == ['--connection'] else selftest(sys.argv[2]) if sys.argv[1:2] == ['--selftest'] and len(sys.argv) > 2 else 2)
