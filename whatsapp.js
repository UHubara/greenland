// Sends WhatsApp template messages through the WhatsApp Business Cloud API (Meta).
// Set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID to turn it on. See the README.

const API_BASE = (process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com').replace(/\/+$/, ''); // override only for testing
const API_VERSION = process.env.WHATSAPP_API_VERSION || 'v23.0';
const TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const TEMPLATE = process.env.WHATSAPP_TEMPLATE || 'booking_received';
const TEMPLATE_LANG = process.env.WHATSAPP_TEMPLATE_LANG || 'he';
const COUNTRY_CODE = (process.env.WHATSAPP_COUNTRY_CODE || '972').replace(/\D/g, '');

export const whatsappEnabled = Boolean(TOKEN && PHONE_NUMBER_ID);

// "050-123-4567" -> "972501234567", "+972 50 123 4567" -> "972501234567". Returns '' if it can't be a phone number.
export function toWhatsAppNumber(phone = '') {
  const raw = String(phone).trim();
  let digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) { /* already international */ }
  else if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = COUNTRY_CODE + digits.slice(1);
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
}

// WhatsApp refuses template values with new lines, tabs or long runs of spaces.
const param = (text) => ({ type: 'text', text: String(text).replace(/\s+/g, ' ').trim().slice(0, 500) || '-' });

// Send the booking template. `values` fill {{1}}, {{2}}, ... in the template body, in order.
// Resolves to { ok: true, id } or { ok: false, error }. Never throws.
export async function sendBookingTemplate(to, values) {
  if (!whatsappEnabled) return { ok: false, error: 'WhatsApp is not set up' };
  try {
    const res = await fetch(`${API_BASE}/${API_VERSION}/${PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: TEMPLATE,
          language: { code: TEMPLATE_LANG },
          components: [{ type: 'body', parameters: values.map(param) }],
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error?.error_user_msg || data.error?.message || `HTTP ${res.status}` };
    return { ok: true, id: data.messages?.[0]?.id || '' };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'WhatsApp did not answer in time' : err.message };
  }
}
