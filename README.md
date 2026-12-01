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
</div>

---

## Overview

**ND-Sales** is a mobile-first **Progressive Web App (PWA)** built for **Naeem Documentation** to digitize counter sales tracking across mobile phones, tablets, and desktop PCs. It pairs a fast counter entry workflow with real-time **Cloud Firestore** synchronization, **device-level accountability**, **database-enforced anti-tampering rules**, and a **visual Admin analytics dashboard** styled in Naeem Documentation's Navy (`#05101f`) and Gold (`#f7a928`) palette.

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

### 3. Ultra-Fast Counter Entry & Voice Logging
- **🎤 Instant Voice-to-Entry (`< 5ms` Local Parsing, Urdu + EN):** Tap **Voice**, speak naturally in **Urdu + EN** (`ur-PK` default) or switch to **EN Only** (`en-PK`) — e.g., *"color print quantity 5 discounted price 200"*, *"rangin print paanch"*, *"panaflex barah sau easypaisa"* — and tap **Done & Fill**. Uses the browser's `Web Speech API` plus a zero-latency local parser (`src/lib/voiceParser.ts`) that normalizes mixed Urdu & English transcripts into clean English/Romanized form text, matches close or slightly misheard words phonetically/fuzzily to services, and auto-fills quantity, rate, discount, and payment mode.
- **⚡ `1-Tap` Express Mode:** Toggle `1-Tap` ON to log frequent fixed-rate services (`Qty 1`) immediately in a single tap.
- **🔁 Repeat Last & Quick Qty Pills:** 1-tap **Repeat Last** bar for consecutive identical orders, usage-ranked compact horizontal quick-services strip, and `×2 / ×5 / ×10 / ×20 / ×50` quantity presets.
- **Smart Service Autocomplete + Custom Entry:** Pre-seeded with **48 Naeem Documentation services across 7 categories** (Photocopy, Color & Inkjet, Plotter, Legal/Stamp Papers, Identity & CV, Finishing & Binding, Framing & Custom Items) plus custom free-text entry.
- **Fully Editable Rates & Optional Discounts:** Unit rates auto-fill (`unitPrice × qty`, default `qty = 1`) and stay **editable on every service**, with collapsible `+ Discount / Note` and direct 1-click **Save Sale** (plus PC shortcuts: `/` to focus search, `Enter` to save).

### 4. Tamper-Proof Activity & Audit Trail (`firestore.rules`)
- **Reception Role:** Can log sales and view, search, filter, sort, edit, or delete entries in Sales Logs.
- **Immutable Audit Logs (`/auditLogs`):** Every edit and deletion automatically records an un-editable, un-deletable audit snapshot in Firestore capturing **who** performed the action (`actorUsername`, `actorRole`), **which device** (`actorDeviceName`), **what was there before** (`before`), **what changed** (`after` + `changedFields`), or **what was deleted**.
- **Owner-Only Visibility:** Only Admin can read `/auditLogs` — visible inside the dedicated **Activity** tab with before/after diffs.
- **Real-Time Device Revocation:** Revoking a device in the Admin panel immediately signs that device out via live Firestore snapshot listeners.

### 5. Visual Admin Analytics & Management
- **KPI Overview:** Total Revenue, Cash vs. Online split, Total Orders, Average Sale Value, Total Discounts Given, and Active Devices.
- **Interactive Charts (Recharts):**
  - **Hourly / Daily Revenue Trend** (Cash vs. Online area chart)
  - **Category Revenue Share** (Donut chart + breakdown legend)
  - **Top Earning Services** (Horizontal bar chart)
  - **Peak Counter Hours** (Hourly order volume bar chart)
  - **Device-Wise Sales Activity** (Entries, revenue, and last-seen status per device)
- **Live Management Tabs:** Edit/delete logs + CSV export, rename/revoke connected devices, add/update service rates, and create new staff logins on the Firebase Spark free tier using a secondary Firebase Auth instance.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite |
| **Styling & Icons** | Tailwind CSS, Lucide React |
| **Charts** | Recharts |
| **PWA & Voice** | `vite-plugin-pwa` (Workbox SW + Manifest), Browser `Web Speech API` |
| **Backend & Auth** | Firebase Authentication + Cloud Firestore (Spark Free Tier) |
| **Hosting & CI/CD** | Vercel (auto-deployed from GitHub `main`) |

---

## Project Structure

```text
ND-Sales/
├── public/                        # Brand logos, favicon, and PWA PNG icons
├── src/
│   ├── components/
│   │   ├── admin/                 # AdminWorkspace, Analytics, AuditLogsView, Devices, Services, Staff
│   │   ├── auth/                  # LoginScreen, DeviceSetupModal, FirebaseSetupGuide
│   │   ├── common/                # Navbar (sync + PWA install), Toast
│   │   ├── reception/             # ReceptionWorkspace
│   │   └── sales/                 # QuickSaleForm, SalesLogsView, Edit/Delete modals
│   ├── context/AuthContext.tsx    # Auth persistence, bootstrap flow, device listener
│   ├── data/defaultServices.ts    # 48 pre-seeded services across 7 categories
│   ├── lib/                       # firebase.ts, device.ts, format.ts, salesService.ts, voiceParser.ts
│   └── types/index.ts             # Shared TypeScript interfaces
├── firebase.json                  # Firestore & Auth CLI configuration
├── firestore.rules                # Role-based Firestore security rules
├── vercel.json                    # SPA rewrites and PWA cache headers
├── vite.config.ts                 # Vite + code splitting + VitePWA config
└── FIREBASE_SETUP.md              # Step-by-step Firebase & Vercel setup guide
```

---

## Firestore Data Model

- `meta/bootstrap` — One-time initialization lock ensuring only the initial setup can register the first Admin.
- `users/{uid}` — Staff profiles (`username`, `displayName`, `role`, `active`, `createdAt`).
- `devices/{deviceId}` — Registered counters/phones (`name`, `userId`, `username`, `role`, `platform`, `browser`, `deviceType`, `status`, `lastActiveAt`).
- `services/{serviceId}` — Service catalog and unit pricing (`name`, `category`, `unitPrice`, `isVariablePrice`, `isEditableDefault`, `aliases`, `active`).
- `sales/{saleId}` — Sales records (`serviceName`, `category`, `isCustom`, `qty`, `unitPrice`, `calculatedPrice`, `finalPrice`, `discountAmount`, `paymentMode`, `note`, `deviceId`, `deviceName`, `userId`, `username`, `createdAt`, `updatedAt`, `updatedBy`).
- `auditLogs/{logId}` — Immutable edit/delete activity records (`action`, `saleId`, `actorUserId`, `actorUsername`, `actorRole`, `actorDeviceId`, `actorDeviceName`, `before`, `after`, `changedFields`, `createdAt`).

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

# 5. Build for production
npm run build
```

For full Firebase Spark setup and Vercel deployment instructions, see **[FIREBASE_SETUP.md](./FIREBASE_SETUP.md)**.
