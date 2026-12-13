import { api, getContent, fillSiteChrome, h, money, priceFor } from './common.js';

const picker = document.getElementById('plan-picker');
const detail = document.getElementById('plan-detail');

let content = null;
const state = { planId: null, checkIn: '', checkOut: '', guests: 2, contact: {} };

const iso = (d) => d.toISOString().slice(0, 10);
const nightsBetween = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
    h('div', {}, h('strong', {}, p.name), h('span', {}, `${money(p.pricePerNight, cur)} a night`)))));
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
  const options = plan.priceOptions.length ? plan.priceOptions : [{ id: 'base', label: 'Per night', minNights: 1, discountPercent: 0, note: '' }];
  return options.map((o) => {
    const perNight = plan.pricePerNight * (1 - o.discountPercent / 100);
    return h('tr', { class: o.id === activeOptionId ? 'active' : '' },
      h('td', {}, o.label || plural(o.minNights, 'night'), o.note && h('span', { class: 'note' }, o.note)),
      h('td', { class: 'num' }, money(perNight, cur)),
      h('td', { class: 'num hide-sm' }, o.discountPercent ? h('span', { class: 'save' }, `${o.discountPercent}% off`) : 'Standard rate'),
      h('td', { class: 'num hide-sm' }, `${money(perNight * o.minNights, cur)} for ${plural(o.minNights, 'night')}`));
  });
}

function renderDetail() {
  const plan = currentPlan();
  if (!plan) {
    detail.replaceChildren(h('p', {}, 'No plans are available right now. Call us and we will find something for you.'));
    return;
  }
  const cur = content.site.currency;
  const nights = nightsBetween(state.checkIn, state.checkOut);
  const quote = nights > 0 ? priceFor(plan, nights) : null;
  const minStay = priceFor(plan, 1).minStay;
  const tooShort = nights > 0 && nights < minStay;

  const today = iso(new Date());
  const minOut = state.checkIn ? iso(new Date(Date.parse(state.checkIn) + minStay * 86400000)) : today;

  const status = h('div', { 'aria-live': 'polite' });

  const form = h('form', { class: 'booking-box', novalidate: true },
    h('h3', {}, 'Request your dates'),
    h('div', { class: 'field-row' },
      h('div', { class: 'field' }, h('label', { for: 'checkIn' }, 'Check-in'),
        h('input', { type: 'date', id: 'checkIn', name: 'checkIn', min: today, value: state.checkIn, required: true,
          onchange: (e) => {
            state.checkIn = e.target.value;
            if (state.checkIn && nightsBetween(state.checkIn, state.checkOut) < minStay) {
              state.checkOut = iso(new Date(Date.parse(state.checkIn) + minStay * 86400000));
            }
            renderDetail();
            document.getElementById('checkOut')?.focus();
          } })),
      h('div', { class: 'field' }, h('label', { for: 'checkOut' }, 'Check-out'),
        h('input', { type: 'date', id: 'checkOut', name: 'checkOut', min: minOut, value: state.checkOut, required: true,
          onchange: (e) => { state.checkOut = e.target.value; renderDetail(); document.getElementById('guests')?.focus(); } })),
      h('div', { class: 'field' }, h('label', { for: 'guests' }, 'Guests'),
        h('select', { id: 'guests', name: 'guests', onchange: (e) => { state.guests = Number(e.target.value); } },
          ...Array.from({ length: plan.maxGuests || 2 }, (_, i) => h('option', { value: i + 1, selected: i + 1 === state.guests }, plural(i + 1, 'guest')))))),

    quote && !tooShort
      ? h('div', { class: 'quote' },
        h('span', {}, `${plural(nights, 'night')} × ${money(plan.pricePerNight, cur)}`),
        h('span', { class: 'num' }, money(quote.full, cur)),
        quote.discount ? h('span', {}, `${quote.option.label} (${quote.discount}% off)`) : null,
        quote.discount ? h('span', { class: 'num' }, `−${money(quote.full - quote.total, cur)}`) : null,
        h('strong', {}, 'Total'),
        h('span', { class: 'total' }, money(quote.total, cur)))
      : h('p', { class: tooShort ? 'notice error' : 'notice' },
        tooShort ? `${plan.name} needs a stay of at least ${plural(minStay, 'night')}.` : 'Choose your dates to see the total for your stay.'),

    h('div', { class: 'field-row' },
      h('div', { class: 'field' }, h('label', { for: 'name' }, 'Full name'), h('input', { id: 'name', name: 'name', autocomplete: 'name', required: true, value: state.contact.name || '' })),
      h('div', { class: 'field' }, h('label', { for: 'phone' }, 'Phone'), h('input', { id: 'phone', name: 'phone', type: 'tel', autocomplete: 'tel', value: state.contact.phone || '' }))),
    h('div', { class: 'field' }, h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', value: state.contact.email || '' }),
      h('p', { class: 'hint' }, 'Give us a phone number or an email so we can confirm.')),
    h('div', { class: 'field' }, h('label', { for: 'message' }, 'Anything we should know? (optional)'), h('textarea', { id: 'message', name: 'message', rows: 3 }, state.contact.message || '')),
    status,
    h('button', { class: 'btn', type: 'submit' }, 'Send booking request'),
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
      await api('/api/booking-requests', { method: 'POST', body: { ...data, planId: plan.id } });
      state.contact = {};
      form.replaceChildren(
        h('h3', {}, 'Booking request sent'),
        h('p', {}, `Thank you, ${data.name}. We have your request for ${plan.name}, ${plural(nights, 'night')} from ${state.checkIn}. We will contact you ${data.email ? `at ${data.email}` : `on ${data.phone}`} to confirm.`),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => renderDetail() }, 'Make another request'));
    } catch (err) {
      status.replaceChildren(h('p', { class: 'notice error' }, err.message));
      btn.disabled = false;
    }
  });

  detail.replaceChildren(
    h('div', {},
      h('div', { class: 'arch' }, h('img', { src: plan.image || '/images/hero-valley.svg', alt: plan.name })),
      h('h3', { style: 'margin-top: 28px' }, 'Included in this plan'),
      h('ul', { class: 'includes' }, ...plan.includes.map((i) => h('li', {}, i)))),
    h('div', {},
      h('h2', { id: plan.id }, plan.name),
      h('p', { class: 'plan-meta' }, `Up to ${plural(plan.maxGuests, 'guest')}. ${minStay > 1 ? `Minimum stay ${plural(minStay, 'night')}.` : ''}`),
      h('p', {}, plan.description || plan.summary),
      h('h3', { style: 'margin-top: 28px' }, 'Prices'),
      h('table', { class: 'price-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Length of stay'), h('th', { class: 'num' }, 'Per night'), h('th', { class: 'num hide-sm' }, 'Discount'), h('th', { class: 'num hide-sm' }, 'Example total'))),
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
  detail.replaceChildren(h('p', { class: 'notice error' }, `Plans could not load: ${err.message}`));
});
