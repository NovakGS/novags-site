// Quote status and project stage (Gregg, Dec 22: "a function to my admin page showing the status of the quote (not reviewed,
// reviewed/sent, and signed). and then for the company portal 'in progress' section, i want badges on the collapsed card
// showing what stage the project is at ... and i should be able to change those status from my admin page for each quote").
//
// Status (admin page only), worked out, never set by hand:
//   Not Reviewed    no SOW made yet (a review saved without making it is still Not Reviewed)
//   Reviewed/Sent   its SOW was made: the PDF, the card on the company portal and, when on, the "quote is ready" email
//   Signed          SignWell says the quote was signed (functions/_lib/signwell.js, R2 _sign/<job>/<request>.json)
//
// Stage (the badge on the portal's In Progress card, and on the admin page), one of STAGES. Three move by themselves:
//   Quote Requested                      the request came in
//   Quote Received - Pending Signature   Make SOW
//   Quote Accepted - Awaiting Flight(s)  signed in SignWell
// Gregg sets any stage by hand on the admin page; that's kept in R2 _stage/<job>/<request>.json. His setting wins, except
// that a later automatic step that moves the quote further along (say he set Quote Requested, then the agent signed)
// moves it on. Picking Automatic takes his setting off.
export const STAGES = [
  'Quote Requested',
  'Quote Received - Pending Signature',
  'Quote Accepted - Awaiting Flight(s)',
  'Flight(s) Flown',
  'Data Processing',
  'Listing Package Assembly',
  'Delivered',
  'Live',
];
export const stageKey = (job, ref) => `_stage/${job}/${ref}.json`;
const readJson = async (bucket, key) => { const o = await bucket.get(key); return o ? o.json().catch(() => null) : null; };
export const readStage = (bucket, job, ref) => readJson(bucket, stageKey(job, ref)).catch(() => null);
const signedAt = (sign) => (sign && sign.status === 'completed' ? sign.completed || sign.at || '' : '');

// review: the saved review (R2 _sow/...), sign: the signing state (R2 _sign/...), set: Gregg's setting (R2 _stage/...)
export function quoteStatus(review, sign) {
  if (sign && sign.status === 'completed') return { key: 'signed', label: 'Signed', at: signedAt(sign) };
  if (review && review.made) return { key: 'sent', label: 'Reviewed/Sent', at: review.made };
  return { key: 'new', label: 'Not Reviewed', at: '' };
}
export function autoStage(review, sign) {
  if (sign && sign.status === 'completed') return { i: 2, at: signedAt(sign) };
  if (review && review.made) return { i: 1, at: review.made };
  return { i: 0, at: '' };
}
// { stage, i, manual, at }: the stage to show, and when it last changed (Gregg, Dec 22: "make sure there's a date on the
// badge, showing when the status updated"): the time he set it, or the time of the automatic step (the request, Make SOW,
// the signing). requestAt: when the request came in.
export function stageOf(review, sign, set, requestAt = '') {
  const a = autoStage(review, sign), m = set && STAGES.indexOf(set.stage);
  const useManual = Number.isInteger(m) && m >= 0 && !(a.i > m && String(a.at) > String(set.at || ''));
  const i = useManual ? m : a.i;
  return { stage: STAGES[i], i, manual: useManual, auto: STAGES[a.i], at: (useManual ? set.at : a.at || requestAt) || '' };
}
// the date on the badge, Central time: Dec 23
export const stageDate = (at) => (at && !isNaN(Date.parse(at)) ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }).format(new Date(at)) : '');
// the card's kind label: a quote until it's accepted, then a project
export const kindOf = (i) => (i >= 2 ? 'Project' : 'Quote');
