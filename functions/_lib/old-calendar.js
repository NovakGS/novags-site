// What the public calendars still read from the Power App's SharePoint lists (Microsoft Graph). Two uses, both on their way out:
//   oldDays     the days he had set in the Power App, copied once into the site's database (functions/_lib/calendars.js)
//   oldWeather  the Power App's weather row, only when the Ops app's own check has no answer
// Environment: MS_TENANT_ID, MS_CLIENT_ID, SP_SITE_ID, GRAPH_CLIENT_SECRET (same as /api/quote)
const MAX_AGE = 120;       // minutes; older weather is ignored

async function token(env) {
  if (!['MS_TENANT_ID', 'MS_CLIENT_ID', 'SP_SITE_ID', 'GRAPH_CLIENT_SECRET'].every((k) => env[k])) throw new Error('Microsoft settings are missing');
  const r = await fetch(`https://login.microsoftonline.com/${env.MS_TENANT_ID}/oauth2/v2.0/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ client_id: env.MS_CLIENT_ID, client_secret: env.GRAPH_CLIENT_SECRET, scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Microsoft sign-in failed (${r.status})`);
  return j.access_token;
}
async function rows(env, list, fields) {
  const t = await token(env), out = [];
  let next = `https://graph.microsoft.com/v1.0/sites/${env.SP_SITE_ID}/lists/${encodeURIComponent(list)}/items?$expand=fields($select=${fields})&$top=500`;
  while (next) {
    const r = await fetch(next, { headers: { authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return [];      // the list is gone, so there is nothing to read
    if (!r.ok) throw new Error(`Reading ${list} failed (${r.status})`);
    const j = await r.json();
    out.push(...(j.value || []).map((x) => x.fields || {}));
    next = j['@odata.nextLink'];
  }
  return out;
}

// { 'YYYY-MM-DD': [open half-hour starts, in minutes after midnight] }, today onward. OpenHours reads ",480,510,"; "," is a closed day.
export async function oldDays(env, today) {
  const out = {};
  for (const f of await rows(env, 'NGS Deer Availability', 'Title,OpenHours')) {
    const day = String(f.Title || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today) out[day] = String(f.OpenHours ?? '').split(',').filter((x) => x.trim()).map(Number);
  }
  return out;
}

export async function oldWeather(env) {
  const row = (await rows(env, 'NGS Weather', 'Title,FactorsJson,UpdatedAt')).find((f) => String(f.Title || '').trim() === 'BASE');
  const age = row && (Date.now() - Date.parse(row.UpdatedAt)) / 60000;
  if (!row || !(age >= -5 && age <= MAX_AGE)) return null;
  const nogo = JSON.parse(row.FactorsJson || '[]').filter((f) => f && Number(f.st) === 2 && !/daylight/i.test(String(f.label || '')))      // searches fly at night
    .map((f) => ({ label: String(f.label || '').slice(0, 60), val: String(f.val || '').slice(0, 30), note: String(f.note || '').slice(0, 60) }));
  return { updatedAt: row.UpdatedAt, nogo };
}
