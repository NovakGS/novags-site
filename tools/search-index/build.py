#!/usr/bin/env python3
"""Builds /search-index.json, the index behind the header search on novakgs.com (Gregg, Dec 22 2026).

Run from anywhere:  python3 tools/search-index/build.py
Then commit search-index.json with the page change. Cloudflare Pages has no build step for this site,
so the index only changes when this script is run again: run it after adding or rewording a public page.

Only the pages listed in PAGES go in. Client pages, company portals, listings, admin, proposals and anything
behind a password never do. Case Studies are left out while they are hidden from the header.
Standard library only.
"""
import html, json, os, re, sys
from html.parser import HTMLParser

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

# path -> (title shown in results, extra words people may search for that the page may not use)
PAGES = {
    '/': ('Novak Geospatial Solutions™ Home', 'home drone mapping thermal services madison wisconsin'),
    '/land-intelligence/': ('Land Intelligence', 'land intel lidar hunting land listing package packages broker realtor landowner see read know experience'),
    '/land-intelligence/quote/': ('Request a Land Intelligence Quote', 'land intelligence quote price pricing order'),
    '/novak360/': ('Novak360 Aerial Site Views', 'construction progress photos hr onboarding orientation developers marketing recruiting campus economic development site selection novak 360 novak360 panorama pano panoramic virtual tour aerial 360 degree interactive'),
    '/samples/': ('Samples', 'sample samples deliverables examples demo demos see a sample'),
    '/samples/land-intel-listing/': ('Sample Land Intelligence Listing', 'sample land intelligence listing hunting property experience the land'),
    '/samples/land-intel-listing/mls-media/': ('Sample MLS-Ready Media Package', 'sample mls media photos listing paragon'),
    '/samples/company-portal/': ('Sample Company Portal', 'sample company portal brokerage broker realtor repeat clients'),
    '/samples/volumetrics/': ('Sample Volumetrics Deliverable', 'sample volumetrics stockpile quarry cut fill'),
    '/samples/inspections/': ('Sample Drone Inspection Deliverable', 'sample inspection grain site 3d'),
    '/mapping/': ('Drone Mapping', 'mapping photogrammetry orthomosaic survey'),
    '/maps-elevation-contours/': ('Maps, Elevation Models & Contours', 'orthomosaic dem dsm contour contours topo topographic elevation'),
    '/volumetrics/': ('Volumetrics: Stockpile Volumes & Cut/Fill', 'volumetrics volume stockpile stockpiles aggregate quarry inventory cut fill year-end count'),
    '/construction-progress/': ('Construction Progress Photos & Mapping', 'construction progress site photos'),
    '/3d-models/': ('3D Models & 3D Fly-Thrus', '3d model fly-thru flythrough fly through'),
    '/aerial-photos-video/': ('Aerial Photos & Video', 'aerial photos video photography'),
    '/real-estate/': ('Real Estate Drone Photos & Land Listing Packages', 'real estate realtor listing mls'),
    '/tree-crop-counts/': ('Tree Counts & Crop Inventories', 'tree count crop inventory'),
    '/farm-productivity-panel/': ('Farm Productivity Panel', 'farm soils productivity index cropland csr'),
    '/visual-inspections/': ('Drone Roof & Structure Inspections', 'inspection inspections roof structure visual'),
    '/white-label/': ('White-Label RTK Data Capture', 'white label surveyors engineers rtk overflow'),
    '/who-we-serve/': ('Who We Serve', 'industries clients'),
    '/thermal/': ('Thermal Drone Services', 'thermal infrared heat'),
    '/thermal/deer-recovery/': ('Thermal Deer Recovery', 'thermal deer recovery wounded deer tracking hunting'),
    '/thermal/deer-counts/': ('Thermal Deer & Wildlife Counts', 'thermal deer count counts wildlife survey herd'),
    '/thermal/pet-recovery/': ('Thermal Lost Pet Recovery', 'thermal lost pet dog cat search'),
    '/thermal/livestock-search/': ('Thermal Livestock Search', 'thermal livestock cattle search lost'),
    '/thermal/farm/': ('Farm Thermal Services', 'thermal farm livestock hot spots'),
    '/thermal/inspections/': ('Thermal Roof, Solar & Building Inspections', 'thermal roof solar building inspection'),
    '/thermal/industrial/': ('Industrial Thermal Inspections', 'thermal industrial stockpile hot spots tank levels pipe leaks'),
    '/thermal/drainage-tile/': ('Drainage Tile Locating', 'thermal drainage tile field tile'),
    '/accuracy/': ('Drone Mapping Accuracy: ASPRS Test Results', 'accuracy asprs test rmse checkpoints'),
    '/about/': ('About Novak Geospatial Solutions™', 'about gregg contact company'),
    '/quote/': ('Request a Quote', 'quote contact price pricing estimate'),
    '/quote/novak360/': ('Request a Novak360 Quote', 'novak360 novak 360 tour progress photos quote price pricing viewpoints'),
    '/blog/': ('Field Notes Blog', 'blog field notes articles'),
    '/blog/drone-mapping-accuracy-test/': ('Drone Mapping Accuracy Test (ASPRS), Explained', 'blog accuracy asprs'),
    '/blog/drone-mapping-cost/': ('Drone Mapping Cost: Per-Acre Pricing Guide', 'blog cost price pricing per acre'),
    '/blog/ngs-survey-marks-drone-mapping-accuracy/': ('How We Check Our GPS Against NGS Survey Marks', 'blog ngs survey marks gps rtk'),
    '/blog/not-every-drone-flythrough-is-the-same/': ('Not Every Drone Fly-Thru Is the Same', 'blog fly-thru flythrough 3d'),
    '/blog/whos-flying-that-drone/': ("Who's Flying That Drone?", 'blog part 107 commercial drone'),
    '/blog/126-acres-two-operations-one-day/': ('110.5 Acres, Two Operations, One Day of Drone Mapping', 'blog acres mapping'),
    '/work/deer-stand/': ('Hunting Stand 3D Capture', 'hunting stand deer stand 3d'),
    '/pilots/': ('Independent Pilot Network', 'pilot pilots operator operators part 107 network join'),
    '/pilots/sign-up/': ('Independent Pilot Sign-Up', 'pilot sign up join apply'),
    '/card/': ('Digital Business Card', 'contact phone email card'),
    '/privacy/': ('Privacy Policy', 'privacy'),
    '/tos/': ('Terms of Service', 'terms'),
}

# Pages whose files are not in this repo (served from R2): text for the index, written here.
OUTSIDE = {
    '/samples/land-intel-listing/': (
        'An anonymized sample listing page from a Land Intelligence Package: property facts, a night thermal deer count, '
        'cover and edges, terrain, water, soils, parcels, build and pond screening, photos, videos, and an interactive layer map.'),
    '/samples/land-intel-listing/mls-media/': (
        'A sample MLS-ready media package: 47 photos sized and numbered for the MLS, each with a description to copy, '
        'and one zip of them all.'),
}

SKIP_TAGS = {'title', 'script', 'style', 'noscript', 'svg', 'header', 'footer', 'nav', 'template', 'iframe', 'button', 'form', 'select', 'video', 'audio'}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.stack = []
        self.text, self.heads, self.desc = [], [], ''
        self.cur_head = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta' and a.get('name') == 'description':
            self.desc = a.get('content') or ''
        if tag in VOID:
            return
        hidden = tag in SKIP_TAGS or a.get('aria-hidden') == 'true' or 'hidden' in a or 'sr-only' in (a.get('class') or '')
        self.stack.append((tag, hidden))
        if hidden:
            self.skip += 1
        if tag in ('h1', 'h2', 'h3') and not self.skip:
            self.cur_head = []

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        while self.stack:
            t, hidden = self.stack.pop()
            if hidden:
                self.skip -= 1
            if t in ('h1', 'h2', 'h3') and self.cur_head is not None:
                h = ' '.join(''.join(self.cur_head).split())
                if h:
                    self.heads.append(h)
                self.cur_head = None
            if t == tag:
                break
        if tag in ('p', 'li', 'div', 'section', 'h1', 'h2', 'h3', 'h4', 'dd', 'dt', 'td', 'th', 'figcaption'):
            self.text.append(' ')

    def handle_data(self, data):
        if self.skip:
            return
        self.text.append(data)
        if self.cur_head is not None:
            self.cur_head.append(data)


def clean(s):
    return ' '.join(html.unescape(s).replace('\u00a0', ' ').split())


def main():
    out = []
    for path, (title, kw) in PAGES.items():
        rel = path.strip('/')
        f = os.path.join(ROOT, rel, 'index.html') if rel else os.path.join(ROOT, 'index.html')
        if os.path.exists(f):
            p = Page()
            p.feed(open(f, encoding='utf-8').read())
            body = clean(' '.join(p.text))
            heads = []
            for h in p.heads:
                h = clean(h)
                if h and h not in heads and h != title:
                    heads.append(h)
            desc = clean(p.desc)
        elif path in OUTSIDE:
            body, heads, desc = '', [], OUTSIDE[path]
        else:
            sys.exit('missing page: ' + path)
        out.append({'u': path, 't': title, 'd': desc, 'h': ' · '.join(heads)[:600], 'k': kw, 'x': body[:6000]})
    dest = os.path.join(ROOT, 'search-index.json')
    with open(dest, 'w', encoding='utf-8') as fh:
        json.dump({'v': 1, 'pages': out}, fh, ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'pages,', os.path.getsize(dest), 'bytes ->', dest)


if __name__ == '__main__':
    main()
