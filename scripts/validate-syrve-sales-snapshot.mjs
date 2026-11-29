import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const metric = 'revenue markup orders averageCheck markupPercent';
const product = 'productCode productName category quantity revenue markup markupPercent';
const fields = {
  daily: 'date ' + metric,
  channels: 'channel ' + metric,
  channelsDaily: 'date channel ' + metric,
  hourly: 'hour ' + metric,
  hourlyDaily: 'date hour ' + metric,
  products: product,
  productsDaily: 'date ' + product,
  heatmap: 'weekdayNumber weekday hour revenue orders',
};
const label = new Set('date channel productCode productName category weekday'.split(' '));
const dateDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
    new Date(x + 'T00:00:00.000Z').toJSON()?.slice(0, 10) === x;
function requireValue(ok, issue) {
  if (!ok) throw new TypeError(issue);
}
function keys(value, expected, loc) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), loc + ' expected object');
  const allow = new Set(expected.split(' '));
  // Do not include incoming field names or values in logs: neither is trusted.
  requireValue(Object.keys(value).every(name => allow.has(name)), loc + ' unexpected field');
  requireValue([...allow].every(name => Object.hasOwn(value, name)), loc + ' missing field');
}
function compareSummary(rows, s, field) {
  const total = rows.reduce((sum, row) => sum + row[field], 0);
  const tolerance = field === 'orders' ? 0 : (rows.length + 1) * 0.005 + 0.00001;
  requireValue(Math.abs(total - s[field]) <= tolerance, 'daily and summary differ for ' + field);
}
export function validateSnapshot(p, { earliest, latest } = {}) {
  keys(p, 'ok schemaVersion updatedAt milestones period summary ' + Object.keys(fields).join(' ') + (Object.hasOwn(p ?? {}, 'identification') ? ' identification' : ''), 'snapshot');
  requireValue(p.schemaVersion === 2 && p.ok === true && typeof p.updatedAt === 'string' &&
    Number.isFinite(Date.parse(p.updatedAt)), 'invalid envelope');
  keys(p.milestones, 'softOpening grandOpening', 'milestones');
  requireValue(Object.values(p.milestones).every(dateDay), 'invalid milestones');
  keys(p.period, 'from to', 'period');
  const { from, to } = p.period;
  requireValue(dateDay(from) && dateDay(to) && from <= to, 'invalid period');
  if (Object.hasOwn(p, 'identification')) {
    keys(p.identification, 'status through', 'identification');
    requireValue(['current', 'historical'].includes(p.identification.status) &&
      dateDay(p.identification.through) && p.identification.through >= from && p.identification.through <= to &&
      (p.identification.status !== 'current' || p.identification.through === to), 'invalid identification coverage');
  }
  if (earliest !== undefined) requireValue(dateDay(earliest) && from === earliest, 'history does not match the required start for the brand');
  if (latest !== undefined) requireValue(dateDay(latest) && to === latest, 'snapshot end does not match requested day');
  keys(p.summary, metric + ' cost identifiedOrders identifiedCustomers', 'summary');
  requireValue(Object.values(p.summary).every(Number.isFinite), 'invalid summary metrics');
  for (const [list, expected] of Object.entries(fields)) {
    requireValue(Array.isArray(p[list]) && p[list].length > 0, list + ' is empty or absent');
    p[list].forEach((row, i) => {
      const loc = list + '[' + i + ']';
      keys(row, expected, loc);
      requireValue(Object.entries(row).every(([k, v]) => label.has(k) ? typeof v === 'string' : Number.isFinite(v)), loc + ' invalid field type');
      if (Object.hasOwn(row, 'date')) requireValue(dateDay(row.date) && row.date >= from && row.date <= to, loc + ' date outside period');
      if (Object.hasOwn(row, 'hour')) requireValue(Number.isInteger(row.hour) && row.hour >= 0 && row.hour <= 23, loc + ' invalid hour');
    });
  }
  const dates = p.daily.map(r => r.date).sort();
  requireValue(new Set(dates).size === dates.length && dates[0] === from && dates.at(-1) === to, 'daily dates do not match period');
  requireValue(dates.length === (Date.parse(to) - Date.parse(from)) / 86400000 + 1, 'daily history has a gap');
  const dailyDates = new Set(dates);
  for (const list of ['channelsDaily', 'productsDaily', 'hourlyDaily']) {
    requireValue(p[list].every(r => dailyDates.has(r.date)), list + ' has dates without daily totals');
  }
  for (const field of ['orders', 'revenue', 'markup']) compareSummary(p.daily, p.summary, field);
  return { from, to, days: dates.length, orders: p.summary.orders };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, earliest, latest] = process.argv.slice(2);
  if (!file) throw new Error('Usage: node scripts/validate-syrve-sales-snapshot.mjs <snapshot.json> [earliest YYYY-MM-DD] [latest YYYY-MM-DD]');
  const raw = await readFile(file, 'utf8');
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error('snapshot is not valid JSON'); }
  console.log(JSON.stringify(validateSnapshot(parsed, { earliest, latest })));
}
