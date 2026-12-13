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
