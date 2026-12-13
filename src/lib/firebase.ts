import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { ReCaptchaEnterpriseProvider, initializeAppCheck } from 'firebase/app-check';
import {
  Auth,
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  setPersistence,
} from 'firebase/auth';
import {
  Firestore,
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

const appCheckSiteKey =
  import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim() || '';
const useEmulators = import.meta.env.VITE_FIREBASE_USE_EMULATORS === 'true';

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  const existing = getApps().find((a) => a.name === '[DEFAULT]');
  app = existing || initializeApp(firebaseConfig);

  // App Check uses a reCAPTCHA Enterprise site key and only activates
  // when that key is configured. Enforcement stays off in Firebase
  // until metrics show real counter devices as verified. See
  // FIREBASE_SETUP.md section 11 before enforcing.
  if (appCheckSiteKey && !existing && !useEmulators) {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // App Check must never block the counter app from loading.
    }
  }

  authInstance = getAuth(app);
  if (useEmulators) {
    connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
  }
  void setPersistence(authInstance, browserLocalPersistence).catch(() => {
    // Persistence falls back cleanly if browser blocks storage
  });

  if (existing) {
    dbInstance = getFirestore(app);
  } else if (useEmulators) {
    dbInstance = getFirestore(app);
    connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
  } else {
    try {
      dbInstance = initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      dbInstance = getFirestore(app);
    }
  }
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;

/**
 * Secondary auth instance lets an Admin create new staff accounts on the
 * Firebase Spark free tier without interrupting the current Admin session.
 */
export function getSecondaryAuth(): Auth {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured.');
  }
  const secondaryName = 'nd-sales-staff-creator';
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  if (useEmulators && !existing) {
    connectAuthEmulator(secondaryAuth, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
  }
  return secondaryAuth;
}

const INTERNAL_DOMAIN = 'ndsales.app';

export function usernameToEmail(input: string): string {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, '');
  if (!normalized) return '';
  if (normalized.includes('@')) return normalized;
  return `${normalized}@${INTERNAL_DOMAIN}`;
}

export function emailToUsername(email: string | null | undefined): string {
  if (!email) return 'staff';
  if (email.endsWith(`@${INTERNAL_DOMAIN}`)) {
    return email.slice(0, -(`@${INTERNAL_DOMAIN}`.length));
  }
  return email.split('@')[0] || email;
}
