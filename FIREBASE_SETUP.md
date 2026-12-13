# ND-Sales, Firebase Spark (Free Tier) & Vercel Setup Guide

Follow these steps once to connect your live database and deploy **ND-Sales** on Vercel.

---

## 1. Create a Free Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Create a project** (name it `nd-sales`).
2. Keep it on the **Spark (Free)** plan, no credit card required.

## 2. Enable Username/Password Sign-In
1. In the left sidebar, open **Build → Authentication → Get started**.
2. Open **Sign-in method** → click **Email/Password** → toggle **Enable** → **Save**.
   *(The app handles username-to-email conversion automatically behind the scenes so staff only type a simple username like `admin` or `reception1`.)*

## 3. Create Cloud Firestore & Security Rules
1. Open **Build → Firestore Database → Create database**.
2. Choose a nearby region (e.g., `asia-south1` / Mumbai or `asia-southeast1` / Singapore) and start in **Production mode**.
3. Open the **Rules** tab, paste the entire contents of `firestore.rules` from this repository, and click **Publish**.

## 4. Copy Firebase Web Config
1. Open **Project Settings (gear icon) → General → Your apps → Web (`</>`)**.
2. Register the app as `ND-Sales` and copy the 6 config values:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
3. For local testing, create a `.env` file (copied from `.env.example`) and paste these 6 keys.

## 5. Deploy to Vercel
1. Push this repo to `https://github.com/abdulhayykhan/ND-Sales`.
2. In [Vercel Dashboard](https://vercel.com/new), import `abdulhayykhan/ND-Sales`.
3. Under **Environment Variables**, add the 6 `VITE_FIREBASE_*` keys above.
4. Click **Deploy**, Vercel detects Vite automatically via `vercel.json`.

## 6. First-Time Owner & Reception Setup (Inside the App)
1. Open your deployed Vercel URL (or `http://localhost:5173`).
2. You will automatically see the **Owner Setup** tab (only available once when the database is fresh):
   - Enter your Owner username (e.g., `admin`), Display Name, Password, and Device Name (e.g., `Owner Phone`).
   - Click **Create Owner Account & Launch**, this permanently creates your Admin account and pre-loads all **48 Naeem Documentation services & rates**.
3. Go to the **Staff** tab in the Admin Dashboard to create reception login accounts (e.g., `reception1`).
4. On the counter PC / reception phone, open the Vercel URL, tap **Install App** (or *Add to Home Screen* on iOS Safari), sign in **once** with `reception1`, and name the device (`Counter PC` / `Reception Mobile`).

## 7. Security Rules, Indexes, and Deployment Order

The app depends on `firestore.rules` and the composite index in
`firestore.indexes.json` (used so reception staff can query only their own
outflow entries). When shipping a change that touches rules or indexes:

1. Deploy the Firestore indexes first and wait until the new index shows as
   enabled in the Firebase console.
2. Deploy the updated web client.
3. Publish the updated `firestore.rules` last.

This order keeps the old client working against the old rules until the new
client is live, and the new client also works against the old rules during
the short window before the new rules are published. Do not publish new
rules while staff are still running a cached old client, because old
clients write audit records with random IDs and the new rules will reject
their sale edits and deletes. Ask staff to refresh the app after deployment.

## 8. Passwords and Account Recovery

- New owner and staff passwords must be at least 8 characters. Existing
  shorter passwords keep working until changed.
- Any signed-in user can change their own password from the key icon in the
  top bar. The current password is required for reauthentication.
- There is no in-app Admin reset for a staff password. This is a Firebase
  Spark and client-only limitation: resetting another user's password needs
  a trusted backend or the Firebase console. If a staff member forgets
  their password, the project owner can set a new one in Firebase Console
  under Authentication, Users, or deactivate the old account in the app and
  create a fresh staff login.
- If the owner forgets the Admin password, recovery is through the Firebase
  console with the Google account that owns the Firebase project. Keep that
  Google account secured, because project owner access can change data and
  security rules directly.
- There is no email password-reset flow, because staff sign in with
  usernames mapped to internal addresses, not real email inboxes.

## 9. Wage Visibility and Device Records

- Admin sees all expenses, purchases, maintenance, and wages. Reception
  staff see only their own non-wage outflow entries. Wage entries are
  Admin-only to read, including wages reception recorded themselves,
  though reception can still record a wage for Admin. Only Admin can
  delete outflow entries.
- Firestore rules tests: run `npm run test:rules` with Java 21 or newer
  and firebase-tools on PATH. If the emulator returns 503 "Network closed
  for unknown reason" on its admin endpoints, the emulator internal
  channel is failing on IPv4-mapped IPv6 sockets. Force IPv4 with
  `JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npm run test:rules`.
- Each device record belongs to one user. On a shared counter browser, each
  staff member gets their own device record with the same device name.
  Revoking one record signs out that user on that browser, not every user.

## 10. Backup Routine

- Admin tab **Backup** downloads one JSON file with sales, outflows, audit
  logs, services, devices, and staff profiles. Passwords are never in the
  file, they live only in Firebase Auth.
- Download a backup at least weekly, and before any big change. Keep copies
  in two places, for example the shop computer plus a personal drive or USB.
  A backup that only exists on the same device is not a backup.
- Sales and outflows export the latest 1500 records and audit logs the
  latest 500, the same limits as the app queries. If a collection hits its
  limit, the Backup tab warns after export and the JSON itself carries
  `possiblyTruncated` flags, so a partial backup is never mistaken for a
  full one. For older history, also keep monthly CSV exports from Sales
  Logs and Other Logs with a small date range.
- Restore is not one-click. The security rules rightly reject bulk writes
  that do not look like real counter activity, so restoring means a
  developer re-importing the JSON with the Firebase Admin SDK or console
  access, then staff signing in again. Treat the backup as insurance and
  an audit copy, not as an undo button.

## 11. Firebase App Check (Active, Monitoring Mode)

App Check is activated for the production app with a reCAPTCHA Enterprise
score-based site key. The key is registered for the ND-Sales web app in
the Firebase project, restricted to the production domain, and set as
`VITE_FIREBASE_APP_CHECK_SITE_KEY` in Vercel. The client uses
`ReCaptchaEnterpriseProvider` in `src/lib/firebase.ts`, wrapped so App
Check can never block the counter app from loading. The site key is
public by design, it is not a secret.

Enforcement is intentionally OFF. The app sends attestation tokens and
Firebase records metrics, but no request is rejected for a missing or
invalid token yet. Do not enforce until the metrics prove real devices
are flowing:

1. Wait at least 7 days of normal shop use after activation, and make
   sure every counter device has opened the refreshed app and signed in.
2. Firebase Console, Build, App Check, open the metrics for Firestore
   and Authentication. Confirm the large majority of requests from real
   devices show as verified, and investigate any unverified traffic
   before enforcing. Old cached clients that never refreshed will show
   as unverified, ask staff to refresh first.
3. Enable enforcement for one service at a time, during shop-closed
   hours, starting with Firestore. Watch the next full shop day for
   staff sign-in or sale entry failures before enforcing the next
   service, Authentication.
4. If staff get locked out after enforcing, turn enforcement back off
   for that service in the same console screen. That takes effect
   without an app redeploy.

Enforcing too early can lock out staff devices whose tokens are not yet
flowing, which is why monitoring comes first.

## 12. Security Headers

`vercel.json` ships a Content-Security-Policy plus `nosniff`, referrer,
frame, and permissions headers. The policy allows the Firebase Auth and
Firestore endpoints, Google Fonts, and reCAPTCHA for App Check, and keeps
`microphone=(self)` so voice entry keeps working. If you add a new external
service, update the CSP in the same change and test sign-in, sale entry,
and voice entry before deploying.
