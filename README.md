# Greenland: luxury suites website

A website template for **Greenland**, a small luxury suites property. It has three parts:

1. **Home page** (`/`): name, tagline, description, highlights, a photo gallery with a lightbox, and a preview of the plans.
2. **Booking page** (`/booking`): guests pick a plan and see what it includes and every price option (discounts for longer stays). They choose dates, see the total, and send a booking request.
3. **Admin panel** (`/admin`): only for the signed-in admin. You can edit all text and contact details, upload and arrange photos, add and edit plans, prices and discount options, and manage booking requests.

The whole site, including the admin panel, is in **Hebrew** with a right-to-left layout. Green, calm design with no build step. The frontend is plain HTML, CSS and JavaScript modules, served by a small Node.js (Express) server.

## Run it locally

Requires Node.js 18 or later.

```bash
npm install
npm start
```

Open http://localhost:3000. The admin panel is at http://localhost:3000/admin.

In development, if `ADMIN_PASSWORD` is not set, you sign in with username `admin` and password `greenland-dev`. The server prints a warning when it uses this password.

## Configure the admin login

Copy `.env.example` to `.env` and set your own values:

```env
ADMIN_USER=admin
ADMIN_PASSWORD=a-long-password-only-you-know
NODE_ENV=production
PORT=3000
```

With `NODE_ENV=production` the server refuses to start without `ADMIN_PASSWORD`, and the session cookie is only sent over HTTPS.

## How pricing works

Each plan has a **regular price per night**, an optional **regular weekend price per night**, and a list of **price options**.

Weekend prices apply to nights that start on a Thursday, Friday or Saturday, and to holiday eves. All other nights cost the weekday price. Leave the weekend price empty to charge the same price every night. To change which days count as the weekend, edit `WEEKEND_DAYS` in `public/js/common.js` (0 = Sunday).

Holiday eves are worked out from the Hebrew calendar built into the browser and Node, so they are right every year. They follow the holidays as kept in Israel: Rosh Hashana (its eve, and the night between its two days), Yom Kippur, Sukkot, Simchat Torah, Pesach, the seventh day of Pesach and Shavuot. The calendar on the booking page marks them with a dot. To change the list, edit `HOLIDAY_EVES` in `public/js/common.js`.

Each price option has:

| Field | Meaning |
| --- | --- |
| Name | Shown to guests, for example "Three nights or more" |
| From nights | The option applies when the stay is at least this many nights |
| Price per night, Sun–Wed | The fixed price of a weekday night with this option. Empty means the plan's regular price |
| Price per night, weekend and holiday eve | The fixed price of a weekend or holiday-eve night with this option. Empty means the plan's regular weekend price |
| Note | Optional extra shown under the option, for example "Late check-out included" |

A stay gets the option with the highest "From nights" it reaches, and every night of the stay is charged that option's prices. The first option sets the plan's minimum stay. For example, if a plan's first option starts at 2 nights, 1-night requests are refused. The booking page shows how much the guest saves compared with the plan's regular prices.

Content saved before fixed prices used a discount percentage per option. The server turns those into fixed prices when it reads them, so nothing changes for guests until you edit the prices.

## Availability and double bookings

All plans share the same suites. Set how many suites you have in the admin panel (פרטי המקום > מספר הסוויטות). A night is fully booked when that many booking requests with status **חדשה** (new) or **אושרה** (confirmed) include it, whatever plan they are for. Declining or archiving a request frees its nights.

- The booking page shows a calendar with fully booked nights struck through. Guests can't choose a stay that includes one, but they can leave on the morning of a booked night.
- The server checks again when it saves a request, in the same queue as every other change to the bookings file, so two guests can't both take the last suite on the same night.
- In the admin panel, moving a declined or archived request back to new or confirmed is refused if its nights have filled up since.
- `GET /api/availability` returns the fully booked nights (dates only, no guest details).

## Where things are stored

| What | Where |
| --- | --- |
| Template content (used on first run and by "Restore template content") | `data/default-content.json` |
| Live content edited in the admin panel | `data/content.json`, or `$DATA_DIR/content.json` (created automatically, not in git) |
| Booking requests | `data/booking-requests.json`, or `$DATA_DIR/booking-requests.json` (not in git) |
| Uploaded photos | `uploads/`, or `$UPLOAD_DIR` (not in git) |
| Placeholder illustrations | `public/images/` |

Back up `data/` and `uploads/` on your server. They hold everything the admin has changed.

## Project structure

```
server.js              Express server: API, admin sign-in, uploads, booking requests
data/                  Content JSON (default + live) and booking requests
public/
  index.html           Home page
  booking.html         Plans, prices and booking request form
  css/style.css        Site theme (colours, type, layout)
  css/fonts.css        Self-hosted Hebrew fonts
  css/admin.css        Admin panel styles
  js/common.js         Shared helpers (API calls, price calculation)
  js/home.js           Home page rendering
  js/booking.js        Booking page logic
  js/admin.js          Admin panel
  images/              Placeholder landscape illustrations
  fonts/               Frank Ruhl Libre and Assistant (SIL Open Font License)
views/
  login.html           Admin sign-in page
  admin.html           Admin panel (only served to a signed-in admin)
uploads/               Photos uploaded through the admin panel
```

## Changing the look

All colours and fonts are CSS variables at the top of `public/css/style.css`:

- `--birch` page background, `--sage` soft panels, `--lichen` lines
- `--fern` buttons and actions, `--pine` headings, `--ink` text
- `--honey` small warm accent (focus rings, "new" badges)
- Fonts: Frank Ruhl Libre (headings) and Assistant (text), both with Hebrew support. They are self-hosted in `public/fonts/` (declared in `public/css/fonts.css`), so the site does not depend on Google Fonts.

The arched photo frames are the `.arch` class.

## Before going live

- Set a strong `ADMIN_PASSWORD` and run behind HTTPS.
- Replace the placeholder illustrations with real photos in the admin panel (Photos tab).
- Update the address, phone and email in the admin panel (פרטי המקום tab). The site name is "Greenland" in Latin letters; change it to "גרינלנד" there if you prefer.
- If you ran an earlier English version, click "שחזור תוכן התבנית" in the admin panel (or delete `data/content.json`) to load the Hebrew content.
- Booking requests are stored on the server and shown in the admin panel. To send each guest a WhatsApp message about their request, set up WhatsApp (see below).
- Admin sessions are kept in memory, so restarting the server signs the admin out. That is fine for a single server. Use a session store if you run several.

## Deploy on Render

The site saves bookings, content and photos as files, so it needs a host with a persistent disk. `render.yaml` sets this up on Render: a web service on the Starter plan in Frankfurt, with a 1 GB disk mounted at `/var/data`.

1. In Render, choose **New > Blueprint**, connect GitHub and pick this repository.
2. When Render asks for `ADMIN_PASSWORD`, enter a long password only you know.
3. Click **Apply**. The site goes live at `https://greenland.onrender.com` (or similar). Every push to `main` deploys again; the files on the disk are kept.
4. To use your own domain, open the service, go to **Settings > Custom Domains** and add it. Render shows the DNS records to add at your domain registrar. HTTPS is set up automatically.

Settings used in production:

| Variable | Value | Meaning |
| --- | --- | --- |
| `NODE_ENV` | `production` | Requires `ADMIN_PASSWORD`; the sign-in cookie is sent over HTTPS only |
| `DATA_DIR` | `/var/data` | Where `content.json` and `booking-requests.json` are kept |
| `UPLOAD_DIR` | `/var/data/uploads` | Where uploaded photos are kept |
| `ADMIN_USER` / `ADMIN_PASSWORD` | | Admin sign-in |

Run only one instance: sessions and the file queue live in the server's memory. Render's disk snapshots are taken daily; download `/var/data` from the Render shell if you want your own backup.

## WhatsApp booking messages

When a guest sends a booking request, the site sends them a WhatsApp template message from your business number. The booking is saved first, so it is kept even if WhatsApp fails. The admin panel shows each booking's message status, and a **שליחה מחדש** button when sending failed. Guests must enter a phone number; Israeli numbers like `050-1234567` are converted to `972501234567`.

It uses the WhatsApp Business Cloud API from Meta. Set it up once:

1. In [Meta for Developers](https://developers.facebook.com/), create an app of type **Business** and add the **WhatsApp** product. Connect it to your Meta Business account.
2. Add your business phone number under **WhatsApp > API Setup** and verify it. A number already used in the WhatsApp or WhatsApp Business app must be removed from that app first (or use a new number). Copy the **Phone number ID**.
3. In **WhatsApp Manager > Message templates**, create a template:
   - Name: `booking_received`
   - Category: **Utility**
   - Language: **Hebrew** (`he`)
   - Body (the six values are filled in by the site, in this order):

     ```
     שלום {{1}}, קיבלנו את בקשת ההזמנה שלך בגרינלנד 🌲
     מסלול: {{2}}
     תאריכים: {{3}} עד {{4}} ({{5}})
     מחיר משוער: {{6}}
     ניצור איתך קשר בקרוב כדי לאשר את ההזמנה.
     ```

   - Sample values for Meta's review: `דנה`, `ביקור רגיל`, `4.3.2027`, `7.3.2027`, `3 לילות`, `2,400 ₪`.

   Wait until the template is **Approved**. You can change the wording, but keep six values in this order.
4. Create a permanent access token: in **Business Settings > Users > System users**, add a system user, give it the WhatsApp app and your WhatsApp account with full control, and generate a token with the `whatsapp_business_messaging` and `whatsapp_business_management` permissions. Tokens from the API Setup page expire after 24 hours.
5. Add a payment method in WhatsApp Manager. Meta charges per template message.
6. Set the settings, locally in `.env` or on Render under **Environment**, then restart or redeploy:

| Variable | Value |
| --- | --- |
| `WHATSAPP_TOKEN` | The permanent access token |
| `WHATSAPP_PHONE_NUMBER_ID` | The Phone number ID (not the phone number itself) |
| `WHATSAPP_TEMPLATE` | Template name, default `booking_received` |
| `WHATSAPP_TEMPLATE_LANG` | Template language code, default `he` |
| `WHATSAPP_COUNTRY_CODE` | Added to local numbers that start with 0, default `972` |

When the server starts it prints `WhatsApp booking messages: on` or `off`. With the first two settings empty, bookings work as before without messages.
