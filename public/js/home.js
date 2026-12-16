import { getContent, fillSiteChrome, h, paragraphs, money, priceFor, weekendPrice, hasWeekendPrice } from './common.js';

const $ = (id) => document.getElementById(id);

function render(content) {
  const { site = {}, highlights = [], gallery = [], plans = [] } = content;
  fillSiteChrome(content);
  document.title = `${site.name || 'Greenland'} | ${site.tagline || 'סוויטות פרטיות'}`;

  $('tagline').textContent = site.tagline || '';
  $('intro').textContent = site.intro || '';
  if (site.heroImage) $('hero-img').src = site.heroImage;
  $('hero-img').alt = site.tagline || '';

  const lowest = plans.length ? Math.min(...plans.map((p) => priceFor(p, 60).perNight)) : null;
  $('hero-facts').replaceChildren(
    plans.length === 1 ? h('span', {}, h('strong', {}, 'מסלול אחד'), ' לבחירה') : h('span', {}, h('strong', {}, String(plans.length)), ' מסלולים לבחירה'),
    lowest != null && h('span', {}, 'החל מ-', h('strong', {}, money(lowest, site.currency)), ' ללילה'),
    site.checkIn && h('span', {}, 'כניסה החל מ-', h('strong', {}, site.checkIn)),
  );

  $('description').replaceChildren(...paragraphs(site.description));
  const stay = [
    ['כניסה', site.checkIn],
    ['יציאה', site.checkOut],
    ['כתובת', site.address],
    ['טלפון', site.phone && h('a', { href: `tel:${site.phone.replace(/[^\d+]/g, '')}`, dir: 'ltr' }, site.phone)],
    ['אימייל', site.email && h('a', { href: `mailto:${site.email}`, dir: 'ltr' }, site.email)],
  ].filter(([, v]) => v);
  $('stay-details').replaceChildren(...stay.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));

  $('highlights-section').hidden = !highlights.length;
  $('highlights').replaceChildren(...highlights.map((x) => h('div', { class: 'highlight' }, h('h3', {}, x.title), h('p', {}, x.text))));

  $('gallery').hidden = !gallery.length;
  $('gallery-grid').replaceChildren(...gallery.map((g) =>
    h('button', { type: 'button', 'aria-label': `פתיחת התמונה: ${g.caption || 'תמונה'}`, onclick: () => openPhoto(g) },
      h('img', { src: g.url, alt: g.caption || '', loading: 'lazy' }),
      g.caption && h('figcaption', {}, g.caption)),
  ));

  $('plan-teasers').replaceChildren(...plans.map((p) => {
    const best = priceFor(p, 60);
    return h('a', { class: 'plan-teaser', href: `/booking#${encodeURIComponent(p.id)}` },
      h('div', { class: 'arch' }, h('img', { src: p.image || '/images/hero-valley.svg', alt: '', loading: 'lazy' })),
      h('h3', {}, p.name),
      h('p', {}, p.summary),
      h('p', { class: 'from' },
        best.perNight < p.pricePerNight ? `${money(p.pricePerNight, site.currency)} ללילה, ועד ${money(best.perNight, site.currency)} ללילה בשהות ארוכה`
          : `${money(p.pricePerNight, site.currency)} ללילה`,
        hasWeekendPrice(p) ? ` (${money(weekendPrice(p), site.currency)} בסוף שבוע)` : ''));
  }));
}

const lightbox = $('lightbox');
function openPhoto(g) {
  lightbox.querySelector('img').src = g.url;
  lightbox.querySelector('img').alt = g.caption || '';
  lightbox.querySelector('p').textContent = g.caption || '';
  lightbox.showModal();
}
lightbox.querySelector('.close').addEventListener('click', () => lightbox.close());
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.close(); });

getContent().then(render).catch((err) => {
  $('intro').textContent = `לא הצלחנו לטעון את התוכן: ${err.message}`;
});
