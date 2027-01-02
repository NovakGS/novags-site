// Novak360 prices for the quote form (novakgs.com/quote/novak360/, Gregg Jan 2 2027). This is the ONLY place they are kept:
// the page shows them and works out the running estimate from here, and functions/api/quote.js uses the same file for the
// saved request and the alert email. To change a price, change its number here.
// The $199 Land Intelligence Package add-on is separate and lives in client-order/novak360-price.json.
export const PRICING = {
  // 'draft': visitors to novakgs.com see no prices; branch previews show them marked Draft Prices.
  // 'show': everyone sees them. 'hide': nobody sees them, and the estimate is only on Gregg's email and the saved request.
  prices: 'draft',
  sizes: [
    { name: 'One Viewpoint', price: 395, viewpoints: 1, labels: 10 },
    { name: 'Three Viewpoints', price: 695, viewpoints: 3, labels: 30 },
    { name: 'Six Viewpoints', price: 995, viewpoints: 6, labels: 50 },
    // from: a starting price. Gregg picked this size on Jan 2 2027; its labels are set in the quote.
    { name: 'Large Campus', price: 2495, from: true, viewpoints: 15, labels: 0 },
  ],
  scheduledPercentOff: 20,   // off every visit when it is flown on a schedule
  hostingPerYear: 60,        // after the first year, which is included
};

export const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
export const priceOf = (s) => `${s.from ? 'From ' : ''}${usd(s.price)}`;
export const isLive = (host) => host === 'novakgs.com' || host === 'www.novakgs.com';
export const showsPrices = (host) => PRICING.prices === 'show' || (PRICING.prices === 'draft' && !isLive(host));

// a: { size, often, part, needs: [], extras: [] }, in the form's own words.
// Returns { lines: [[what, amount]], total, from, per, says, apart: [] }. from means the total is a starting price. total is
// null when there is nothing to add up yet, and says tells the visitor why. apart lists what they picked that is quoted
// separately.
export function estimate(a) {
  const needs = a.needs || [], extras = a.extras || [];
  const wantsTour = needs.includes('Interactive 360 Tour'), wantsPhotos = needs.includes('Progress Photos From Fixed Spots');
  const apart = [];
  if (wantsPhotos) apart.push('Progress Photos From Fixed Spots');
  if (needs.includes('Something Else')) apart.push('Something Else You Need');
  if (a.often === 'One Time, With an Update Later') apart.push('The Update Later');
  apart.push(...extras);
  const none = (says) => ({ lines: [], total: null, from: false, per: '', says, apart });

  if (a.part === 'With a Land Intelligence Package') return none('Novak360\u2122 is priced with your Land Intelligence Package, so the quote covers both.');
  if (wantsPhotos && !wantsTour && !needs.includes('Not Sure')) return none('Progress photos without a 360 tour are quoted for the site.');
  if (a.size === 'Not Sure') return none('We\u2019ll recommend a size, and the quote gives its price.');
  if (a.size === 'More Than 15') return none('More than 15 viewpoints is quoted for the site.');
  const s = PRICING.sizes.find((x) => x.name === a.size);
  if (!s) return none('Pick a size to see an estimate.');

  const lines = [[s.name, priceOf(s)]];
  let total = s.price;
  const repeat = a.often === 'On a Schedule';
  if (repeat && PRICING.scheduledPercentOff) {
    const off = Math.round(s.price * PRICING.scheduledPercentOff / 100);
    total -= off;
    lines.push([`Scheduled Visits, ${PRICING.scheduledPercentOff}% Off`, `\u2212${usd(off)}`]);
  }
  lines.push([`Hosting${PRICING.hostingPerYear ? `, Then ${usd(PRICING.hostingPerYear)} a Year` : ''}`, 'First Year Included']);
  return { lines, total, from: !!s.from, per: repeat ? 'Per Visit' : '', says: '', apart };
}
// The total ("From $2,495"), and the estimate in a few words ("$556 per visit").
export const totalOf = (e) => (e.total === null ? '' : `${e.from ? 'From ' : ''}${usd(e.total)}`);
export const inWords = (e) => (e.total === null ? '' : `${totalOf(e)}${e.per ? ` ${e.per.toLowerCase()}` : ''}`);
