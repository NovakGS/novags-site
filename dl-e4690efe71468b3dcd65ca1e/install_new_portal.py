# Novak Geospatial Solutions(TM) - puts the New Company Portal button into the Land Intelligence program (Jan 2, 2027).
#   install_new_portal.py <land_intel_program folder> --check      changes nothing: says whether it would fit
#   install_new_portal.py <land_intel_program folder> --install    makes a backup, installs, tests, and puts everything back if anything fails
#   install_new_portal.py <land_intel_program folder> --undo       puts the files back as they were before the install
# Each line it changes has to be there exactly once, as expected. If one isn't, nothing is changed.
import os, re, sys, json, shutil, subprocess, py_compile, hashlib

HERE = os.path.dirname(os.path.abspath(__file__)); NEW = 'li_new_portal.py'; TAG = '.bak-20270102-newportal'
EDITS = {
    'li_app.py': [
        ("self.qb = button('Quote Requests', self.quotes); s.addWidget(self.qb)\n",
         "self.qb = button('Quote Requests', self.quotes); s.addWidget(self.qb); s.addWidget(button('New Company Portal', self.company_portal))\n"),
        ("    def new(self):\n",
         "    def company_portal(self):\n"
         "        \"\"\"New Company Portal (li_new_portal.py): a company's portal from its details, previewed, then live.\"\"\"\n"
         "        import li_new_portal as NP\n"
         "        NP.window(WP.STYLES)[1](self, live=self.live).exec()\n\n"
         "    def new(self):\n"),
        ("self.newp = button('Preview a New Portal for This Client', self.portal_page)", "self.newp = button('New Company Portal...', self.new_portal)"),
        ("    def portal_page(self):\n",
         "    def new_portal(self):\n"
         "        \"\"\"The New Company Portal window, on this job's client. A portal made there shows up in the list here.\"\"\"\n"
         "        import li_new_portal as NP\n"
         "        k, pk = self.style_.currentData(), self.portal.currentData(); NP.window(WP.STYLES)[1](self, k, LIP.norm(self.pr.root) == LIP.norm(os.path.dirname(LIP.TOOLS))).exec(); self.styles = WP.styles()\n"
         "        for box, first, items, was in ((self.style_, [], [(d['label'], i) for i, d in self.styles.items()], k), (self.portal, [('No company portal: publish the page only', 'none')], [(d['name'], i) for i, d in WP.PT.portals().items()], pk)):\n"
         "            box.blockSignals(True); box.clear()\n"
         "            for t, i in first + items: box.addItem(t, i)\n"
         "            box.setCurrentIndex(max(0, box.findData(was))); box.blockSignals(False)\n"
         "        self.restyle()\n\n"
         "    def portal_page(self):\n"),
    ],
    'li_portal.py': [("urllib.request.Request(READY, headers=", "urllib.request.Request(READY + '?folder=' + p['folder'], headers=")],
}
NOTE = ("\n## New Company Portal (version %s, Jan 2, 2027)\n"
        "The New Company Portal button (sidebar, and Company Portal in a page's setup) makes a company's portal: pick or add the client, check the details, preview, then Put It Live. "
        "li_new_portal.py. The website draws these portals from its Sample Company Portal, so a change to the sample is on all of them; nothing is built or stored here but the company's details (new_portals\\) "
        "and its line in portals.json. Turn Portal Off is in the same window. li_portal_page.py and page_master\\portal (the Dec 18 on-this-PC preview) are no longer used by any button.\n"
        "To take it out again: install_new_portal.py <this folder> --undo.\n")


class Stop(Exception): pass


def text(p):
    with open(p, encoding='utf-8', newline='') as fh: t = fh.read()
    crlf = '\r\n' in t
    if crlf and t.count('\n') != t.count('\r\n'): raise Stop('%s mixes two kinds of line endings. Nothing was changed.' % os.path.basename(p))
    return t.replace('\r\n', '\n'), crlf


def put(p, t, crlf):
    with open(p + '.new', 'w', encoding='utf-8', newline='') as fh: fh.write(t.replace('\n', '\r\n') if crlf else t)
    os.replace(p + '.new', p)


def plan(at):
    """{file: (new text, crlf)}. Stops when anything isn't as expected."""
    if os.path.exists(os.path.join(at, NEW)): raise Stop('New Company Portal is already installed here.')
    out = {}
    for f, edits in EDITS.items():
        t, crlf = text(os.path.join(at, f))
        for old, new in edits:
            if t.count(old) != 1: raise Stop('%s has changed since this was written: %r is there %d times, not once. Nothing was changed.' % (f, old.strip()[:80], t.count(old)))
            t = t.replace(old, new)
        out[f] = (t, crlf)
    t, crlf = text(os.path.join(at, 'li_project.py')); m = re.findall(r"(?m)^VERSION = '(\d+)\.(\d+)'", t)
    if len(m) != 1: raise Stop('The version line in li_project.py isn\'t as expected. Nothing was changed.')
    v = '%s.%d' % (m[0][0], int(m[0][1]) + 1); out['li_project.py'] = (re.sub(r"(?m)^VERSION = '\d+\.\d+'", "VERSION = '%s'" % v, t), crlf)
    t, crlf = text(os.path.join(at, 'README.md')); out['README.md'] = (t.rstrip('\n') + '\n' + NOTE % v, crlf)
    for need in ('client_setup.py', 'portals.json', 'page_styles'):
        if not os.path.exists(os.path.join(at, need)): raise Stop('%s is missing. Nothing was changed.' % need)
    if not isinstance(json.load(open(os.path.join(at, 'portals.json'), encoding='utf-8-sig')), list): raise Stop('portals.json isn\'t as expected. Nothing was changed.')
    return out, v


def busy():
    if os.name != 'nt': return ''
    c = "@(Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" | Where-Object { $_.CommandLine -match 'li_app\\.py|li_runner\\.py|run_job\\.py' }).Count"
    r = subprocess.run(['powershell.exe', '-NoProfile', '-Command', c], capture_output=True, text=True); n = (r.stdout or '').strip()
    return '' if n == '0' else 'Land Intelligence is open or a build is running. Close it first. Nothing was changed.' if n.isdigit() else 'Could not check whether Land Intelligence is open. Nothing was changed.'


def undo(at):
    n = 0
    for f in list(EDITS) + ['li_project.py', 'README.md']:
        b = os.path.join(at, f + TAG)
        if os.path.exists(b): shutil.copy2(b, os.path.join(at, f)); n += 1
    if n != 4: raise Stop('Only %d of 4 backups were found, so check the files by hand.' % n)
    if os.path.exists(os.path.join(at, NEW)): os.remove(os.path.join(at, NEW))


def test(at, picture):
    for f in ('li_app.py', 'li_portal.py', 'li_project.py', NEW): py_compile.compile(os.path.join(at, f), doraise=True)
    r = subprocess.run([sys.executable, os.path.join(at, NEW), '--selftest', picture], capture_output=True, text=True, timeout=180)
    if r.returncode or 'passed' not in r.stdout or not os.path.exists(picture): raise Stop('The self-test failed: %s %s' % (r.stdout[-400:], r.stderr[-900:]))


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in ('--check', '--install', '--undo'): print(__doc__ or 'install_new_portal.py <folder> --check | --install | --undo'); return 2
    at, how = os.path.abspath(sys.argv[1]), sys.argv[2]
    try:
        if how == '--undo':
            b = busy()
            if b: raise Stop(b)
            undo(at); print('Put back as it was.'); return 0
        out, v = plan(at)
        if how == '--check': print('It fits. This would be version %s. Nothing was changed.' % v); return 0
        b = busy()
        if b: raise Stop(b)
        for f in out: shutil.copy2(os.path.join(at, f), os.path.join(at, f + TAG))
        try:
            shutil.copy2(os.path.join(HERE, NEW), os.path.join(at, NEW))
            for f, (t, crlf) in out.items(): put(os.path.join(at, f), t, crlf)
            pic = os.path.join(HERE, 'new-company-portal-test.png'); test(at, pic)
        except BaseException: undo(at); print('Something failed, so everything was put back.'); raise
        print('Installed. Land Intelligence is version %s. Self-test passed: %s' % (v, pic)); return 0
    except Stop as e: print('STOPPED: %s' % e); return 1


if __name__ == '__main__': sys.exit(main())
