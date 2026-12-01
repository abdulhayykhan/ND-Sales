# ND-Sales — Naeem Documentation Sales Tracker (PWA)

Mobile-installable Progressive Web Application (PWA) for live multi-device counter sales tracking, device accountability, and visual sales analytics for **Naeem Documentation**.

## Features

- **Installable PWA:** Install directly on Android, iOS, and Windows/Mac desktop browsers (`standalone` mode) with offline entry queueing.
- **One-Time Device Login & Tracking:** Username + password login persists on each device (`browserLocalPersistence`). Every new device registers a human-readable name (e.g., `Counter PC`, `Reception Mobile`, `Owner Phone`), and every logged sale stamps which device recorded it.
- **Fast Reception Counter Flow:**
  - Smart autocomplete across **48 Naeem Documentation services** (matching the verified shop rate list + website services) plus **custom service** free-text entry.
  - Default quantity `1`, automatic price calculation (`unitPrice × qty`), editable default rates (`Spiral Binding 250+`, `Barcode Standee 1400+`), and optional **Discounted Price** input.
  - 1-tap `Cash` / `Online` payment mode toggle + optional note.
  - **Pre-Save Confirmation Modal:** Displays Service, Qty, Rate, Discount, Final Amount, Payment Mode, and Device before saving.
- **Role-Based Security (`firestore.rules`):**
  - **Reception:** Can log sales and view/search/filter/sort all sales logs — **cannot edit or delete** entries (blocked in both UI and Firestore Security Rules).
  - **Admin:** Visual Statistical Dashboard (KPI cards + Recharts charts for Revenue Trend, Category Share, Top Services, Peak Hours, and Device-Wise Sales), Edit/Delete sales entries, CSV export, Connected Devices manager (rename or revoke access live), Services & Rate List editor, and Staff account manager.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, `vite-plugin-pwa`
- **Backend (Spark Free Tier):** Firebase Authentication + Cloud Firestore (with persistent multi-tab offline cache)
- **Hosting:** Vercel (`vercel.json` included)

## Local Development

```bash
npm install
cp .env.example .env
# Fill in VITE_FIREBASE_* keys from Firebase Console
npm run dev
```

See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) for the complete 5-minute Firebase Spark + Vercel deployment walkthrough.
