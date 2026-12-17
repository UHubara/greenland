import { api, getContent, fillSiteChrome, h, money, priceFor, nightsText, forNights, guestsText, dateText, hasWeekendPrice, addDays, nightsOf, optionPrices, holidayEve, paragraphs } from './common.js';

const picker = document.getElementById('plan-picker');
const detail = document.getElementById('plan-detail');

let content = null;
let fullNights = new Set(); // nights on which every suite is taken
let freeSuites = {}; // partly booked nights -> how many suites are still free
let suiteCount = 1;
const state = { planId: null, checkIn: '', checkOut: '', contact: {}, month: '', calMessage: '' };

const MAX_NIGHTS = 60;
const MONTHS_AHEAD = 18;
const nightsBetween = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : 0);
const pad = (n) => String(n).padStart(2, '0');
// Today in the guest's own time zone, as YYYY-MM-DD.
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthOf = (iso) => `${iso.slice(0, 7)}-01`;
const shiftMonth = (first, n) => { const d = new Date(Date.parse(first)); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const monthName = (first) => new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(first));
const longDate = (iso) => new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(iso));

async function loadAvailability() {
  try {
    const data = await api('/api/availability');
    fullNights = new Set(data.fullNights);
    freeSuites = data.freeSuites || {};
    suiteCount = data.suiteCount || 1;
  } catch { /* the server checks again when the request is sent */ }
}

// Holiday eves within a stay, by name.
const holidaysIn = (from, to) => (from && to ? nightsOf(from, to).map(holidayEve).filter(Boolean) : []);

function minStayOf(plan) { return priceFor(plan, 1).minStay; }
const isFree = (from, to) => nightsOf(from, to).every((n) => !fullNights.has(n));
// Suites free on a night, and on every night of a stay.
const freeOn = (night) => (fullNights.has(night) ? 0 : freeSuites[night] ?? suiteCount);
const freeFor = (from, to) => Math.min(...nightsOf(from, to).map(freeOn));
const suitesText = (n) => (n === 1 ? 'סוויטה אחת פנויה' : `${n} סוויטות פנויות`);

// A stay can start on `day` if the plan's minimum stay fits before the next booked night.
function canCheckIn(day, plan) {
  return day >= todayIso() && isFree(day, addDays(day, minStayOf(plan)));
}
// While a check-in day is chosen, `day` can end the stay if it is long enough and every night in between is free.
function canCheckOut(day, plan) {
  if (!state.checkIn || state.checkOut) return false;
  const n = nightsBetween(state.checkIn, day);
  return n >= minStayOf(plan) && n <= MAX_NIGHTS && isFree(state.checkIn, day);
}

// Drop the chosen dates if they no longer fit (another plan's minimum stay, or nights booked meanwhile).
function keepValidDates(plan) {
  if (state.checkIn && !canCheckIn(state.checkIn, plan)) { state.checkIn = ''; state.checkOut = ''; }
  if (state.checkOut) {
    const n = nightsBetween(state.checkIn, state.checkOut);
    if (n < minStayOf(plan) || !isFree(state.checkIn, state.checkOut)) state.checkOut = '';
  }
}

function pickDay(day, plan) {
  if (canCheckOut(day, plan)) {
    state.checkOut = day;
    state.calMessage = '';
  } else if (canCheckIn(day, plan)) {
    state.checkIn = day;
    state.checkOut = '';
    state.calMessage = 'עכשיו בחרו את תאריך העזיבה.';
  }
  renderDetail();
  detail.querySelector(`.calendar [data-date="${day}"]`)?.focus();
}

function renderCalendar(plan) {
  const today = todayIso();
  const first = state.month || monthOf(state.checkIn || today);
  const firstAllowed = monthOf(today);
  const lastAllowed = shiftMonth(firstAllowed, MONTHS_AHEAD);
  const choosingOut = state.checkIn && !state.checkOut;

  const days = [];
  const lead = new Date(Date.parse(first)).getUTCDay(); // weeks start on Sunday
  for (let i = 0; i < lead; i++) days.push(h('span', { class: 'cal-blank', 'aria-hidden': 'true' }));
  for (let day = first; day < shiftMonth(first, 1); day = addDays(day, 1)) {
    const full = fullNights.has(day);
    // Partly booked night: show how many suites are left (not on past days or a chosen check-out morning).
    const left = !full && day >= today && freeSuites[day];
    const holiday = holidayEve(day);
    const asOut = canCheckOut(day, plan);
    const usable = asOut || canCheckIn(day, plan);
    const start = day === state.checkIn;
    const end = day === state.checkOut;
    const inRange = state.checkIn && state.checkOut && day > state.checkIn && day < state.checkOut;
    const label = [longDate(day), holiday,
      start && 'תאריך הגעה', end && 'תאריך עזיבה',
      full && (asOut ? 'הלילה תפוס, אפשר לעזוב בבוקר' : 'תפוס'),
      left && suitesText(left),
      !usable && !full && day >= today && 'לא זמין'].filter(Boolean).join(', ');
    days.push(h('button', {
      type: 'button',
      class: ['cal-day', full && 'full', left && 'partly', holiday && 'holiday', start && 'start', end && 'end', inRange && 'in-range', day === today && 'today'].filter(Boolean).join(' '),
      'data-date': day,
      'aria-label': label,
      title: holiday || null,
      'aria-pressed': String(start || end),
      disabled: !usable && !start && !end,
      onclick: () => pickDay(day, plan),
    }, String(Number(day.slice(8))), left ? h('small', { class: 'cal-left', 'aria-hidden': 'true' }, left === 1 ? '1 פנויה' : `${left} פנויות`) : null));
  }

  const nav = (delta, text, disabled) => h('button', {
    type: 'button', class: 'cal-nav', 'aria-label': text, disabled,
    onclick: () => { state.month = shiftMonth(first, delta); renderDetail(); detail.querySelector(`.cal-nav[data-dir="${delta}"]`)?.focus(); },
    'data-dir': delta,
  }, delta < 0 ? '›' : '‹'); // right-to-left: the previous month is on the right

  return h('div', { class: 'calendar' },
    h('div', { class: 'cal-head' },
      nav(-1, 'החודש הקודם', first <= firstAllowed),
      h('strong', { 'aria-live': 'polite' }, monthName(first)),
      nav(1, 'החודש הבא', first >= lastAllowed)),
    h('div', { class: 'cal-grid', role: 'group', 'aria-label': `ימים ב${monthName(first)}` },
      ...['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'].map((d) => h('span', { class: 'cal-dow', 'aria-hidden': 'true' }, d)),
      ...days),
    h('div', { class: 'cal-legend' },
      h('span', {}, h('i', { class: 'swatch chosen' }), 'התאריכים שבחרתם'),
      h('span', {}, h('i', { class: 'swatch full' }), suiteCount > 1 ? 'כל הסוויטות תפוסות' : 'תפוס'),
      suiteCount > 1 && h('span', {}, h('small', { class: 'swatch-left' }, '1'), 'מספר הסוויטות שנשארו פנויות'),
      h('span', {}, h('i', { class: 'swatch holiday' }), 'ערב חג (מחיר סוף שבוע)')),
    h('p', { class: 'cal-summary' },
      h('span', {}, 'הגעה: ', h('strong', {}, state.checkIn ? dateText(state.checkIn) : '—')),
      h('span', {}, 'עזיבה: ', h('strong', {}, state.checkOut ? dateText(state.checkOut) : choosingOut ? 'בחרו בלוח' : '—')),
      suiteCount > 1 && state.checkIn && state.checkOut && h('span', { class: 'cal-free' }, suitesText(freeFor(state.checkIn, state.checkOut)), ' בתאריכים שבחרתם'),
      (state.checkIn || state.checkOut) && h('button', { type: 'button', class: 'link-btn', onclick: () => {
        state.checkIn = ''; state.checkOut = ''; state.calMessage = ''; renderDetail();
      } }, 'ניקוי')),
    h('p', { class: 'hint', 'aria-live': 'polite' }, state.calMessage || (state.checkIn ? '' : 'בחרו בלוח את תאריך ההגעה.')),
    h('input', { type: 'hidden', name: 'checkIn', value: state.checkIn }),
    h('input', { type: 'hidden', name: 'checkOut', value: state.checkOut }));
}

function currentPlan() {
  return content.plans.find((p) => p.id === state.planId) || content.plans[0];
}

function renderPicker() {
  const cur = content.site.currency;
  picker.replaceChildren(...content.plans.map((p) =>
    h('button', {
      type: 'button', class: 'plan-choice', 'aria-pressed': String(p.id === state.planId),
      onclick: () => selectPlan(p.id, true),
    },
    h('div', { class: 'arch' }, h('img', { src: p.image || '/images/hero-valley.svg', alt: '' })),
    h('div', {}, h('strong', {}, p.name), h('span', {}, `${money(p.pricePerNight, cur)} ללילה`)))));
}

function selectPlan(id, updateHash) {
  state.planId = id;
  const plan = currentPlan();
  keepValidDates(plan);
  if (updateHash) history.replaceState(null, '', `#${encodeURIComponent(id)}`);
  renderPicker();
  renderDetail();
}

function priceRows(plan, activeOptionId) {
  const cur = content.site.currency;
  const options = plan.priceOptions.length ? plan.priceOptions : [{ id: 'base', label: 'ללילה', minNights: 1, note: '' }];
  return options.map((o) => {
    const { weekday, weekend } = optionPrices(plan, o);
    const saving = plan.pricePerNight - weekday;
    return h('tr', { class: o.id === activeOptionId ? 'active' : '' },
      h('td', {}, o.label || nightsText(o.minNights), o.note && h('span', { class: 'note' }, o.note)),
      h('td', { class: 'num' }, money(weekday, cur),
        weekend !== weekday && h('span', { class: 'note' }, `${money(weekend, cur)} בסוף שבוע ובערב חג`)),
      h('td', { class: 'num hide-sm' }, saving > 0 ? h('span', { class: 'save' }, `חוסכים ${money(saving, cur)} ללילה`) : 'מחיר רגיל'),
      h('td', { class: 'num hide-sm' }, `${money(weekday * o.minNights, cur)} ${forNights(o.minNights)}`));
  });
}

function renderDetail() {
  const plan = currentPlan();
  if (!plan) {
    detail.replaceChildren(h('p', {}, 'אין מסלולים זמינים כרגע. התקשרו אלינו ונמצא לכם משהו.'));
    return;
  }
  const cur = content.site.currency;
  const nights = nightsBetween(state.checkIn, state.checkOut);
  const quote = nights > 0 ? priceFor(plan, nights, state.checkIn) : null;
  const minStay = minStayOf(plan);
  const tooShort = nights > 0 && nights < minStay;

  const status = h('div', { 'aria-live': 'polite' });

  const form = h('form', { class: 'booking-box', novalidate: true },
    h('h3', {}, 'בקשת הזמנה'),
    h('fieldset', { class: 'field dates' }, h('legend', {}, 'תאריכים'), renderCalendar(plan)),

    quote && !tooShort
      ? h('div', { class: 'quote' },
        // The prices actually charged, from the stay's price option.
        ...(quote.weekendNights && quote.weekendPerNight !== quote.perNight
          ? [
            quote.weekdayNights ? h('span', {}, `${nightsText(quote.weekdayNights)} באמצע השבוע × ${money(quote.perNight, cur)}`) : null,
            quote.weekdayNights ? h('span', { class: 'num' }, money(quote.perNight * quote.weekdayNights, cur)) : null,
            h('span', {}, `${nightsText(quote.weekendNights)} בסוף שבוע או בערב חג × ${money(quote.weekendPerNight, cur)}`),
            h('span', { class: 'num' }, money(quote.weekendPerNight * quote.weekendNights, cur)),
          ]
          : [
            h('span', {}, `${nightsText(nights)} × ${money(quote.perNight, cur)}`),
            h('span', { class: 'num' }, money(quote.total, cur)),
          ]),
        quote.saving > 0 ? h('span', {}, `מחיר "${quote.option.label}"`) : null,
        quote.saving > 0 ? h('span', { class: 'num save' }, `חוסכים ${money(quote.saving, cur)}`) : null,
        ...(hasWeekendPrice(plan) ? holidaysIn(state.checkIn, state.checkOut) : [])
          .map((name) => h('span', { class: 'holiday-note' }, `${name}: הלילה במחיר סוף שבוע`)),
        h('strong', {}, 'סה״כ'),
        h('span', { class: 'total' }, money(quote.total, cur)))
      : h('p', { class: tooShort ? 'notice error' : 'notice' },
        tooShort ? `במסלול הזה נדרשת שהות של ${nightsText(minStay)} לפחות.` : 'בחרו תאריכים כדי לראות את המחיר הכולל.'),

    h('div', { class: 'field-row' },
      h('div', { class: 'field' }, h('label', { for: 'name' }, 'שם מלא'), h('input', { id: 'name', name: 'name', autocomplete: 'name', required: true, value: state.contact.name || '' })),
      h('div', { class: 'field' }, h('label', { for: 'phone' }, 'טלפון (וואטסאפ)'), h('input', { id: 'phone', name: 'phone', type: 'tel', autocomplete: 'tel', dir: 'ltr', required: true, placeholder: '050-1234567', value: state.contact.phone || '' }),
        h('p', { class: 'hint' }, 'נשלח לכאן את פרטי הבקשה בוואטסאפ.'))),
    h('div', { class: 'field' }, h('label', { for: 'email' }, 'אימייל (לא חובה)'), h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', dir: 'ltr', value: state.contact.email || '' })),
    h('div', { class: 'field' }, h('label', { for: 'message' }, 'משהו שחשוב שנדע? (לא חובה)'), h('textarea', { id: 'message', name: 'message', rows: 3 }, state.contact.message || '')),
    status,
    h('button', { class: 'btn', type: 'submit' }, 'שליחת בקשת הזמנה'),
  );

  form.addEventListener('input', (e) => {
    if (['name', 'phone', 'email', 'message'].includes(e.target.name)) state.contact[e.target.name] = e.target.value;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!state.checkIn || !state.checkOut) {
      status.replaceChildren(h('p', { class: 'notice error' }, 'בחרו בלוח תאריך הגעה ותאריך עזיבה.'));
      detail.querySelector('.calendar .cal-day:not([disabled])')?.focus();
      return;
    }
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    // The guest must approve the place's policy before the request reaches the admins.
    const policy = (content.site.policy || '').trim();
    if (policy && !(await askPolicy(policy))) {
      btn.disabled = false;
      return;
    }
    try {
      const result = await api('/api/booking-requests', { method: 'POST', body: { ...data, planId: plan.id, policyAccepted: Boolean(policy) } });
      const checkIn = state.checkIn;
      Object.assign(state, { contact: {}, checkIn: '', checkOut: '', calMessage: '' });
      loadAvailability(); // these nights may now be full
      form.replaceChildren(
        h('h3', {}, 'בקשת ההזמנה נשלחה'),
        h('p', {}, `תודה, ${data.name}. קיבלנו את הבקשה שלכם למסלול "${plan.name}", ${nightsText(nights)} החל מ-${dateText(checkIn)}. `
          + (result.whatsapp ? `פרטי הבקשה יישלחו אליכם בוואטסאפ למספר ${data.phone}, וניצור איתכם קשר כדי לאשר.` : `ניצור איתכם קשר בטלפון ${data.phone} כדי לאשר.`)),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => renderDetail() }, 'בקשה נוספת'));
    } catch (err) {
      if (err.status === 409) {
        // Someone else took these nights meanwhile: refresh the calendar and ask for other dates.
        await loadAvailability();
        keepValidDates(plan);
        state.calMessage = err.message;
        renderDetail();
        detail.querySelector('.calendar')?.scrollIntoView({ block: 'center' });
        return;
      }
      status.replaceChildren(h('p', { class: 'notice error' }, err.message));
      btn.disabled = false;
    }
  });

  detail.replaceChildren(
    h('div', {},
      h('div', { class: 'arch' }, h('img', { src: plan.image || '/images/hero-valley.svg', alt: plan.name })),
      h('h3', { style: 'margin-top: 28px' }, 'מה כלול במסלול'),
      h('ul', { class: 'includes' }, ...plan.includes.map((i) => h('li', {}, i)))),
    h('div', {},
      h('h2', { id: plan.id }, plan.name),
      h('p', { class: 'plan-meta' }, `עד ${guestsText(plan.maxGuests)}. ${minStay > 1 ? `שהות מינימלית: ${nightsText(minStay)}.` : ''}`),
      h('p', {}, plan.description || plan.summary),
      h('h3', { style: 'margin-top: 28px' }, 'מחירים'),
      h('table', { class: 'price-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'משך השהות'), h('th', { class: 'num' }, 'ללילה'), h('th', { class: 'num hide-sm' }, 'חיסכון'), h('th', { class: 'num hide-sm' }, 'מחיר לדוגמה'))),
        h('tbody', {}, ...priceRows(plan, quote?.option?.id))),
      form),
  );
}

Promise.all([getContent(), loadAvailability()]).then(([c]) => {
  content = c;
  content.site ||= {};
  content.plans ||= [];
  fillSiteChrome(content);
  const fromHash = decodeURIComponent(location.hash.slice(1));
  state.planId = content.plans.some((p) => p.id === fromHash) ? fromHash : content.plans[0]?.id;
  renderPicker();
  renderDetail();
}).catch((err) => {
  detail.replaceChildren(h('p', { class: 'notice error' }, `לא הצלחנו לטעון את המסלולים: ${err.message}`));
});

// Shows the policy in a popup. Resolves true when the guest approves it, false when they close it.
function askPolicy(text) {
  return new Promise((resolve) => {
    const agree = h('input', { type: 'checkbox', id: 'policy-agree' });
    const approve = h('button', { class: 'btn', type: 'button', disabled: true }, 'מאשר/ת ושליחת הבקשה');
    const cancel = h('button', { class: 'btn btn-quiet', type: 'button' }, 'ביטול');
    const dialog = h('dialog', { class: 'policy-dialog', 'aria-labelledby': 'policy-title' },
      h('h2', { id: 'policy-title' }, 'מדיניות המקום'),
      h('p', { class: 'hint' }, 'יש לקרוא ולאשר את המדיניות כדי לשלוח את בקשת ההזמנה.'),
      h('div', { class: 'policy-text', tabindex: 0 }, ...paragraphs(text)),
      h('label', { class: 'policy-agree' }, agree, ' קראתי את המדיניות ואני מסכים/ה לה'),
      h('div', { class: 'policy-actions' }, approve, cancel));
    let approved = false;
    agree.addEventListener('change', () => { approve.disabled = !agree.checked; });
    approve.addEventListener('click', () => { approved = true; dialog.close(); });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { dialog.remove(); resolve(approved); });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('.policy-text').scrollTop = 0;
  });
}
