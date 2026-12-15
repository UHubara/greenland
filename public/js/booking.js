import { api, getContent, fillSiteChrome, h, money, priceFor, nightsText, forNights, guestsText, dateText, weekendPrice, hasWeekendPrice } from './common.js';

const picker = document.getElementById('plan-picker');
const detail = document.getElementById('plan-detail');

let content = null;
const state = { planId: null, checkIn: '', checkOut: '', guests: 2, contact: {} };

const iso = (d) => d.toISOString().slice(0, 10);
const nightsBetween = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : 0);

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
  const minStay = priceFor(plan, 1).minStay;
  if (state.checkIn && nightsBetween(state.checkIn, state.checkOut) < minStay) {
    const out = new Date(state.checkIn); out.setDate(out.getDate() + minStay);
    state.checkOut = iso(out);
  }
  state.guests = Math.min(state.guests, plan.maxGuests || 2);
  if (updateHash) history.replaceState(null, '', `#${encodeURIComponent(id)}`);
  renderPicker();
  renderDetail();
}

function priceRows(plan, activeOptionId) {
  const cur = content.site.currency;
  const options = plan.priceOptions.length ? plan.priceOptions : [{ id: 'base', label: 'ללילה', minNights: 1, discountPercent: 0, note: '' }];
  const weekend = hasWeekendPrice(plan);
  return options.map((o) => {
    const factor = 1 - o.discountPercent / 100;
    const perNight = plan.pricePerNight * factor;
    return h('tr', { class: o.id === activeOptionId ? 'active' : '' },
      h('td', {}, o.label || nightsText(o.minNights), o.note && h('span', { class: 'note' }, o.note)),
      h('td', { class: 'num' }, money(perNight, cur),
        weekend && h('span', { class: 'note' }, `${money(weekendPrice(plan) * factor, cur)} בסוף שבוע`)),
      h('td', { class: 'num hide-sm' }, o.discountPercent ? h('span', { class: 'save' }, `${o.discountPercent}% הנחה`) : 'מחיר רגיל'),
      h('td', { class: 'num hide-sm' }, `${money(perNight * o.minNights, cur)} ${forNights(o.minNights)}`));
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
  const minStay = priceFor(plan, 1).minStay;
  const tooShort = nights > 0 && nights < minStay;

  const today = iso(new Date());
  const minOut = state.checkIn ? iso(new Date(Date.parse(state.checkIn) + minStay * 86400000)) : today;

  const status = h('div', { 'aria-live': 'polite' });

  const form = h('form', { class: 'booking-box', novalidate: true },
    h('h3', {}, 'בקשת הזמנה'),
    h('div', { class: 'field-row' },
      h('div', { class: 'field' }, h('label', { for: 'checkIn' }, 'תאריך הגעה'),
        h('input', { type: 'date', id: 'checkIn', name: 'checkIn', min: today, value: state.checkIn, required: true,
          onchange: (e) => {
            state.checkIn = e.target.value;
            if (state.checkIn && nightsBetween(state.checkIn, state.checkOut) < minStay) {
              state.checkOut = iso(new Date(Date.parse(state.checkIn) + minStay * 86400000));
            }
            renderDetail();
            document.getElementById('checkOut')?.focus();
          } })),
      h('div', { class: 'field' }, h('label', { for: 'checkOut' }, 'תאריך עזיבה'),
        h('input', { type: 'date', id: 'checkOut', name: 'checkOut', min: minOut, value: state.checkOut, required: true,
          onchange: (e) => { state.checkOut = e.target.value; renderDetail(); document.getElementById('guests')?.focus(); } })),
      h('div', { class: 'field' }, h('label', { for: 'guests' }, 'מספר אורחים'),
        h('select', { id: 'guests', name: 'guests', onchange: (e) => { state.guests = Number(e.target.value); } },
          ...Array.from({ length: plan.maxGuests || 2 }, (_, i) => h('option', { value: i + 1, selected: i + 1 === state.guests }, guestsText(i + 1)))))),

    quote && !tooShort
      ? h('div', { class: 'quote' },
        ...(quote.weekendNights && hasWeekendPrice(plan)
          ? [
            quote.weekdayNights ? h('span', {}, `${nightsText(quote.weekdayNights)} באמצע השבוע × ${money(plan.pricePerNight, cur)}`) : null,
            quote.weekdayNights ? h('span', { class: 'num' }, money(plan.pricePerNight * quote.weekdayNights, cur)) : null,
            h('span', {}, `${nightsText(quote.weekendNights)} בסוף שבוע × ${money(weekendPrice(plan), cur)}`),
            h('span', { class: 'num' }, money(weekendPrice(plan) * quote.weekendNights, cur)),
          ]
          : [
            h('span', {}, `${nightsText(nights)} × ${money(plan.pricePerNight, cur)}`),
            h('span', { class: 'num' }, money(quote.full, cur)),
          ]),
        quote.discount ? h('span', {}, `${quote.option.label} (${quote.discount}% הנחה)`) : null,
        quote.discount ? h('span', { class: 'num' }, `חוסכים ${money(quote.full - quote.total, cur)}`) : null,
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
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const result = await api('/api/booking-requests', { method: 'POST', body: { ...data, planId: plan.id } });
      state.contact = {};
      form.replaceChildren(
        h('h3', {}, 'בקשת ההזמנה נשלחה'),
        h('p', {}, `תודה, ${data.name}. קיבלנו את הבקשה שלכם למסלול "${plan.name}", ${nightsText(nights)} החל מ-${dateText(state.checkIn)}. `
          + (result.whatsapp ? `פרטי הבקשה יישלחו אליכם בוואטסאפ למספר ${data.phone}, וניצור איתכם קשר כדי לאשר.` : `ניצור איתכם קשר בטלפון ${data.phone} כדי לאשר.`)),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => renderDetail() }, 'בקשה נוספת'));
    } catch (err) {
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
        h('thead', {}, h('tr', {}, h('th', {}, 'משך השהות'), h('th', { class: 'num' }, 'ללילה'), h('th', { class: 'num hide-sm' }, 'הנחה'), h('th', { class: 'num hide-sm' }, 'מחיר לדוגמה'))),
        h('tbody', {}, ...priceRows(plan, quote?.option?.id))),
      form),
  );
}

getContent().then((c) => {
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
