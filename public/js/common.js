// Shared helpers for the public pages and the admin panel.

export async function api(path, options = {}) {
  const opts = { credentials: 'same-origin', ...options };
  if (opts.body && !(opts.body instanceof FormData)) {
    opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `הבקשה נכשלה (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const getContent = () => api('/api/content');

export function money(amount, currency = '₪') {
  return `${Math.round(amount).toLocaleString('he-IL')} ${currency}`;
}

// Hebrew counts: "לילה אחד", "שני לילות", "3 לילות"
export function nightsText(n) {
  return n === 1 ? 'לילה אחד' : n === 2 ? 'שני לילות' : `${n} לילות`;
}
// "ללילה אחד", "לשני לילות", "ל-3 לילות"
export function forNights(n) {
  return n === 1 ? 'ללילה אחד' : n === 2 ? 'לשני לילות' : `ל-${n} לילות`;
}
export function guestsText(n) {
  return n === 1 ? 'אורח אחד' : n === 2 ? 'שני אורחים' : `${n} אורחים`;
}
// 2027-01-10 -> 10.1.2027
export function dateText(iso = '') {
  const [y, m, d] = iso.split('-').map(Number);
  return y ? `${d}.${m}.${y}` : iso;
}

// Create an element: h('p', { class: 'x' }, 'text', childNode)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Text with blank lines becomes paragraphs.
export function paragraphs(text = '') {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => h('p', {}, p));
}

// Nights that start on these days (0 = Sunday) cost the weekend price: Thursday, Friday and Saturday.
export const WEEKEND_DAYS = [4, 5, 6];

// A plan's weekend price per night. 0 or empty means the base price.
export function weekendPrice(plan) {
  return plan.weekendPricePerNight > 0 ? plan.weekendPricePerNight : plan.pricePerNight;
}

export function hasWeekendPrice(plan) {
  return weekendPrice(plan) !== plan.pricePerNight;
}

// ---------- Jewish holidays ----------
// Nights that start on a holiday eve cost the weekend price, like Saturday night.
// Dates come from the Hebrew calendar built into the browser and Node (Intl), so they are right every year.
// Holidays as kept in Israel (one day each, Rosh Hashana two).
const HOLIDAY_EVES = {
  'Elul 29': 'ערב ראש השנה',
  'Tishri 1': 'ראש השנה',          // the night between the two days of Rosh Hashana
  'Tishri 9': 'ערב יום כיפור',
  'Tishri 14': 'ערב סוכות',
  'Tishri 21': 'ערב שמחת תורה',
  'Nisan 14': 'ערב פסח',
  'Nisan 20': 'ערב שביעי של פסח',
  'Sivan 5': 'ערב שבועות',
};
const hebrewDate = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// The holiday whose eve is this date (YYYY-MM-DD), or ''.
export function holidayEve(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const parts = Object.fromEntries(hebrewDate.formatToParts(t).map((p) => [p.type, p.value]));
  return HOLIDAY_EVES[`${parts.month} ${parts.day}`] || '';
}

// Does the night starting on this date cost the weekend price (Thursday, Friday, Saturday or a holiday eve)?
export function isWeekendNight(iso) {
  return WEEKEND_DAYS.includes(new Date(Date.parse(iso)).getUTCDay()) || Boolean(holidayEve(iso));
}

// How many of the nights starting on checkIn (YYYY-MM-DD) cost the weekend price.
export function countWeekendNights(checkIn, nights) {
  const start = Date.parse(checkIn);
  if (!Number.isFinite(start)) return 0;
  let count = 0;
  for (let i = 0; i < nights; i++) {
    if (isWeekendNight(new Date(start + i * 86400000).toISOString().slice(0, 10))) count++;
  }
  return count;
}

// ---------- availability ----------
// A "night" is named by the date it starts on: a stay from 2027-03-04 to 2027-03-06 uses the nights 03-04 and 03-05.

// Requests with these statuses hold their nights. Declined and archived ones free them.
export const HOLDING_STATUSES = ['new', 'confirmed'];

export function addDays(iso, days) {
  return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
}

export function nightsOf(checkIn, checkOut) {
  const out = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

// How many suites are taken on each night that has bookings, from a list of booking requests.
export function takenPerNight(requests) {
  const taken = new Map();
  for (const r of requests) {
    if (!HOLDING_STATUSES.includes(r.status) || !r.checkIn || !r.checkOut) continue;
    for (const night of nightsOf(r.checkIn, r.checkOut)) taken.set(night, (taken.get(night) || 0) + 1);
  }
  return taken;
}

// Nights on which all suites are taken.
export function fullNights(requests, suiteCount) {
  return new Set([...takenPerNight(requests)].filter(([, n]) => n >= suiteCount).map(([night]) => night));
}

// The number of suites. Missing or bad values count as 1, so the site never takes more bookings than it can hold.
export function suiteCountOf(content) {
  const n = Math.round(Number(content?.site?.suiteCount));
  return n >= 1 ? n : 1;
}

// ---------- price options ----------
// Each price option has its own fixed prices per night: pricePerNight (Sunday to Wednesday)
// and weekendPricePerNight (Thursday to Saturday and holiday eves). Empty (0) means the plan's own price.

// An option's two nightly prices.
export function optionPrices(plan, option) {
  const weekday = option?.pricePerNight > 0 ? option.pricePerNight : plan.pricePerNight;
  const weekend = option?.weekendPricePerNight > 0 ? option.weekendPricePerNight
    : option?.pricePerNight > 0 && !hasWeekendPrice(plan) ? weekday // no separate weekend price anywhere
      : weekendPrice(plan);
  return { weekday, weekend };
}

// Older content stored a discount percentage per option. Turn it into fixed prices.
export function upgradePlan(plan) {
  for (const o of plan.priceOptions || []) {
    if (o.discountPercent !== undefined && !(o.pricePerNight > 0)) {
      const factor = 1 - (Number(o.discountPercent) || 0) / 100;
      o.pricePerNight = Math.round(plan.pricePerNight * factor);
      o.weekendPricePerNight = hasWeekendPrice(plan) ? Math.round(weekendPrice(plan) * factor) : 0;
    }
    delete o.discountPercent;
  }
  return plan;
}

// Price a stay: the option with the highest "from nights" the stay reaches sets the nightly prices.
// Without checkIn every night is priced as a weekday.
export function priceFor(plan, nights, checkIn = '') {
  const options = [...(plan.priceOptions || [])].sort((a, b) => a.minNights - b.minNights);
  const minStay = options.length ? options[0].minNights : 1;
  const option = [...options].reverse().find((o) => nights >= o.minNights) || null;
  const { weekday, weekend } = optionPrices(plan, option);
  const weekendNights = countWeekendNights(checkIn, nights);
  const weekdayNights = nights - weekendNights;
  const full = plan.pricePerNight * weekdayNights + weekendPrice(plan) * weekendNights; // at the plan's regular prices
  const total = weekday * weekdayNights + weekend * weekendNights;
  return {
    option, minStay, weekdayNights, weekendNights, full, total,
    perNight: weekday,
    weekendPerNight: weekend,
    saving: Math.max(0, full - total),
  };
}

export function fillSiteChrome(content) {
  const { site = {} } = content;
  document.querySelectorAll('[data-site="name"]').forEach((el) => { el.textContent = site.name || 'Greenland'; });
  const footer = document.querySelector('[data-footer]');
  if (footer) {
    footer.replaceChildren(
      h('div', {},
        h('h2', {}, site.name || 'Greenland'),
        h('p', {}, site.tagline || '')),
      h('div', {},
        site.address && h('p', {}, site.address),
        site.phone && h('p', {}, h('a', { href: `tel:${site.phone.replace(/[^\d+]/g, '')}`, dir: 'ltr' }, site.phone)),
        site.email && h('p', {}, h('a', { href: `mailto:${site.email}`, dir: 'ltr' }, site.email)),
        h('p', { class: 'small' }, `© ${new Date().getFullYear()} ${site.name || 'Greenland'}`)),
    );
  }
}
