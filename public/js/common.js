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
    const err = new Error(data.error || `Request failed (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const getContent = () => api('/api/content');

export function money(amount, currency = '₪') {
  return `${currency}${Math.round(amount).toLocaleString('en-US')}`;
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

// Pick the best price option for a stay length.
export function priceFor(plan, nights) {
  const options = [...(plan.priceOptions || [])].sort((a, b) => a.minNights - b.minNights);
  const minStay = options.length ? options[0].minNights : 1;
  const option = [...options].reverse().find((o) => nights >= o.minNights) || null;
  const discount = option ? option.discountPercent : 0;
  const perNight = plan.pricePerNight * (1 - discount / 100);
  return { option, discount, perNight, total: perNight * nights, minStay, full: plan.pricePerNight * nights };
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
        site.phone && h('p', {}, h('a', { href: `tel:${site.phone.replace(/[^\d+]/g, '')}` }, site.phone)),
        site.email && h('p', {}, h('a', { href: `mailto:${site.email}` }, site.email)),
        h('p', { class: 'small' }, `© ${new Date().getFullYear()} ${site.name || 'Greenland'}`)),
    );
  }
}
