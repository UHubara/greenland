import { api, h, money, nightsText, guestsText, dateText, weekendPrice, hasWeekendPrice } from './common.js';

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

// wide: take the full row in a two-column grid, for values that can be long (email, address).
function field(label, value, onInput, { type = 'text', multiline = false, hint, wide = false, ...attrs } = {}) {
  const fid = `f-${newId()}`;
  const input = multiline
    ? h('textarea', { id: fid, rows: attrs.rows || 4, ...attrs }, value ?? '')
    : h('input', { id: fid, type, value: value ?? '', ...attrs });
  input.addEventListener('input', () => {
    onInput(type === 'number' ? Number(input.value) : input.value);
    markDirty();
  });
  return h('div', { class: wide ? 'field wide' : 'field' }, h('label', { for: fid }, label), input, hint && h('p', { class: 'hint' }, hint));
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
    const d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0; // right-to-left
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
    head('פרטי המקום', 'השם, הטקסטים ופרטי הקשר שמופיעים בדף הבית ובתחתית האתר.'),
    h('div', { class: 'box' },
      h('h2', {}, 'שם ותיאור'),
      h('div', { class: 'grid-2' },
        field('שם', s.name, set('name'), { maxlength: 80 }),
        field('שורת תיאור', s.tagline, set('tagline'), { maxlength: 160, hint: 'מופיעה מתחת לשם בראש דף הבית.' })),
      field('פסקת פתיחה', s.intro, set('intro'), { multiline: true, rows: 2, maxlength: 600 }),
      field('על המקום', s.description, set('description'), { multiline: true, rows: 8, maxlength: 4000, hint: 'השאירו שורה ריקה בין פסקאות.' })),
    h('div', { class: 'box' },
      h('h2', {}, 'שהות ויצירת קשר'),
      h('div', { class: 'grid-2' },
        field('שעת כניסה', s.checkIn, set('checkIn'), { placeholder: '15:00', dir: 'ltr' }),
        field('שעת יציאה', s.checkOut, set('checkOut'), { placeholder: '11:00', dir: 'ltr' }),
        field('טלפון', s.phone, set('phone'), { type: 'tel', dir: 'ltr' }),
        field('אימייל', s.email, set('email'), { type: 'email', dir: 'ltr', wide: true }),
        field('כתובת', s.address, set('address'), { wide: true }),
        field('סמל מטבע', s.currency, set('currency'), { maxlength: 6, hint: 'למשל ₪, $ או €.' }),
        field('מספר הסוויטות', s.suiteCount || 1, set('suiteCount'), { type: 'number', min: 1, max: 50,
          hint: 'כל המסלולים חולקים את הסוויטות האלה. לילה מסומן כתפוס ביומן כשכל הסוויטות בו תפוסות (בקשות חדשות ומאושרות).' }))),
    h('div', { class: 'box' },
      h('h2', {}, 'מדיניות המקום'),
      field('טקסט המדיניות', s.policy, set('policy'), { multiline: true, rows: 10, maxlength: 6000,
        hint: 'מופיע בחלון קופץ כשאורח שולח בקשת הזמנה. הבקשה נשלחת רק אחרי שהאורח מאשר. השאירו שורה ריקה בין פסקאות. אם השדה ריק, לא יופיע חלון.' })),
    h('div', { class: 'box' },
      h('h2', {}, 'מה יש בכל סוויטה'),
      h('p', { class: 'hint' }, 'נקודות קצרות שמופיעות בדף הבית.'),
      h('div', { class: 'row-list' }, ...draft.highlights.map((x, i) =>
        h('div', { class: 'row' },
          field('כותרת', x.title, (v) => { x.title = v; }),
          field('טקסט', x.text, (v) => { x.text = v; }),
          h('div', { style: 'padding-top: 30px' },
            h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => { draft.highlights.splice(i, 1); rerender(); } }, 'הסרה'))))),
      h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: () => { draft.highlights.push({ id: newId(), title: '', text: '' }); rerender(); } }, 'הוספת נקודה')),
    h('div', { class: 'box' },
      h('h2', {}, 'התחלה מחדש'),
      h('p', {}, 'החלפת כל הטקסטים, התמונות והמסלולים בתוכן המקורי של התבנית. בקשות ההזמנה נשמרות.'),
      h('button', {
        class: 'btn btn-danger btn-small', type: 'button',
        onclick: async () => {
          if (!confirm('להחליף את כל תוכן האתר בתוכן התבנית? אי אפשר לבטל את הפעולה.')) return;
          try {
            saved = await api('/api/content/reset', { method: 'POST' });
            draft = clone(saved);
            rerender();
            toast('תוכן התבנית שוחזר');
          } catch (err) { handleError(err); }
        },
      }, 'שחזור תוכן התבנית')),
  ];
}

// ---------- photos ----------

async function uploadFiles(files) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) return;
  const form = new FormData();
  list.forEach((f) => form.append('photos', f));
  toast(list.length === 1 ? 'מעלה תמונה…' : `מעלה ${list.length} תמונות…`);
  try {
    const { files: uploaded } = await api('/api/uploads', { method: 'POST', body: form });
    uploaded.forEach((f) => draft.gallery.push({ id: newId(), url: f.url, caption: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }));
    rerender();
    toast('התמונות נוספו. שמרו את השינויים כדי לפרסם אותן.');
  } catch (err) { handleError(err); }
}

function renderPhotos() {
  const fileInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', multiple: true, class: 'visually-hidden', id: 'photo-input',
    onchange: (e) => uploadFiles(e.target.files) });
  const zone = h('label', { class: 'dropzone', for: 'photo-input' },
    h('strong', {}, 'הוספת תמונות'),
    h('p', {}, 'גררו תמונות לכאן או לחצו כדי לבחור קבצים. JPG, PNG, WebP או AVIF, עד 10MB כל אחת.'));
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); uploadFiles(e.dataTransfer.files); });

  return [
    head('תמונות', 'התמונות מופיעות בגלריה בדף הבית לפי הסדר הזה. אחת מהן היא התמונה הראשית בראש הדף.'),
    fileInput, zone,
    draft.gallery.length
      ? h('div', { class: 'photo-grid' }, ...draft.gallery.map((g, i) => {
        const isHero = draft.site.heroImage === g.url;
        return h('div', { class: `photo${isHero ? ' is-hero' : ''}` },
          h('img', { src: g.url, alt: g.caption || '' }),
          h('div', { class: 'body' },
            isHero && h('span', { class: 'tag' }, 'תמונה ראשית'),
            field('כיתוב', g.caption, (v) => { g.caption = v; }),
            h('div', { class: 'actions' },
              !isHero && h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { draft.site.heroImage = g.url; rerender(); } }, 'הגדרה כתמונה ראשית'),
              h('button', { class: 'btn btn-quiet', type: 'button', disabled: i === 0, 'aria-label': 'הזזה מוקדם יותר בגלריה', onclick: () => { move(draft.gallery, i, -1); rerender(); } }, 'מוקדם יותר'),
              h('button', { class: 'btn btn-quiet', type: 'button', disabled: i === draft.gallery.length - 1, 'aria-label': 'הזזה מאוחר יותר בגלריה', onclick: () => { move(draft.gallery, i, 1); rerender(); } }, 'מאוחר יותר'),
              h('button', { class: 'btn btn-danger', type: 'button', onclick: () => {
                draft.gallery.splice(i, 1);
                if (g.url.startsWith('/uploads/')) removedUploads.add(g.url);
                rerender();
              } }, 'הסרה'))));
      }))
      : h('p', { class: 'empty' }, 'אין עדיין תמונות. הוסיפו תמונות למעלה כדי למלא את הגלריה.'),
  ];
}

// ---------- plans ----------

const openPlans = new Set();

function renderPlans() {
  const cur = draft.site.currency || '₪';
  return [
    head('מסלולים ומחירים', 'לכל מסלול יש מחיר בסיס ללילה, ואפשרויות מחיר לשהות ארוכה יותר.',
      h('button', { class: 'btn btn-small', type: 'button', onclick: () => {
        const plan = { id: newId(), name: 'מסלול חדש', summary: '', description: '', image: draft.gallery[0]?.url || '', maxGuests: 2, pricePerNight: 1000, includes: [],
          priceOptions: [{ id: newId(), label: 'לילה אחד', minNights: 1, pricePerNight: 0, weekendPricePerNight: 0, note: '' }] };
        draft.plans.push(plan);
        openPlans.add(plan.id);
        rerender();
      } }, 'הוספת מסלול')),
    draft.plans.length ? null : h('p', { class: 'empty' }, 'אין עדיין מסלולים. הוסיפו מסלול כדי שאורחים יוכלו להזמין.'),
    ...draft.plans.map((p, i) => {
      const details = h('details', { class: 'plan-editor', open: openPlans.has(p.id) },
        h('summary', {},
          p.image ? h('img', { src: p.image, alt: '' }) : null,
          h('div', {}, h('strong', {}, p.name || 'מסלול ללא שם'), h('span', {}, `${money(p.pricePerNight, cur)} ללילה${hasWeekendPrice(p) ? ` (${money(weekendPrice(p), cur)} בסוף שבוע)` : ''}, ${p.priceOptions.length === 1 ? 'אפשרות מחיר אחת' : `${p.priceOptions.length} אפשרויות מחיר`}`))),
        h('div', { class: 'body' },
          h('div', { class: 'grid-2' },
            field('שם המסלול', p.name, (v) => { p.name = v; }),
            field('תקציר', p.summary, (v) => { p.summary = v; }, { hint: 'מופיע בדף הבית.' }),
            field(`מחיר רגיל ללילה (${cur})`, p.pricePerNight, (v) => { p.pricePerNight = v; updatePreviews(); }, { type: 'number', min: 0, step: 10, hint: 'ללילות ראשון עד רביעי.' }),
            field(`מחיר רגיל ללילה בסוף שבוע ובערב חג (${cur})`, p.weekendPricePerNight || '', (v) => { p.weekendPricePerNight = v; updatePreviews(); },
              { type: 'number', min: 0, step: 10, placeholder: String(p.pricePerNight), hint: 'ללילות חמישי, שישי ושבת, ולליל ערב חג. השאירו ריק כדי להשתמש במחיר הרגיל.' })),
          field('תיאור', p.description, (v) => { p.description = v; }, { multiline: true, rows: 3 }),
          field('מה כלול במסלול', p.includes.join('\n'), (v) => { p.includes = v.split('\n').map((x) => x.trim()).filter(Boolean); }, { multiline: true, rows: 6, hint: 'פריט אחד בכל שורה.' }),

          h('h3', {}, 'תמונה'),
          draft.gallery.length
            ? h('div', { class: 'image-choices', role: 'radiogroup', 'aria-label': 'תמונת המסלול' }, ...draft.gallery.map((g) =>
              h('label', { title: g.caption },
                h('input', { type: 'radio', name: `img-${p.id}`, value: g.url, checked: p.image === g.url, onchange: () => { p.image = g.url; rerender(); } }),
                h('img', { src: g.url, alt: g.caption || 'תמונה' }))))
            : h('p', { class: 'hint' }, 'הוסיפו תמונות בלשונית "תמונות", ואז בחרו אחת כאן.'),

          h('h3', {}, 'אפשרויות מחיר'),
          h('p', { class: 'hint' }, `לכל אפשרות יש מחיר קבוע ללילה: אחד לאמצע השבוע ואחד לסוף השבוע ולערבי חג. כל שהות מקבלת את האפשרות עם מספר הלילות הגבוה ביותר שהיא מגיעה אליו, והאפשרות הראשונה קובעת את השהות המינימלית. מחיר ריק = המחיר הרגיל של המסלול.`),
          h('table', { class: 'options-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'שם'), h('th', {}, 'החל מכמה לילות'), h('th', {}, `ללילה, א׳–ד׳ (${cur})`), h('th', {}, `ללילה, סופ״ש וערב חג (${cur})`), h('th', {}, 'הערה (לא חובה)'), h('th', {}, h('span', { class: 'visually-hidden' }, 'הסרה')))),
            h('tbody', {}, ...p.priceOptions.map((o, oi) => {
              const inp = (key, attrs) => {
                const el = h('input', { value: attrs.type === 'number' && key !== 'minNights' ? (o[key] || '') : o[key], 'aria-label': attrs.label, ...attrs, label: null });
                el.addEventListener('input', () => { o[key] = attrs.type === 'number' ? Number(el.value) : el.value; markDirty(); });
                el.addEventListener('change', () => { if (key === 'minNights') { p.priceOptions.sort((a, b) => a.minNights - b.minNights); rerender(); } });
                return el;
              };
              // Empty price fields show the plan's regular price, and follow it while it is edited.
              const priceInput = (key, label, fallback) => {
                const el = inp(key, { label, type: 'number', min: 0, step: 10, 'data-preview': '' });
                el.update = () => { el.placeholder = String(fallback()); };
                el.update();
                return el;
              };
              return h('tr', {},
                h('td', {}, inp('label', { label: 'שם האפשרות', placeholder: 'למשל: שני לילות' })),
                h('td', {}, inp('minNights', { label: 'החל מכמה לילות', type: 'number', min: 1, max: 60 })),
                h('td', {}, priceInput('pricePerNight', `מחיר ללילה באמצע השבוע, ${o.label || 'אפשרות'}`, () => p.pricePerNight)),
                h('td', {}, priceInput('weekendPricePerNight', `מחיר ללילה בסוף שבוע ובערב חג, ${o.label || 'אפשרות'}`, () => weekendPrice(p))),
                h('td', { class: 'note-cell' }, inp('note', { label: 'הערה', placeholder: 'לא חובה' })),
                h('td', {}, h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => { p.priceOptions.splice(oi, 1); rerender(); } }, 'הסרה')));
            }))),
          h('button', { class: 'btn btn-quiet btn-small', type: 'button', style: 'margin-top: 10px', onclick: () => {
            const last = p.priceOptions.at(-1);
            const n = last ? last.minNights + 1 : 1;
            // Start from the previous option's prices; the admin lowers them as they like.
            p.priceOptions.push({ id: newId(), label: `${nightsText(n)} ומעלה`, minNights: n,
              pricePerNight: last?.pricePerNight || 0, weekendPricePerNight: last?.weekendPricePerNight || 0, note: '' });
            rerender();
          } }, 'הוספת אפשרות מחיר'),

          h('div', { class: 'plan-tools' },
            h('button', { class: 'btn btn-quiet btn-small', type: 'button', disabled: i === 0, onclick: () => { move(draft.plans, i, -1); rerender(); } }, 'הזזה למעלה'),
            h('button', { class: 'btn btn-quiet btn-small', type: 'button', disabled: i === draft.plans.length - 1, onclick: () => { move(draft.plans, i, 1); rerender(); } }, 'הזזה למטה'),
            h('span', { class: 'spacer' }),
            h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: () => {
              if (!confirm(`למחוק את המסלול "${p.name}"? הוא ייעלם מהאתר אחרי השמירה.`)) return;
              draft.plans.splice(i, 1); openPlans.delete(p.id); rerender();
            } }, 'מחיקת המסלול'))));
      details.addEventListener('toggle', () => { details.open ? openPlans.add(p.id) : openPlans.delete(p.id); });
      return details;
    }),
  ];
}

function updatePreviews() {
  panel.querySelectorAll('[data-preview]').forEach((td) => td.update?.());
}

// ---------- booking requests ----------

const STATUS_LABELS = { new: 'חדשה', confirmed: 'אושרה', declined: 'נדחתה', archived: 'בארכיון' };

function updateBadge() {
  const n = requests.filter((r) => r.status === 'new').length;
  const badge = document.getElementById('new-count');
  badge.hidden = !n;
  badge.textContent = n;
}

const WHATSAPP_LABELS = { sending: 'בשליחה…', sent: 'נשלחה לאורח', failed: 'השליחה נכשלה' };

// The WhatsApp message status of a booking, with a button to try again if it failed.
function whatsappLine(r) {
  const w = r.whatsapp;
  if (!w || !WHATSAPP_LABELS[w.status]) return null;
  return h('p', { class: `hint wa wa-${w.status}` },
    `הודעת וואטסאפ: ${WHATSAPP_LABELS[w.status]}`,
    w.status === 'failed' && w.error ? ` (${w.error})` : '',
    w.status === 'failed' && h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: async (e) => {
      e.target.disabled = true;
      try {
        Object.assign(r, await api(`/api/booking-requests/${r.id}/whatsapp`, { method: 'POST' }));
        render();
        toast('הודעת הוואטסאפ נשלחה');
      } catch (err) {
        handleError(err);
        await loadRequests(); // shows the new error
      }
    } }, 'שליחה מחדש'));
}

function renderRequests() {
  return [
    head('בקשות הזמנה', 'בקשות שנשלחו מדף ההזמנה. צרו קשר עם האורחים כדי לאשר, ואז עדכנו את הסטטוס.',
      h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: loadRequests }, 'רענון')),
    requests.length
      ? h('div', { class: 'requests' }, ...requests.map((r) =>
        h('article', { class: `request status-${r.status}` },
          h('div', {},
            h('h3', {}, `${r.name}, ${r.planName}`),
            h('p', {}, `${dateText(r.checkIn)} עד ${dateText(r.checkOut)}, ${nightsText(r.nights)}${r.weekendNights ? ` (${r.weekendNights === 1 ? 'אחד' : r.weekendNights} בסוף שבוע או בערב חג)` : ''}${r.guests ? `, ${guestsText(r.guests)}` : ''}`),
            h('p', {}, r.phone && h('a', { href: `tel:${r.phone}`, dir: 'ltr' }, r.phone), r.phone && r.email ? ', ' : '', r.email && h('a', { href: `mailto:${r.email}`, dir: 'ltr' }, r.email)),
            h('p', { class: 'hint' }, `התקבלה ב-${new Date(r.createdAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}`),
            whatsappLine(r)),
          h('div', {},
            h('p', { class: 'money' }, money(r.estimatedTotal, r.currency)),
            h('p', { class: 'hint', style: 'text-align:end' }, r.saving ? `${r.priceOption}, חיסכון של ${money(r.saving, r.currency)}`
              : r.discountPercent ? `${r.priceOption}, ${r.discountPercent}% הנחה` // requests saved before fixed prices
                : r.priceOption || 'מחיר רגיל'),
            h('div', { class: 'controls' },
              h('select', { 'aria-label': `סטטוס הבקשה של ${r.name}`, onchange: async (e) => {
                try { Object.assign(r, await api(`/api/booking-requests/${r.id}`, { method: 'PATCH', body: { status: e.target.value } })); render(); toast(`הסטטוס עודכן: ${STATUS_LABELS[r.status]}`); }
                catch (err) { handleError(err); render(); } // put the menu back to the saved status
              } }, ...Object.entries(STATUS_LABELS).map(([v, l]) => h('option', { value: v, selected: r.status === v }, l))),
              h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: async () => {
                if (!confirm(`למחוק את הבקשה של ${r.name}? אי אפשר לבטל את הפעולה.`)) return;
                try { await api(`/api/booking-requests/${r.id}`, { method: 'DELETE' }); requests = requests.filter((x) => x.id !== r.id); render(); toast('הבקשה נמחקה'); }
                catch (err) { handleError(err); }
              } }, 'מחיקה'))),
          r.message && h('p', { class: 'msg' }, r.message))))
      : h('p', { class: 'empty' }, 'אין עדיין בקשות הזמנה. הן יופיעו כאן כשאורחים ישלחו בקשה מדף ההזמנה.'),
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
    toast('השינויים נשמרו. האתר מעודכן.');
  } catch (err) { handleError(err); }
  btn.disabled = false;
});

document.getElementById('discard').addEventListener('click', () => {
  draft = clone(saved);
  removedUploads = new Set();
  rerender();
  toast('השינויים בוטלו');
});

document.getElementById('sign-out').addEventListener('click', async () => {
  if (!saveBar.hidden && !confirm('יש שינויים שלא נשמרו. להתנתק בכל זאת?')) return;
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
