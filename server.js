import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { priceFor, upgradePlan, dateText, nightsText, money, fullNights, takenPerNight, nightsOf, suiteCountOf, addDays, HOLDING_STATUSES } from './public/js/common.js';
import { whatsappEnabled, toWhatsAppNumber, sendBookingTemplate } from './whatsapp.js';

// Load .env if present (Node 20.12+).
try { process.loadEnvFile(); } catch { /* no .env file */ }

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Live data and uploads can live outside the app folder (on Render: a persistent disk).
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'));
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');
const DEFAULT_CONTENT_FILE = path.join(__dirname, 'data', 'default-content.json'); // part of the code, always in the repo
const REQUESTS_FILE = path.join(DATA_DIR, 'booking-requests.json');

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
let ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!ADMIN_PASSWORD) {
  if (IS_PROD) {
    console.error('ADMIN_PASSWORD must be set when NODE_ENV=production.');
    process.exit(1);
  }
  ADMIN_PASSWORD = 'greenland-dev';
  console.warn('⚠  ADMIN_PASSWORD not set. Using the development password "greenland-dev". Set ADMIN_PASSWORD before going live.');
}

// ---------- storage helpers ----------

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

// Write to a temp file and rename, so a crash never leaves half-written JSON.
async function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, file);
  } catch (err) {
    await fs.unlink(tmp).catch(() => {});
    throw err;
  }
}

// Change a JSON file one request at a time, so two requests that arrive together
// can't both read the old file and overwrite each other's change.
// `change` gets the current data and returns the data to save, or undefined to save nothing.
const fileQueues = new Map();
function updateJson(file, fallback, change) {
  const run = (fileQueues.get(file) || Promise.resolve()).then(async () => {
    const next = await change(await readJson(file, fallback));
    if (next !== undefined) await writeJson(file, next);
  });
  fileQueues.set(file, run.catch(() => {})); // a failed change must not block the ones after it
  return run;
}

async function getContent() {
  const content = (await readJson(CONTENT_FILE, null)) || (await readJson(DEFAULT_CONTENT_FILE, {}));
  (content.plans || []).forEach(upgradePlan); // older content used discount percentages
  return content;
}

// ---------- sessions (in memory) ----------

const SESSION_COOKIE = 'gl_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const sessions = new Map(); // token -> expiresAt

function parseCookies(header = '') {
  return Object.fromEntries(
    header.split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))])
  );
}

function isAdmin(req) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) return false;
  const expires = sessions.get(token);
  if (!expires || expires < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(401).json({ error: 'יש להתחבר כמנהל כדי לבצע פעולה זו.' });
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Simple fixed-window rate limiter keyed by IP.
function rateLimit({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) return res.status(429).json({ error: message });
    next();
  };
}

// ---------- validation ----------

const str = (v, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, min = 0, max = 1e7) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : min;
};
const id = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : crypto.randomUUID());
const imageUrl = (v) => {
  const s = str(v, 500);
  return /^\/(uploads|images)\/[\w.-]+$/.test(s) ? s : '';
};

function cleanContent(input = {}) {
  const site = input.site || {};
  return {
    site: {
      name: str(site.name, 80) || 'Greenland',
      tagline: str(site.tagline, 160),
      intro: str(site.intro, 600),
      description: str(site.description, 4000),
      address: str(site.address, 200),
      phone: str(site.phone, 40),
      email: str(site.email, 120),
      currency: str(site.currency, 6) || '₪',
      checkIn: str(site.checkIn, 20),
      checkOut: str(site.checkOut, 20),
      suiteCount: Math.round(num(site.suiteCount, 1, 50)),
      policy: str(site.policy, 6000), // shown in a popup the guest must approve before a booking is sent
      heroImage: imageUrl(site.heroImage),
    },
    highlights: (Array.isArray(input.highlights) ? input.highlights : []).slice(0, 12).map((h) => ({
      id: id(h.id),
      title: str(h.title, 80),
      text: str(h.text, 300),
    })),
    gallery: (Array.isArray(input.gallery) ? input.gallery : []).slice(0, 60).map((g) => ({
      id: id(g.id),
      url: imageUrl(g.url),
      caption: str(g.caption, 160),
    })).filter((g) => g.url),
    plans: (Array.isArray(input.plans) ? input.plans : []).slice(0, 20).map((p) => ({
      id: id(p.id),
      name: str(p.name, 80) || 'מסלול ללא שם',
      summary: str(p.summary, 200),
      description: str(p.description, 2000),
      image: imageUrl(p.image),
      maxGuests: Math.round(num(p.maxGuests, 1, 20)),
      pricePerNight: Math.round(num(p.pricePerNight, 0)),
      weekendPricePerNight: Math.round(num(p.weekendPricePerNight, 0)), // 0 = same as pricePerNight
      includes: (Array.isArray(p.includes) ? p.includes : []).map((i) => str(i, 160)).filter(Boolean).slice(0, 30),
      priceOptions: (Array.isArray(p.priceOptions) ? p.priceOptions : []).slice(0, 12).map((o) => ({
        id: id(o.id),
        label: str(o.label, 80),
        minNights: Math.round(num(o.minNights, 1, 60)),
        pricePerNight: Math.round(num(o.pricePerNight, 0)),        // 0 = the plan's base price
        weekendPricePerNight: Math.round(num(o.weekendPricePerNight, 0)), // 0 = the plan's weekend price
        note: str(o.note, 160),
      })).sort((a, b) => a.minNights - b.minNights),
    })),
  };
}

// ---------- app ----------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Public content
app.get('/api/content', async (req, res, next) => {
  try { res.json(await getContent()); } catch (e) { next(e); }
});

// Auth
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'יותר מדי ניסיונות התחברות. נסו שוב בעוד 15 דקות.' });

app.post('/api/login', loginLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const ok = safeEqual(username || '', ADMIN_USER) & safeEqual(password || '', ADMIN_PASSWORD);
  if (!ok) return res.status(401).json({ error: 'שם המשתמש או הסיסמה שגויים.' });
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: IS_PROD, maxAge: SESSION_TTL_MS, path: '/' });
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) sessions.delete(token);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => res.json({ admin: isAdmin(req) }));

// Admin: content
app.put('/api/content', requireAdmin, async (req, res, next) => {
  try {
    const content = cleanContent(req.body);
    await updateJson(CONTENT_FILE, null, () => content);
    res.json(content);
  } catch (e) { next(e); }
});

app.post('/api/content/reset', requireAdmin, async (req, res, next) => {
  try {
    const defaults = await readJson(DEFAULT_CONTENT_FILE, {});
    await updateJson(CONTENT_FILE, null, () => defaults);
    res.json(defaults);
  } catch (e) { next(e); }
});

// Admin: photo uploads
const ALLOWED_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ALLOWED_TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => cb(null, Boolean(ALLOWED_TYPES[file.mimetype])),
});

app.post('/api/uploads', requireAdmin, upload.array('photos', 20), (req, res) => {
  const files = (req.files || []).map((f) => ({ url: `/uploads/${f.filename}`, name: f.originalname }));
  if (!files.length) return res.status(400).json({ error: 'יש לבחור תמונות מסוג JPG, PNG, WebP או AVIF, עד 10MB כל אחת.' });
  res.json({ files });
});

app.delete('/api/uploads/:name', requireAdmin, async (req, res, next) => {
  const name = req.params.name;
  if (!/^[\w.-]+$/.test(name)) return res.status(400).json({ error: 'שם הקובץ לא תקין.' });
  try {
    await fs.unlink(path.join(UPLOAD_DIR, name));
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'ENOENT') return res.json({ ok: true });
    next(e);
  }
});

// Booking requests
// Nights of a stay on which all suites are already taken.
function takenNights(requests, suiteCount, checkIn, checkOut) {
  const full = fullNights(requests, suiteCount);
  return nightsOf(checkIn, checkOut).filter((night) => full.has(night));
}

// Public: which nights are fully booked (greyed out in the calendar) and how many suites are left on
// partly booked nights. Dates and counts only, no guest details.
app.get('/api/availability', async (req, res, next) => {
  try {
    const [content, requests] = await Promise.all([getContent(), readJson(REQUESTS_FILE, [])]);
    const from = addDays(new Date().toISOString().slice(0, 10), -1);
    res.set('Cache-Control', 'no-store');
    const suiteCount = suiteCountOf(content);
    const fullList = [];
    const freeSuites = {}; // night -> suites still free, only for nights with some bookings
    for (const [night, n] of [...takenPerNight(requests)].sort()) {
      if (night < from) continue;
      if (n >= suiteCount) fullList.push(night);
      else freeSuites[night] = suiteCount - n;
    }
    res.json({ suiteCount, fullNights: fullList, freeSuites });
  } catch (e) { next(e); }
});

const bookingLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: 'נשלחו יותר מדי בקשות מהחיבור הזה. אפשר להתקשר אלינו במקום.' });

app.post('/api/booking-requests', bookingLimiter, async (req, res, next) => {
  try {
    const b = req.body || {};
    const content = await getContent();
    const plan = (content.plans || []).find((p) => p.id === b.planId);
    const name = str(b.name, 100);
    const email = str(b.email, 120);
    const phone = str(b.phone, 40);
    const checkIn = str(b.checkIn, 10);
    const checkOut = str(b.checkOut, 10);
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;

    if (!plan) return res.status(400).json({ error: 'יש לבחור מסלול.' });
    if (!name || !phone) return res.status(400).json({ error: 'יש למלא שם ומספר טלפון.' });
    if (!toWhatsAppNumber(phone)) return res.status(400).json({ error: 'מספר הטלפון לא נראה תקין. כתבו אותו כמו 050-1234567.' });
    if (!dateRe.test(checkIn) || !dateRe.test(checkOut)) return res.status(400).json({ error: 'יש לבחור תאריך הגעה ותאריך עזיבה.' });
    const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
    if (!(nights >= 1 && nights <= 60)) return res.status(400).json({ error: 'תאריך העזיבה צריך להיות בין לילה אחד ל-60 לילות אחרי תאריך ההגעה.' });

    const policy = str(content.site?.policy, 6000);
    if (policy && b.policyAccepted !== true) return res.status(400).json({ error: 'יש לאשר את מדיניות המקום לפני שליחת הבקשה.' });

    const quote = priceFor(plan, nights, checkIn);
    if (nights < quote.minStay) return res.status(400).json({ error: `במסלול "${plan.name}" נדרשת שהות של ${quote.minStay} לילות לפחות.` });

    const { option } = quote;
    const total = Math.round(quote.total);

    const entry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'new',
      planId: plan.id,
      planName: plan.name,
      checkIn,
      checkOut,
      nights,
      weekendNights: quote.weekendNights,
      priceOption: option ? option.label : '',
      saving: Math.round(quote.saving), // compared with the plan's regular prices
      estimatedTotal: total,
      currency: content.site?.currency || '₪',
      name,
      email,
      phone,
      message: str(b.message, 1000),
      policyAccepted: Boolean(policy), // the guest approved the policy shown at the time
      whatsapp: whatsappEnabled ? { status: 'sending' } : { status: 'off' },
    };
    // Check and save in one queued step, so two guests can't both take the last suite on the same night.
    let taken = [];
    await updateJson(REQUESTS_FILE, [], (requests) => {
      taken = takenNights(requests, suiteCountOf(content), checkIn, checkOut);
      if (taken.length) return undefined;
      return [entry, ...requests].slice(0, 2000);
    });
    if (taken.length) {
      return res.status(409).json({ error: `אין סוויטה פנויה ב${taken.length === 1 ? 'לילה של' : 'לילות של'} ${taken.map(dateText).join(', ')}. בחרו תאריכים אחרים.`, takenNights: taken });
    }
    res.status(201).json({ ok: true, id: entry.id, estimatedTotal: total, whatsapp: whatsappEnabled });
    // Send after answering, so the guest never waits for WhatsApp and the booking is saved even if it fails.
    if (whatsappEnabled) sendBookingWhatsApp(entry).catch((err) => console.error('WhatsApp:', err));
  } catch (e) { next(e); }
});

// Send the booking template to the guest and record the result on the booking.
async function sendBookingWhatsApp(entry) {
  const result = await sendBookingTemplate(toWhatsAppNumber(entry.phone), [
    entry.name,                                   // {{1}}
    entry.planName,                               // {{2}}
    dateText(entry.checkIn),                      // {{3}}
    dateText(entry.checkOut),                     // {{4}}
    nightsText(entry.nights),                     // {{5}}
    money(entry.estimatedTotal, entry.currency),  // {{6}}
  ]);
  if (!result.ok) console.error(`WhatsApp message for booking ${entry.id} failed: ${result.error}`);
  const whatsapp = result.ok
    ? { status: 'sent', at: new Date().toISOString(), messageId: result.id }
    : { status: 'failed', at: new Date().toISOString(), error: str(result.error, 300) };
  await updateJson(REQUESTS_FILE, [], (requests) => {
    const r = requests.find((x) => x.id === entry.id);
    if (!r) return undefined;
    r.whatsapp = whatsapp;
    return requests;
  });
  return whatsapp;
}

app.post('/api/booking-requests/:id/whatsapp', requireAdmin, async (req, res, next) => {
  try {
    if (!whatsappEnabled) return res.status(400).json({ error: 'וואטסאפ לא מחובר. הגדירו את WHATSAPP_TOKEN ו-WHATSAPP_PHONE_NUMBER_ID.' });
    const entry = (await readJson(REQUESTS_FILE, [])).find((r) => r.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'הבקשה לא נמצאה.' });
    if (!toWhatsAppNumber(entry.phone)) return res.status(400).json({ error: 'לבקשה הזו אין מספר טלפון תקין.' });
    const whatsapp = await sendBookingWhatsApp(entry);
    if (whatsapp.status !== 'sent') return res.status(502).json({ error: `השליחה נכשלה: ${whatsapp.error}` });
    res.json({ ...entry, whatsapp });
  } catch (e) { next(e); }
});

app.get('/api/booking-requests', requireAdmin, async (req, res, next) => {
  try { res.json(await readJson(REQUESTS_FILE, [])); } catch (e) { next(e); }
});

app.patch('/api/booking-requests/:id', requireAdmin, async (req, res, next) => {
  try {
    const status = str(req.body?.status, 20);
    if (!['new', 'confirmed', 'declined', 'archived'].includes(status)) return res.status(400).json({ error: 'סטטוס לא מוכר.' });
    const suiteCount = suiteCountOf(await getContent());
    let entry;
    let taken = [];
    await updateJson(REQUESTS_FILE, [], (requests) => {
      entry = requests.find((r) => r.id === req.params.id);
      if (!entry) return undefined;
      // Moving a declined or archived request back to new/confirmed takes its nights again: check they are still free.
      if (HOLDING_STATUSES.includes(status) && !HOLDING_STATUSES.includes(entry.status)) {
        taken = takenNights(requests, suiteCount, entry.checkIn, entry.checkOut);
        if (taken.length) return undefined;
      }
      entry.status = status;
      return requests;
    });
    if (!entry) return res.status(404).json({ error: 'הבקשה לא נמצאה.' });
    if (taken.length) return res.status(409).json({ error: `אי אפשר: כל הסוויטות כבר תפוסות ב-${taken.map(dateText).join(', ')}.` });
    res.json(entry);
  } catch (e) { next(e); }
});

app.delete('/api/booking-requests/:id', requireAdmin, async (req, res, next) => {
  try {
    await updateJson(REQUESTS_FILE, [], (requests) => requests.filter((r) => r.id !== req.params.id));
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Pages
app.get('/admin', (req, res) => {
  if (!isAdmin(req)) return res.redirect('/login');
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'views', 'admin.html'));
});
app.get('/login', (req, res) => {
  if (isAdmin(req)) return res.redirect('/admin');
  res.sendFile(path.join(__dirname, 'views', 'login.html'));
});
app.get('/booking', (req, res) => res.sendFile(path.join(__dirname, 'public', 'booking.html')));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.use('/api', (req, res) => res.status(404).json({ error: 'לא נמצא.' }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, req, res, next) => {
  console.error(err);
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'כל תמונה צריכה להיות עד 10MB.' : err.message });
  res.status(500).json({ error: 'אירעה שגיאה בשרת. בדקו את יומן השרת.' });
});

await fs.mkdir(DATA_DIR, { recursive: true });
await fs.mkdir(UPLOAD_DIR, { recursive: true });
if (!existsSync(CONTENT_FILE)) await writeJson(CONTENT_FILE, await readJson(DEFAULT_CONTENT_FILE, {}));

app.listen(PORT, () => {
  console.log(`Greenland is running at http://localhost:${PORT}`);
  console.log(`Data: ${DATA_DIR}  Uploads: ${UPLOAD_DIR}`);
  console.log(whatsappEnabled ? 'WhatsApp booking messages: on' : 'WhatsApp booking messages: off (WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID not set)');
});
