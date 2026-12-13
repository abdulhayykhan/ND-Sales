<div align="center">
  <img src="public/logo.webp" alt="Naeem Documentation Logo" width="110" />
  <h1>ND-Sales</h1>
  <p>
    <strong>Mobile-First Sales Tracking & Live Analytics PWA for Naeem Documentation</strong>
  </p>
  <p>
    <a href="https://nd-sales-kappa.vercel.app"><strong>Live App</strong></a> ·
    <a href="https://naeemdocumentation.com"><strong>Naeem Documentation</strong></a> ·
    <a href="./FIREBASE_SETUP.md"><strong>Setup & Deploy Guide</strong></a>
  </p>
  <p>
    <a href="https://github.com/abdulhayykhan/ND-Sales/actions/workflows/ci.yml"><img src="https://github.com/abdulhayykhan/ND-Sales/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  </p>
</div>

---

## Overview

**ND-Sales** is a mobile-first **Progressive Web App (PWA)** built for **Naeem Documentation** to digitize counter sales tracking across mobile phones, tablets, and desktop PCs. It pairs a fast counter entry workflow with real-time **Cloud Firestore** synchronization, **device-level accountability**, **Firestore rules that enforce an audit record for every sale edit and delete**, and a **visual Admin analytics dashboard** styled in Naeem Documentation's Navy (`#05101f`) and Gold (`#f7a928`) palette.

---

## Screenshots

Captured from the real app running against local Firebase emulators with
fictional demo data. No live shop data is shown.

| Admin Analytics | 1-Tap Entry | Full Entry with Voice | Audit Activity |
| --- | --- | --- | --- |
| ![Admin analytics with net after outflows](docs/screenshots/analytics.png) | ![1-Tap sale entry](docs/screenshots/one-tap.png) | ![Full entry with voice, quantity, and rate](docs/screenshots/full-entry.png) | ![Audit activity before and after](docs/screenshots/audit-logs.png) |

---

## Key Features

### 1. Mobile-First Installable PWA & Offline Support
- Installs cleanly on **Android (Chrome)**, **iOS (Safari Add to Home Screen)**, and **Desktop (Chrome / Edge)** in standalone mode.
- Uses **Firestore persistent multi-tab local cache** (`persistentLocalCache`) and Workbox service worker precaching so entries continue queuing if shop Wi-Fi drops and sync automatically once back online.
- Thumb-friendly fixed bottom navigation on mobile viewports and `16px+` inputs to prevent mobile browser auto-zoom.

### 2. One-Time Device Login & Device Tracking
- **Username + Password Login:** Staff sign in with simple usernames (e.g., `admin`, `reception1`), mapped internally for Firebase Auth.
- **Persistent Sessions:** Uses `browserLocalPersistence` so each device stays signed in across reloads and restarts until explicit sign-out or Admin revocation.
- **Device Tagging:** On first sign-in on any new browser or phone, the device registers a human-readable name (e.g., `Counter PC`, `Reception Mobile`, `Owner Phone`) alongside detected OS/browser metadata.
- Every logged sale automatically records `deviceId`, `deviceName`, and `username`.

### 3. Minimal 1-Tap Entry, Full Voice Entry & Outflow Tabs
- **⚡ Minimal `1-Tap` Default Screen:** Opens directly on a distraction-free **1-Tap Sale** card, enter **Amount** first, optionally pick/type a **Service** (defaults to `General Sale`), choose Cash/Online, and tap **Save Sale** (no voice clutter).
- **🎤 Separate Full Entry (Local Voice Parsing, Urdu + EN):** Switch to **Full Entry** whenever you want **Voice** (`Urdu + EN` / `EN Only`), Repeat Last, popular service chips, custom quantities, discounts, or notes.
- **🧾 Shop Outflow Tabs (`Expenses`, `Purchases`, `Machine Maintenance`, `Wages`):** Dedicated minimal tabs for daily Expenses (description + amount), Purchases (item + amount), Machine Maintenance (work + amount), and Staff Wages (person name + wage).
- **Smart Service Autocomplete + Custom Entry:** Pre-seeded with **48 Naeem Documentation services across 7 categories** (Photocopy, Color & Inkjet, Plotter, Legal/Stamp Papers, Identity & CV, Finishing & Binding, Framing & Custom Items) plus custom free-text entry.
- **Fully Editable Rates & Optional Discounts:** Unit rates auto-fill (`unitPrice × qty`, default `qty = 1`) and stay **editable on every service**, with collapsible `+ Discount / Note` and direct 1-click **Save Sale** (plus PC shortcuts: `/` to focus search, `Enter` to save).

### 4. Audit-Enforced Activity Trail (`firestore.rules`)
- **Reception Role:** Can log sales and view, search, filter, sort, edit, or delete entries in Sales Logs. Reception reads only their own non-wage outflow entries. Wage entries are Admin-only to read, including wages reception recorded themselves, though reception can still record a wage for Admin. Outflow deletion is Admin-only.
- **Enforced Audit Logs (`/auditLogs`):** Every sale carries a `version` counter. An edit must increment the version and, in the same atomic batch, write its audit record at the deterministic ID `auditLogs/{saleId}__v{newVersion}`. A delete must write `auditLogs/{saleId}__delete` in the same batch. The security rules validate that the audit actor matches the signed-in profile and an owned active device, that the `before` snapshot mirrors the sale before the batch, and that the `after` snapshot mirrors the sale after the batch. A sale edit or delete without that matching audit record is rejected by the rules, including direct Firestore calls outside the app. Audit records cannot be updated or deleted.
- **Honest limit:** This is strong audit enforcement, not absolute tamper-proofing. An Admin, or anyone with Firebase project owner access, can still change data or rules from the Firebase console. There is no paid backend or Cloud Functions layer on the Spark plan.
- **Owner-Only Visibility:** Only Admin can read `/auditLogs`, visible inside the dedicated **Activity** tab with before/after diffs.
- **Real-Time Device Revocation:** Device records belong to one user each, so a shared counter browser keeps a separate record per staff member and ownership cannot be transferred or hijacked. Revoking a device in the Admin panel immediately signs that device out via live Firestore snapshot listeners.
- **Strict Document Validation:** Rules validate field sets, types, string lengths, integer quantity, price bounds, price arithmetic, category and payment allowlists, username against the caller profile, device ownership, and server timestamps for sales and outflows.
- **Account Security:** New passwords must be at least 8 characters. Signed-in users can change their own password after re-entering the current password. See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) for owner recovery and staff reset limits.
- **App Check (Monitoring):** Firebase App Check is active with a reCAPTCHA Enterprise site key, so real counter devices send attestation tokens. Enforcement is intentionally still off while metrics are reviewed. See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) section 11 for the enforcement timeline.

### 5. Visual Admin Analytics & Management
- **KPI Overview:** Gross sales, cash vs. online split, total orders, average sale value, total discounts given, active devices, each outflow category (expenses, purchases, maintenance, wages), and net amount after outflows.
- **Interactive Charts (Recharts):**
  - **Hourly / Daily Revenue Trend** (Cash vs. Online area chart)
  - **Category Revenue Share** (Donut chart + breakdown legend)
  - **Top Earning Services** (Horizontal bar chart)
  - **Peak Counter Hours** (Hourly order volume bar chart)
  - **Device-Wise Sales Activity** (Entries, revenue, and last-seen status per device)
- **Live Management Tabs:** Edit/delete logs + CSV export, Admin-only Other Logs for outflows with CSV export, rename/revoke connected devices, add/update service rates, create new staff logins on the Firebase Spark free tier using a secondary Firebase Auth instance, and an Admin Backup tab that downloads a full JSON export of sales, outflows, audit logs, services, devices, and staff profiles (no passwords), flagging any collection that hit its query limit.
- **Honest Analytics:** The headline figure is labeled Net After Outflows, daily trend includes zero-sales days, and peak hours cover all 24 hours so early or late sales are never silently dropped.
- **CSV Safety:** Exported CSV cells are escaped against spreadsheet formula injection, so a service name or note starting with `=`, `+`, `-`, or `@` opens as plain text, not a formula.
- **Truncation Warnings:** Sales and outflow queries load at most 1500 records and audit queries at most 500 for the selected range. When a limit is hit, the app shows a visible warning that totals, analytics, and CSV exports may under-report, instead of silently presenting partial figures.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite |
| **Styling & Icons** | Tailwind CSS, Lucide React |
| **Charts** | Recharts |
| **PWA & Voice** | `vite-plugin-pwa` (Workbox SW + Manifest), Browser `Web Speech API` |
| **Backend & Auth** | Firebase Authentication + Cloud Firestore (Spark Free Tier) |
| **Hosting** | Vercel (auto-deployed from GitHub `main`), with CSP and security headers in `vercel.json` |
| **CI** | GitHub Actions on push and pull request: typecheck, unit tests, production build, Firestore rules tests on the emulator, and a dependency audit job |

---

## Project Structure

```text
ND-Sales/
├── public/                        # Brand logos, favicon, and PWA PNG icons
├── src/
│   ├── components/
│   │   ├── admin/                 # AdminWorkspace, Analytics, AuditLogsView, Backup, Devices, Services, Staff
│   │   ├── auth/                  # LoginScreen, DeviceSetupModal, FirebaseSetupGuide
│   │   ├── common/                # Navbar (sync, PWA install, change password), Toast, TruncationWarning
│   │   ├── reception/             # ReceptionWorkspace
│   │   ├── outflows/              # Shared outflow entry view (expenses, purchases, maintenance, wages)
│   │   └── sales/                 # OneTapSaleForm, QuickSaleForm, SalesLogsView, Edit/Delete modals
│   ├── context/AuthContext.tsx    # Auth persistence, bootstrap flow, device listener
│   ├── data/defaultServices.ts    # 48 pre-seeded services across 7 categories
│   ├── lib/                       # firebase.ts, analytics.ts, device.ts, format.ts, salesService.ts, voiceParser.ts
│   └── types/index.ts             # Shared TypeScript interfaces
├── tests/                         # Node unit tests: voice parser, CSV safety, analytics, offline queueing
├── tests-rules/                   # Firestore rules tests on the emulator
├── docs/screenshots/              # README screenshots from emulator demo data
├── .github/workflows/ci.yml       # CI: typecheck, tests, build, rules tests, audit
├── firebase.json                  # Firestore & Auth CLI configuration
├── firestore.indexes.json         # Composite index for own-outflow queries
├── firestore.rules                # Role-based Firestore security rules
├── vercel.json                    # SPA rewrites, CSP and security headers, PWA cache headers
├── vite.config.ts                 # Vite + code splitting + VitePWA config
└── FIREBASE_SETUP.md              # Step-by-step Firebase & Vercel setup guide
```

---

## Firestore Data Model

- `meta/bootstrap`: one-time initialization lock ensuring only the initial setup can register the first Admin. It stores only `initialized: true`, no creator identity.
- `users/{uid}`: staff profiles (`username`, `displayName`, `role`, `active`, `createdAt`).
- `devices/{deviceId}`: per-user registered counters and phones (`name`, `userId`, `username`, `role`, `platform`, `browser`, `deviceType`, `status`, `createdAt`, `lastActiveAt`).
- `services/{serviceId}`: service catalog and unit pricing (`name`, `category`, `unitPrice`, `isVariablePrice`, `isEditableDefault`, `unitLabel`, `aliases`, `active`, `sortOrder`).
- `sales/{saleId}`: sales records (`serviceName`, `serviceId`, `category`, `isCustom`, `qty`, `unitPrice`, `calculatedPrice`, `finalPrice`, `discountAmount`, `paymentMode`, `note`, `deviceId`, `deviceName`, `userId`, `username`, `createdAt`, `updatedAt`, `updatedBy`, `version`).
- `outflows/{entryId}`: shop outflows (`type` as expense, purchase, maintenance, or wage, `label`, `amount`, `deviceId`, `deviceName`, `userId`, `username`, `createdAt`). Admin reads all entries, reception reads only their own non-wage entries (wages are Admin-only to read), and only Admin can update or delete.
- `auditLogs/{logId}`: immutable edit and delete records with deterministic IDs (`{saleId}__v{version}` for edits, `{saleId}__delete` for deletes), storing `action`, `saleId`, `version`, actor identity and device, `before` and `after` snapshots, `changedFields`, and `createdAt`.

---

## Local Development

```bash
# 1. Clone the repository
git clone https://github.com/abdulhayykhan/ND-Sales.git
cd ND-Sales

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Fill in your VITE_FIREBASE_* keys from Firebase Console

# 4. Run development server
npm run dev

# 5. Run unit tests
npm test

# 6. Run Firestore rules tests (needs Java 21+ and firebase-tools)
npm run test:rules

# 7. Build for production
npm run build
```

For full Firebase Spark setup and Vercel deployment instructions, see **[FIREBASE_SETUP.md](./FIREBASE_SETUP.md)**.

---

## Author

Built by [Abdul Hayy Khan](https://abdulhayykhan.dev).

## License

Proprietary, all rights reserved. See [LICENSE](./LICENSE). Viewing and
evaluation only, no use, copying, modification, or redistribution without
written permission from [Abdul Hayy Khan](https://abdulhayykhan.dev).
