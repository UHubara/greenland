import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load .env if present (Node 20.12+).
try { process.loadEnvFile(); } catch { /* no .env file */ }

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');
const DEFAULT_CONTENT_FILE = path.join(DATA_DIR, 'default-content.json');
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
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

async function getContent() {
  const content = await readJson(CONTENT_FILE, null);
  if (content) return content;
  return readJson(DEFAULT_CONTENT_FILE, {});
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
  res.status(401).json({ error: 'Sign in as admin to do this.' });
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
      name: str(p.name, 80) || 'Untitled plan',
      summary: str(p.summary, 200),
      description: str(p.description, 2000),
      image: imageUrl(p.image),
      maxGuests: Math.round(num(p.maxGuests, 1, 20)),
      pricePerNight: Math.round(num(p.pricePerNight, 0)),
      includes: (Array.isArray(p.includes) ? p.includes : []).map((i) => str(i, 160)).filter(Boolean).slice(0, 30),
      priceOptions: (Array.isArray(p.priceOptions) ? p.priceOptions : []).slice(0, 12).map((o) => ({
        id: id(o.id),
        label: str(o.label, 80),
        minNights: Math.round(num(o.minNights, 1, 60)),
        discountPercent: num(o.discountPercent, 0, 90),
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
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many sign-in attempts. Try again in 15 minutes.' });

app.post('/api/login', loginLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const ok = safeEqual(username || '', ADMIN_USER) & safeEqual(password || '', ADMIN_PASSWORD);
  if (!ok) return res.status(401).json({ error: 'Username or password is incorrect.' });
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
    await writeJson(CONTENT_FILE, content);
    res.json(content);
  } catch (e) { next(e); }
});

app.post('/api/content/reset', requireAdmin, async (req, res, next) => {
  try {
    const defaults = await readJson(DEFAULT_CONTENT_FILE, {});
    await writeJson(CONTENT_FILE, defaults);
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
  if (!files.length) return res.status(400).json({ error: 'Choose JPG, PNG, WebP or AVIF photos up to 10 MB each.' });
  res.json({ files });
});

app.delete('/api/uploads/:name', requireAdmin, async (req, res, next) => {
  const name = req.params.name;
  if (!/^[\w.-]+$/.test(name)) return res.status(400).json({ error: 'Invalid file name.' });
  try {
    await fs.unlink(path.join(UPLOAD_DIR, name));
    res.json({ ok: true });
  } catch (e) {
    if (e.code === 'ENOENT') return res.json({ ok: true });
    next(e);
  }
});

// Booking requests
const bookingLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: 'Too many requests from this connection. Please call us instead.' });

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

    if (!plan) return res.status(400).json({ error: 'Choose a plan first.' });
    if (!name || (!email && !phone)) return res.status(400).json({ error: 'Add your name and an email or phone number.' });
    if (!dateRe.test(checkIn) || !dateRe.test(checkOut)) return res.status(400).json({ error: 'Pick check-in and check-out dates.' });
    const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
    if (!(nights >= 1 && nights <= 60)) return res.status(400).json({ error: 'Check-out must be 1 to 60 nights after check-in.' });

    const minStay = plan.priceOptions.length ? plan.priceOptions[0].minNights : 1;
    if (nights < minStay) return res.status(400).json({ error: `${plan.name} needs a stay of at least ${minStay} nights.` });

    const option = [...plan.priceOptions].reverse().find((o) => nights >= o.minNights);
    const discount = option ? option.discountPercent : 0;
    const total = Math.round(plan.pricePerNight * nights * (1 - discount / 100));

    const requests = await readJson(REQUESTS_FILE, []);
    const entry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'new',
      planId: plan.id,
      planName: plan.name,
      checkIn,
      checkOut,
      nights,
      guests: Math.round(num(b.guests, 1, plan.maxGuests || 20)),
      priceOption: option ? option.label : '',
      discountPercent: discount,
      estimatedTotal: total,
      currency: content.site?.currency || '₪',
      name,
      email,
      phone,
      message: str(b.message, 1000),
    };
    requests.unshift(entry);
    await writeJson(REQUESTS_FILE, requests.slice(0, 2000));
    res.status(201).json({ ok: true, id: entry.id, estimatedTotal: total });
  } catch (e) { next(e); }
});

app.get('/api/booking-requests', requireAdmin, async (req, res, next) => {
  try { res.json(await readJson(REQUESTS_FILE, [])); } catch (e) { next(e); }
});

app.patch('/api/booking-requests/:id', requireAdmin, async (req, res, next) => {
  try {
    const status = str(req.body?.status, 20);
    if (!['new', 'confirmed', 'declined', 'archived'].includes(status)) return res.status(400).json({ error: 'Unknown status.' });
    const requests = await readJson(REQUESTS_FILE, []);
    const entry = requests.find((r) => r.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Request not found.' });
    entry.status = status;
    await writeJson(REQUESTS_FILE, requests);
    res.json(entry);
  } catch (e) { next(e); }
});

app.delete('/api/booking-requests/:id', requireAdmin, async (req, res, next) => {
  try {
    const requests = await readJson(REQUESTS_FILE, []);
    await writeJson(REQUESTS_FILE, requests.filter((r) => r.id !== req.params.id));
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

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, req, res, next) => {
  console.error(err);
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Each photo must be 10 MB or smaller.' : err.message });
  res.status(500).json({ error: 'Something went wrong on the server. Check the server log.' });
});

await fs.mkdir(UPLOAD_DIR, { recursive: true });
if (!existsSync(CONTENT_FILE)) await writeJson(CONTENT_FILE, await readJson(DEFAULT_CONTENT_FILE, {}));

app.listen(PORT, () => console.log(`Greenland is running at http://localhost:${PORT}`));
