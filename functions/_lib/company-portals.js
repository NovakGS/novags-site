// Company portals on the site: one entry per partner company (Gregg, Dec 20 2026: EXIT Professional Real Estate's
// portal at /client-portals/exit with company code "exit", and company codes on the admin page).
//
// The portal pages themselves are made by the client kit from each company's client sheet (Template Spec, Dec 16;
// builder in 99_Tools\client_kit on Gregg's PC), which uploads the page to the private R2 bucket under `job`. This file
// is the site's side of the same sheet: the address, the job folder, the company code and the names. Adding a company
// portal is one entry here plus its client sheet; nothing else in the site code changes.
//
//   slug (the key)    the portal's address, novakgs.com/client-portals/<slug>/, lowercase
//   job               the portal's folder in the private R2 bucket (CLIENT_DATA), and its activity in the database
//   code              the company code a new user types in the Novak app (novakgs.com/app) to join this portal;
//                     letters and numbers, unique, any case
//   company           the company's name: the sign-in pages, the Team page and the admin page
//   title             the portal's name: the sign-in page, the admin page and quote requests sent from it
//   admin, contact    the agency admin's first name (named on "ask ..." lines) and full name (admin page)
//   foundingPartner   Travis only (Gregg, Dec 16): the sign-in page says "Founding Partner Company Portal"
//   color             the client's main color (client sheet portal_theme.light.accent): the Manage Team button
export const COMPANY_PORTALS = {
  'uchp-ucmlp': {
    job: 'hamele-26-244',
    code: 'uchp',
    company: 'UC Hunting Properties & United Country Midwest Lifestyle Properties',
    title: 'UC Hunting Properties & United Country Midwest Lifestyle Properties Portal',
    admin: 'Travis',
    contact: 'Travis Hamele',
    foundingPartner: true,
    color: '#556d3d',
  },
  // Gregg, Dec 20: "create the EXIT Professional Real Estate portal, which will live at /client-portals/exit.
  // company code: exit". Lexie Benson's brokerage. Its page is built by the client kit into R2 folder exit-portal.
  exit: {
    job: 'exit-portal',
    code: 'exit',
    company: 'EXIT Professional Real Estate',
    title: 'EXIT Professional Real Estate Portal',
    admin: 'Lexie',
    contact: 'Lexie Benson',
    // Gregg, Dec 21: "give them the founding partner badge", 15% off through 2027, not the 40% off the first listing
    foundingPartner: true,
    color: '#00636c',
  },
};

export const PORTAL_ROOT = '/client-portals/';
// slug -> job (functions/client-portals)
export const PORTALS = Object.fromEntries(Object.entries(COMPANY_PORTALS).map(([slug, p]) => [slug, p.job]));
// job -> the entry, with its slug
export const PORTAL_BY_JOB = Object.fromEntries(Object.entries(COMPANY_PORTALS).map(([slug, p]) => [p.job, { slug, ...p }]));
