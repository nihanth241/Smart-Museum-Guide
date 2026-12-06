# Smart Museum Guide — QR/NFC Exhibit Companion & Online Ticketing

A full-stack, mobile-first web application (**Aurelia National Museum**) that replaces static museum plaques and manual ticket counters with QR/NFC exhibit tags, multilingual audio guides, online timed-entry ticketing, and gate QR validation.

**Visit Flow:** `Book → Enter → Scan → Learn`

---

## Architecture

```mermaid
flowchart LR
  TAG["Exhibit Tag\n(QR Plaque / NFC NDEF)"] --> CLIENTS

  subgraph CLIENTS["Clients (React + Vite PWA)"]
    VIS["Visitor App / Web\nBrowse, Book, Scan, Audio"]
    ADM["Admin Panel\nExhibits, Tags, Slots, Reports"]
    GATE["Gate Staff Scanner\nCamera + Manual Ticket Check"]
  end

  CLIENTS -->|REST API + JWT Cookies| SERVER

  subgraph SERVER["Backend API (Node.js + Express)"]
    AUTH["Login & Role Middleware"]
    EXH["Exhibit Content & Translations"]
    BOOK["Transactional Ticket Booking"]
    VAL["HMAC Ticket Entry Validation"]
    REP["Analytics & CSV Reports"]
  end

  SERVER --> DB[("SQLite Database\n(node:sqlite)")]
  SERVER --> PAY["Payment Gateway\n(Razorpay Test / Mock Fallback)"]
  SERVER --> MAIL["Nodemailer\n(SMTP / Ethereal Fallback)"]
```

---

## Folder Structure

```text
Smart-Museum-Guide/
├── package.json                 # Monorepo scripts (dev, build, seed, test)
├── README.md
├── client/                      # React + Vite + Tailwind CSS + PWA
│   ├── .env.example
│   ├── public/exhibits/         # 12 curated exhibit SVG plates
│   └── src/
│       ├── api/client.js        # Axios client with cookie + Bearer auth
│       ├── components/          # Layout, mobile bottom nav, header
│       ├── context/             # Auth, Theme (Light/Dark), Toast
│       ├── pages/               # Home, Exhibits, Detail, Scan, QR Sheet, Book, Tickets, Admin, Scanner
│       └── i18n.js              # English, Hindi, Tamil, Telugu UI strings
└── server/                      # Node.js + Express REST API
    ├── .env.example
    ├── tests/coreFlows.test.js  # Booking, overbooking, payment, single-use ticket tests
    └── src/
        ├── config/env.js
        ├── db/                  # SQLite connection, schema, and seed data
        ├── middleware/          # JWT + role-based authorization
        ├── routes/              # auth, exhibits, favourites, slots, ticketTypes, bookings, payments, tickets, reports, staff
        └── services/            # bookingService, paymentService, qrService, ticketValidationService, emailService
```

---

## Demo Credentials

Seeded automatically by `npm run seed`:

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Visitor** | `visitor@museum.local` | `Visitor@123` | Browse/scan exhibits, book tickets, view e-tickets, save favourites |
| **Admin** | `admin@museum.local` | `Admin@123` | Manage exhibits, generate QR/NFC tags, bulk slots, pricing, reports, staff |
| **Gate Staff** | `staff@museum.local` | `Staff@123` | Scan & validate visitor e-tickets at museum entry |

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Environment Variables (Optional)
The app works out-of-the-box with zero configuration. To customize secrets or enable Razorpay/SMTP:
- Copy `server/.env.example` to `server/.env`
- Copy `client/.env.example` to `client/.env`

### 3. Seed the Database
Creates the SQLite database (`server/data/museum.db`), demo accounts, 12 multilingual exhibits, 4 ticket types, 19 days of time slots, sample bookings, and scan logs:
```bash
npm run seed
```

### 4. Start Both Frontend & Backend
```bash
npm run dev
```
- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000/api/health`

### 5. Run Automated Tests
```bash
npm test
```
Tests cover:
1. Transactional overbooking prevention & 10-minute expired hold release
2. Seat release on failed payment & signed e-ticket issuance on success
3. Razorpay HMAC-SHA256 signature verification
4. Single-use e-ticket validation (`ALREADY_USED`, `INVALID_SIGNATURE`, `WRONG_DATE`, `WRONG_SLOT`)

---

## Feature Walkthrough

1. **Visitor Module**:
   - Mobile-first UI with bottom navigation (`Home`, `Scan`, `Tickets`, `Favourites`, `Profile`) and light/dark mode.
   - Multi-language switcher (`English`, `Hindi`, `Tamil`, `Telugu`) translating both UI chrome (`react-i18next`) and exhibit stories, with automatic English fallback.
   - Audio guide player using uploaded audio or browser `SpeechSynthesis` in the active language.
   - Camera QR scanner (`html5-qrcode`), Web NFC reader, and manual Tag ID entry (`/scan`), plus a printable QR label sheet (`/qr-sheet`).
2. **Ticketing Module**:
   - Activity-flow booking: Date → Time Slot (`Open`, `Filling Fast`, `Sold Out`, `Closed`) → Ticket Types → Review → Payment → Signed E-Ticket QR + Email.
   - Atomic SQLite transactions prevent overbooking and auto-release seats if payment fails or times out after 10 minutes.
3. **Admin Dashboard (`/admin`)**:
   - Exhibits CRUD with image/audio upload and 4-language descriptions.
   - Downloadable QR PNG/SVG per exhibit, printable sheet, and **Write to NFC Tag** via Web NFC.
   - Bulk slot generator, date closure, ticket type pricing, Recharts analytics with CSV export, and Gate Staff management.
4. **Gate Staff Scanner (`/staff/scanner`)**:
   - Full-screen camera QR scanner + manual Booking ID fallback showing green `VALID — Admit N people` or red `REJECTED` (`ALREADY_USED`, `WRONG_DATE`, `WRONG_SLOT`, `INVALID_SIGNATURE`).

---

## Testing NFC (Android Chrome)
- Web NFC (`NDEFReader`) is supported in **Chrome on Android** over HTTPS (or `localhost` via USB debugging port-forwarding).
- On desktop or iOS browsers where `NDEFReader` is unavailable, the app automatically detects lack of support and falls back to **Camera QR scanning** or **Manual Tag ID entry**.

## Switching to Real Razorpay Test Keys
1. Sign in to the Razorpay Dashboard and switch to **Test Mode**.
2. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `server/.env`.
3. Restart the server (`npm run dev`). `paymentService.js` automatically switches from the built-in **Mock Payment Gateway** to live Razorpay order creation and HMAC-SHA256 signature verification.

## Database Portability (MySQL / MongoDB)
- The relational schema in `server/src/db/schema.js` uses standard SQL tables, foreign keys, and indexes without SQLite-specific extensions. To migrate to **MySQL**, replace `node:sqlite` queries with `mysql2/promise` (or Prisma with `provider = "mysql"`), mapping `TEXT` primary keys to `VARCHAR(36)` and `REAL` to `DECIMAL(10,2)`.
- To migrate to **MongoDB**, embed `exhibit_translations` inside `exhibits` documents and `booking_items` inside `bookings` documents, keeping unique indexes on `users.email`, `exhibits.tag_id`, and `tickets.booking_id`.

---

## End-to-End Demo Script

1. **Register / Sign In**: Open `/profile`, click **Visitor** (or register a new account).
2. **Book a Slot**: Go to `/book`, select today's date, pick a time slot, choose `2 × Adult`, and click **Proceed to Payment**.
3. **Pay**: On the Mock Payment Gateway, keep **Simulate Success** selected and click **Pay** to receive your signed e-ticket QR.
4. **Gate Validation**: Open `/profile`, sign in as **Gate Staff** (`staff@museum.local` / `Staff@123`), go to `/staff/scanner`, and paste the Booking ID (e.g. `SMG-...`) or scan the QR. Observe `VALID — Admit 2 people`. Scan again to see `ALREADY_USED`.
5. **Scan an Exhibit & Switch Language**: Go to `/scan`, enter `EXH-002` (or open `/qr-sheet`), view the *Chola Bronze Nataraja*, click **Play Audio Guide**, and switch the top-bar language to **हिं / த / తె**.
6. **Admin Management & Reports**: Sign in as **Admin** (`admin@museum.local` / `Admin@123`), open `/admin`, add a new exhibit, download its QR PNG, and inspect the **Reports & Charts** tab.

---

## Deploying to Vercel with GitHub

This repository includes [vercel.json](vercel.json) and the serverless Express entrypoint [api/index.js](api/index.js) so both the React SPA and `/api/*` backend deploy together as one Vercel project.

1. **Push to GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Initial Smart Museum Guide commit"
   git branch -M main
   git remote add origin https://github.com/<your-username>/Smart-Museum-Guide.git
   git push -u origin main
   ```
2. **Import in Vercel**:
   - Go to [vercel.com/new](https://vercel.com/new) and select **Import Git Repository** → pick your GitHub repo.
   - Vercel automatically detects `vercel.json` (`client/dist` output + `api/index.js` serverless API).
   - Set Environment Variables in Vercel Project Settings:
     - `JWT_SECRET` (a strong random string)
     - `QR_HMAC_SECRET` (a strong random string)
     - Optional: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`
   - Set **Node.js Version** to **24.x** in **Project Settings → General → Node.js Version** (required for built-in `node:sqlite`).
3. **Deploy**: Click **Deploy**. On cold start, `api/index.js` automatically initializes and seeds `/tmp/museum.db` with all 12 exhibits, slots, and demo accounts.

> **Note on Persistence on Vercel:** Serverless `/tmp` storage is ephemeral across cold starts. For persistent cloud storage in production, point your database layer to a managed MySQL, Postgres, or Turso/libSQL instance.

