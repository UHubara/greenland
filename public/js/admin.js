import { api, h, money } from './common.js';

const panel = document.getElementById('panel');
const saveBar = document.getElementById('save-bar');
const toastEl = document.getElementById('toast');
const tabs = [...document.querySelectorAll('[role=tab]')];

let saved = null;      // last saved content
let draft = null;      // content being edited
let requests = [];
let activeTab = 'details';
let removedUploads = new Set(); // uploaded files removed from the gallery, deleted from disk on save

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- feedback ----------

let toastTimer;
function toast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

function markDirty() {
  saveBar.hidden = JSON.stringify(draft) === JSON.stringify(saved);
}

window.addEventListener('beforeunload', (e) => {
  if (!saveBar.hidden) { e.preventDefault(); e.returnValue = ''; }
});

// ---------- form helpers ----------

function field(label, value, onInput, { type = 'text', multiline = false, hint, ...attrs } = {}) {
  const fid = `f-${newId()}`;
  const input = multiline
    ? h('textarea', { id: fid, rows: attrs.rows || 4, ...attrs }, value ?? '')
    : h('input', { id: fid, type, value: value ?? '', ...attrs });
  input.addEventListener('input', () => {
    onInput(type === 'number' ? Number(input.value) : input.value);
    markDirty();
  });
  return h('div', { class: 'field' }, h('label', { for: fid }, label), input, hint && h('p', { class: 'hint' }, hint));
}

function move(list, index, delta) {
  const to = index + delta;
  if (to < 0 || to >= list.length) return;
  [list[index], list[to]] = [list[to], list[index]];
}

function rerender() { render(); markDirty(); }

// ---------- tabs ----------

function selectTab(name, focus = false) {
  activeTab = name;
  tabs.forEach((t) => {
    const on = t.dataset.tab === name;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && focus) t.focus();
  });
  panel.setAttribute('aria-labelledby', `tab-${name}`);
  history.replaceState(null, '', `#${name}`);
  render();
}

tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t.dataset.tab));
  t.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) selectTab(tabs[(i + d + tabs.length) % tabs.length].dataset.tab, true);
  });
});

function render() {
  const views = { details: renderDetails, photos: renderPhotos, plans: renderPlans, requests: renderRequests };
  panel.replaceChildren(...[views[activeTab]()].flat().filter((x) => x != null && x !== false));
  updateBadge();
}

function head(title, text, ...actions) {
  return h('div', { class: 'panel-head' }, h('div', {}, h('h1', {}, title), text && h('p', {}, text)), actions.length ? h('div', {}, ...actions) : null);
}

// ---------- suite details ----------

function renderDetails() {
  const s = draft.site;
  const set = (key) => (v) => { s[key] = v; };
  return [
    head('Suite details', 'The name, text and contact details shown on the home page and in the footer.'),
    h('div', { class: 'box' },
      h('h2', {}, 'Name and description'),
      h('div', { class: 'grid-2' },
        field('Name', s.name, set('name'), { maxlength: 80 }),
        field('Tagline', s.tagline, set('tagline'), { maxlength: 160, hint: 'Shown under the name at the top of the home page.' })),
      field('Short introduction', s.intro, set('intro'), { multiline: true, rows: 2, maxlength: 600 }),
      field('About the place', s.description, set('description'), { multiline: true, rows: 8, maxlength: 4000, hint: 'Leave a blank line between paragraphs.' })),
    h('div', { class: 'box' },
      h('h2', {}, 'Stay and contact'),
      h('div', { class: 'grid-2' },
        field('Check-in time', s.checkIn, set('checkIn'), { placeholder: '15:00' }),
        field('Check-out time', s.checkOut, set('checkOut'), { placeholder: '11:00' }),
        field('Phone', s.phone, set('phone'), { type: 'tel' }),
        field('Email', s.email, set('email'), { type: 'email' }),
        field('Address', s.address, set('address')),
        field('Currency symbol', s.currency, set('currency'), { maxlength: 6, hint: 'For example ₪, $ or €.' }))),
    h('div', { class: 'box' },
      h('h2', {}, 'What every suite has'),
      h('p', { class: 'hint' }, 'Short highlights shown on the home page.'),
      h('div', { class: 'row-list' }, ...draft.highlights.map((x, i) =>
        h('div', { class: 'row' },
          field('Title', x.title, (v) => { x.title = v; }),
          field('Text', x.text, (v) => { x.text = v; }),
          h('div', { style: 'padding-top: 30px' },
            h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => { draft.highlights.splice(i, 1); rerender(); } }, 'Remove'))))),
      h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: () => { draft.highlights.push({ id: newId(), title: '', text: '' }); rerender(); } }, 'Add highlight')),
    h('div', { class: 'box' },
      h('h2', {}, 'Start over'),
      h('p', {}, 'Replace all text, photos and plans with the original template content. Booking requests are kept.'),
      h('button', {
        class: 'btn btn-danger btn-small', type: 'button',
        onclick: async () => {
          if (!confirm('Replace all website content with the template content? This cannot be undone.')) return;
          try {
            saved = await api('/api/content/reset', { method: 'POST' });
            draft = clone(saved);
            rerender();
            toast('Template content restored');
          } catch (err) { handleError(err); }
        },
      }, 'Restore template content')),
  ];
}

// ---------- photos ----------

async function uploadFiles(files) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) return;
  const form = new FormData();
  list.forEach((f) => form.append('photos', f));
  toast(`Uploading ${list.length} photo${list.length > 1 ? 's' : ''}…`);
  try {
    const { files: uploaded } = await api('/api/uploads', { method: 'POST', body: form });
    uploaded.forEach((f) => draft.gallery.push({ id: newId(), url: f.url, caption: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }));
    rerender();
    toast('Photos added. Save changes to publish them.');
  } catch (err) { handleError(err); }
}

function renderPhotos() {
  const fileInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', multiple: true, class: 'visually-hidden', id: 'photo-input',
    onchange: (e) => uploadFiles(e.target.files) });
  const zone = h('label', { class: 'dropzone', for: 'photo-input' },
    h('strong', {}, 'Add photos'),
    h('p', {}, 'Drop photos here or select to choose files. JPG, PNG, WebP or AVIF, up to 10 MB each.'));
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); uploadFiles(e.dataTransfer.files); });

  return [
    head('Photos', 'Photos appear in the home page gallery in this order. One of them is the main photo at the top of the page.'),
    fileInput, zone,
    draft.gallery.length
      ? h('div', { class: 'photo-grid' }, ...draft.gallery.map((g, i) => {
        const isHero = draft.site.heroImage === g.url;
        return h('div', { class: `photo${isHero ? ' is-hero' : ''}` },
          h('img', { src: g.url, alt: g.caption || '' }),
          h('div', { class: 'body' },
            isHero && h('span', { class: 'tag' }, 'Main photo'),
            field('Caption', g.caption, (v) => { g.caption = v; }),
            h('div', { class: 'actions' },
              !isHero && h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { draft.site.heroImage = g.url; rerender(); } }, 'Make main photo'),
              h('button', { class: 'btn btn-quiet', type: 'button', disabled: i === 0, 'aria-label': 'Move earlier', onclick: () => { move(draft.gallery, i, -1); rerender(); } }, 'Earlier'),
              h('button', { class: 'btn btn-quiet', type: 'button', disabled: i === draft.gallery.length - 1, 'aria-label': 'Move later', onclick: () => { move(draft.gallery, i, 1); rerender(); } }, 'Later'),
              h('button', { class: 'btn btn-danger', type: 'button', onclick: () => {
                draft.gallery.splice(i, 1);
                if (g.url.startsWith('/uploads/')) removedUploads.add(g.url);
                rerender();
              } }, 'Remove'))));
      }))
      : h('p', { class: 'empty' }, 'No photos yet. Add some above to fill the gallery.'),
  ];
}

// ---------- plans ----------

const openPlans = new Set();

function renderPlans() {
  const cur = draft.site.currency || '₪';
  return [
    head('Plans and prices', 'Each plan has a base price per night and price options for longer stays.',
      h('button', { class: 'btn btn-small', type: 'button', onclick: () => {
        const plan = { id: newId(), name: 'New plan', summary: '', description: '', image: draft.gallery[0]?.url || '', maxGuests: 2, pricePerNight: 1000, includes: [],
          priceOptions: [{ id: newId(), label: 'One night', minNights: 1, discountPercent: 0, note: '' }] };
        draft.plans.push(plan);
        openPlans.add(plan.id);
        rerender();
      } }, 'Add plan')),
    draft.plans.length ? null : h('p', { class: 'empty' }, 'No plans yet. Add a plan so guests can book.'),
    ...draft.plans.map((p, i) => {
      const details = h('details', { class: 'plan-editor', open: openPlans.has(p.id) },
        h('summary', {},
          p.image ? h('img', { src: p.image, alt: '' }) : null,
          h('div', {}, h('strong', {}, p.name || 'Untitled plan'), h('span', {}, `${money(p.pricePerNight, cur)} a night, ${p.priceOptions.length} price option${p.priceOptions.length === 1 ? '' : 's'}`))),
        h('div', { class: 'body' },
          h('div', { class: 'grid-2' },
            field('Plan name', p.name, (v) => { p.name = v; }),
            field('Short summary', p.summary, (v) => { p.summary = v; }, { hint: 'Shown on the home page.' }),
            field(`Base price per night (${cur})`, p.pricePerNight, (v) => { p.pricePerNight = v; updatePreviews(); }, { type: 'number', min: 0, step: 10 }),
            field('Maximum guests', p.maxGuests, (v) => { p.maxGuests = v; }, { type: 'number', min: 1, max: 20 })),
          field('Description', p.description, (v) => { p.description = v; }, { multiline: true, rows: 3 }),
          field('What the plan includes', p.includes.join('\n'), (v) => { p.includes = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { multiline: true, rows: 6, hint: 'One item per line.' }),

          h('h3', {}, 'Photo'),
          draft.gallery.length
            ? h('div', { class: 'image-choices', role: 'radiogroup', 'aria-label': 'Plan photo' }, ...draft.gallery.map((g) =>
              h('label', { title: g.caption },
                h('input', { type: 'radio', name: `img-${p.id}`, value: g.url, checked: p.image === g.url, onchange: () => { p.image = g.url; rerender(); } }),
                h('img', { src: g.url, alt: g.caption || 'Photo' }))))
            : h('p', { class: 'hint' }, 'Add photos in the Photos tab, then choose one here.'),

          h('h3', {}, 'Price options'),
          h('p', { class: 'hint' }, 'Guests get the option with the highest number of nights their stay reaches. The first option sets the minimum stay.'),
          h('table', { class: 'options-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'From nights'), h('th', {}, 'Discount %'), h('th', {}, 'Note (optional)'), h('th', {}, 'Per night'), h('th', {}, h('span', { class: 'visually-hidden' }, 'Remove')))),
            h('tbody', {}, ...p.priceOptions.map((o, oi) => {
              const preview = h('td', { class: 'preview', 'data-preview': '' });
              const update = () => { preview.textContent = money(p.pricePerNight * (1 - (Number(o.discountPercent) || 0) / 100), cur); };
              preview.update = update; update();
              const inp = (key, attrs) => {
                const el = h('input', { value: o[key], 'aria-label': attrs.label, ...attrs, label: null });
                el.addEventListener('input', () => { o[key] = attrs.type === 'number' ? Number(el.value) : el.value; update(); markDirty(); });
                el.addEventListener('change', () => { if (key === 'minNights') { p.priceOptions.sort((a, b) => a.minNights - b.minNights); rerender(); } });
                return el;
              };
              return h('tr', {},
                h('td', {}, inp('label', { label: 'Option name', placeholder: 'e.g. Two nights' })),
                h('td', {}, inp('minNights', { label: 'From nights', type: 'number', min: 1, max: 60 })),
                h('td', {}, inp('discountPercent', { label: 'Discount percent', type: 'number', min: 0, max: 90, step: 1 })),
                h('td', { class: 'note-cell' }, inp('note', { label: 'Note', placeholder: 'Optional' })),
                preview,
                h('td', {}, h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => { p.priceOptions.splice(oi, 1); rerender(); } }, 'Remove')));
            }))),
          h('button', { class: 'btn btn-quiet btn-small', type: 'button', style: 'margin-top: 10px', onclick: () => {
            const last = p.priceOptions.at(-1);
            const n = last ? last.minNights + 1 : 1;
            p.priceOptions.push({ id: newId(), label: `${n} nights or more`, minNights: n, discountPercent: last ? Math.min(90, last.discountPercent + 5) : 0, note: '' });
            rerender();
          } }, 'Add price option'),

          h('div', { class: 'plan-tools' },
            h('button', { class: 'btn btn-quiet btn-small', type: 'button', disabled: i === 0, onclick: () => { move(draft.plans, i, -1); rerender(); } }, 'Move up'),
            h('button', { class: 'btn btn-quiet btn-small', type: 'button', disabled: i === draft.plans.length - 1, onclick: () => { move(draft.plans, i, 1); rerender(); } }, 'Move down'),
            h('span', { class: 'spacer' }),
            h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => {
              if (!confirm(`Delete the plan "${p.name}"? It disappears from the website after you save.`)) return;
              draft.plans.splice(i, 1); openPlans.delete(p.id); rerender();
            } }, 'Delete plan'))));
      details.addEventListener('toggle', () => { details.open ? openPlans.add(p.id) : openPlans.delete(p.id); });
      return details;
    }),
  ];
}

function updatePreviews() {
  panel.querySelectorAll('[data-preview]').forEach((td) => td.update?.());
}

// ---------- booking requests ----------

const STATUS_LABELS = { new: 'New', confirmed: 'Confirmed', declined: 'Declined', archived: 'Archived' };

function updateBadge() {
  const n = requests.filter((r) => r.status === 'new').length;
  const badge = document.getElementById('new-count');
  badge.hidden = !n;
  badge.textContent = n;
}

function renderRequests() {
  return [
    head('Booking requests', 'Requests sent from the booking page. Contact the guest to confirm, then set the status.',
      h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: loadRequests }, 'Refresh')),
    requests.length
      ? h('div', { class: 'requests' }, ...requests.map((r) =>
        h('article', { class: `request status-${r.status}` },
          h('div', {},
            h('h3', {}, `${r.name}, ${r.planName}`),
            h('p', {}, `${r.checkIn} to ${r.checkOut}, ${r.nights} night${r.nights === 1 ? '' : 's'}, ${r.guests} guest${r.guests === 1 ? '' : 's'}`),
            h('p', {}, r.phone && h('a', { href: `tel:${r.phone}` }, r.phone), r.phone && r.email ? ', ' : '', r.email && h('a', { href: `mailto:${r.email}` }, r.email)),
            h('p', { class: 'hint' }, `Received ${new Date(r.createdAt).toLocaleString()}`)),
          h('div', {},
            h('p', { class: 'money' }, money(r.estimatedTotal, r.currency)),
            h('p', { class: 'hint', style: 'text-align:right' }, r.discountPercent ? `${r.priceOption}, ${r.discountPercent}% off` : r.priceOption || 'Standard rate'),
            h('div', { class: 'controls' },
              h('select', { 'aria-label': `Status of request from ${r.name}`, onchange: async (e) => {
                try { Object.assign(r, await api(`/api/booking-requests/${r.id}`, { method: 'PATCH', body: { status: e.target.value } })); render(); toast(`Marked as ${STATUS_LABELS[r.status].toLowerCase()}`); }
                catch (err) { handleError(err); }
              } }, ...Object.entries(STATUS_LABELS).map(([v, l]) => h('option', { value: v, selected: r.status === v }, l))),
              h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: async () => {
                if (!confirm(`Delete the request from ${r.name}? This cannot be undone.`)) return;
                try { await api(`/api/booking-requests/${r.id}`, { method: 'DELETE' }); requests = requests.filter((x) => x.id !== r.id); render(); toast('Request deleted'); }
                catch (err) { handleError(err); }
              } }, 'Delete'))),
          r.message && h('p', { class: 'msg' }, r.message))))
      : h('p', { class: 'empty' }, 'No booking requests yet. They appear here when guests send one from the booking page.'),
  ];
}

async function loadRequests() {
  try {
    requests = await api('/api/booking-requests');
    if (activeTab === 'requests') render(); else updateBadge();
  } catch (err) { handleError(err); }
}

// ---------- save / discard / sign out ----------

function handleError(err) {
  if (err.status === 401) { location.href = '/login'; return; }
  toast(err.message, true);
}

document.getElementById('save').addEventListener('click', async () => {
  const btn = document.getElementById('save');
  btn.disabled = true;
  try {
    saved = await api('/api/content', { method: 'PUT', body: draft });
    draft = clone(saved);
    const inUse = JSON.stringify(saved);
    await Promise.all([...removedUploads].filter((u) => !inUse.includes(u)).map((u) =>
      api(`/api/uploads/${encodeURIComponent(u.split('/').pop())}`, { method: 'DELETE' }).catch(() => {})));
    removedUploads = new Set();
    rerender();
    toast('Changes saved. The website is up to date.');
  } catch (err) { handleError(err); }
  btn.disabled = false;
});

document.getElementById('discard').addEventListener('click', () => {
  draft = clone(saved);
  removedUploads = new Set();
  rerender();
  toast('Changes discarded');
});

document.getElementById('sign-out').addEventListener('click', async () => {
  if (!saveBar.hidden && !confirm('You have unsaved changes. Sign out anyway?')) return;
  saveBar.hidden = true;
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  location.href = '/login';
});

// ---------- start ----------

(async () => {
  try {
    saved = await api('/api/content');
    saved.site ||= {}; saved.highlights ||= []; saved.gallery ||= []; saved.plans ||= [];
    draft = clone(saved);
    const fromHash = location.hash.slice(1);
    selectTab(tabs.some((t) => t.dataset.tab === fromHash) ? fromHash : 'details');
    loadRequests();
  } catch (err) {
    handleError(err);
  }
})();
