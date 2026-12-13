import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  clearStoredDeviceName,
  getOrCreateDeviceIdForUser,
  getStoredDeviceName,
  rotateDeviceIdForUser,
  setStoredDeviceName,
} from '../lib/device';
import { auth, isFirebaseConfigured, usernameToEmail } from '../lib/firebase';
import {
  bootstrapFirstAdmin,
  checkBootstrapInitialized,
  fetchUserProfile,
  registerOrUpdateDevice,
  seedDefaultServicesIfEmpty,
  subscribeDeviceRecord,
  subscribeUserProfile,
  touchDeviceHeartbeat,
} from '../lib/salesService';
import { AppUser, DeviceRecord } from '../types';

interface AuthContextValue {
  isConfigured: boolean;
  loading: boolean;
  bootstrapNeeded: boolean;
  user: AppUser | null;
  deviceId: string;
  device: DeviceRecord | null;
  needsDeviceRegistration: boolean;
  authError: string | null;
  clearAuthError: () => void;
  login: (username: string, password: string) => Promise<void>;
  setupFirstOwner: (params: {
    username: string;
    displayName: string;
    password: string;
    deviceName: string;
  }) => Promise<void>;
  registerDevice: (deviceName: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [bootstrapNeeded, setBootstrapNeeded] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [device, setDevice] = useState<DeviceRecord | null>(null);
  const [needsDeviceRegistration, setNeedsDeviceRegistration] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [deviceId, setDeviceId] = useState('');
  const deviceIdRef = useRef<string>('');
  const deviceUnsubRef = useRef<(() => void) | null>(null);
  const profileUnsubRef = useRef<(() => void) | null>(null);
  const profileRef = useRef<AppUser | null>(null);
  const registeringRef = useRef(false);
  const bootstrappingRef = useRef(false);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const performSignOut = useCallback(async (reason?: string) => {
    if (deviceUnsubRef.current) {
      deviceUnsubRef.current();
      deviceUnsubRef.current = null;
    }
    if (profileUnsubRef.current) {
      profileUnsubRef.current();
      profileUnsubRef.current = null;
    }
    profileRef.current = null;
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setUser(null);
    setDevice(null);
    setNeedsDeviceRegistration(false);
    if (reason) setAuthError(reason);
  }, []);

  const attachDeviceListener = useCallback(
    (profile: AppUser) => {
      if (deviceUnsubRef.current) {
        deviceUnsubRef.current();
        deviceUnsubRef.current = null;
      }
      const devId = getOrCreateDeviceIdForUser(profile.uid);
      deviceIdRef.current = devId;
      setDeviceId(devId);
      deviceUnsubRef.current = subscribeDeviceRecord(
        devId,
        async (devRecord) => {
          if (!devRecord) {
            const cachedName = getStoredDeviceName();
            if (cachedName && !registeringRef.current) {
              registeringRef.current = true;
              try {
                const registered = await registerOrUpdateDevice({
                  deviceId: devId,
                  name: cachedName,
                  userId: profile.uid,
                  username: profile.username,
                  role: profile.role,
                });
                setDevice(registered);
                setNeedsDeviceRegistration(false);
              } catch {
                setNeedsDeviceRegistration(true);
              } finally {
                registeringRef.current = false;
              }
            } else {
              setDevice(null);
              setNeedsDeviceRegistration(true);
            }
            setLoading(false);
            return;
          }

          if (devRecord.status === 'revoked') {
            clearStoredDeviceName();
            await performSignOut('This device has been revoked by Admin.');
            setLoading(false);
            return;
          }

          if (devRecord.userId !== profile.uid) {
            // Legacy shared record owned by someone else. Device records
            // are per user now, so rotate to a fresh record for this user
            // instead of transferring ownership.
            rotateDeviceIdForUser(profile.uid);
            attachDeviceListener(profile);
            return;
          }

          setStoredDeviceName(devRecord.name);
          setDevice(devRecord);
          setNeedsDeviceRegistration(false);
          setLoading(false);
        },
        (err) => {
          setAuthError(`Device check error: ${err.message}`);
          setNeedsDeviceRegistration(true);
          setLoading(false);
        }
      );
    },
    [performSignOut]
  );

  // Live profile watch: deactivation signs the session out cleanly and
  // role changes update the workspace without a manual refresh.
  const attachProfileListener = useCallback(
    (initial: AppUser) => {
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }
      profileRef.current = initial;
      profileUnsubRef.current = subscribeUserProfile(
        initial.uid,
        (profile) => {
          if (!profile) {
            void performSignOut(
              'Account profile not found. Ask Admin to set up your user.'
            );
            return;
          }
          if (!profile.active) {
            void performSignOut('Your account has been deactivated by Admin.');
            return;
          }
          const prev = profileRef.current;
          profileRef.current = profile;
          setUser(profile);
          if (prev && prev.role !== profile.role) {
            attachDeviceListener(profile);
          }
        },
        () => {
          // A transient listener error keeps the current session; the
          // next sign-in re-verifies the profile from scratch.
        }
      );
    },
    [attachDeviceListener, performSignOut]
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (bootstrappingRef.current) {
        return;
      }

      if (deviceUnsubRef.current) {
        deviceUnsubRef.current();
        deviceUnsubRef.current = null;
      }
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }

      if (!fbUser) {
        setUser(null);
        setDevice(null);
        setNeedsDeviceRegistration(false);
        try {
          const initialized = await checkBootstrapInitialized();
          setBootstrapNeeded(!initialized);
        } catch {
          setBootstrapNeeded(false);
        }
        setLoading(false);
        return;
      }

      try {
        const profile = await fetchUserProfile(fbUser.uid);
        if (!profile) {
          await performSignOut('Account profile not found. Ask Admin to set up your user.');
          setLoading(false);
          return;
        }
        if (!profile.active) {
          await performSignOut('Your account has been deactivated by Admin.');
          setLoading(false);
          return;
        }

        setBootstrapNeeded(false);
        setUser(profile);
        attachProfileListener(profile);

        if (profile.role === 'admin') {
          void seedDefaultServicesIfEmpty().catch(() => {});
        }

        attachDeviceListener(profile);
      } catch (err) {
        await performSignOut(
          err instanceof Error ? err.message : 'Unable to verify user session.'
        );
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (deviceUnsubRef.current) {
        deviceUnsubRef.current();
      }
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
      }
    };
  }, [performSignOut, attachDeviceListener, attachProfileListener]);

  // Keep device lastActiveAt updated while app is open
  useEffect(() => {
    if (!user || !device || device.status !== 'active') return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void touchDeviceHeartbeat(device.id).catch(() => {});
      }
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [user, device]);

  const login = useCallback(async (username: string, password: string) => {
    if (!auth) throw new Error('Firebase is not configured.');
    setAuthError(null);
    const email = usernameToEmail(username);
    if (!email) throw new Error('Please enter a valid username.');
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const setupFirstOwner = useCallback(
    async (params: {
      username: string;
      displayName: string;
      password: string;
      deviceName: string;
    }) => {
      setAuthError(null);
      bootstrappingRef.current = true;
      try {
        setStoredDeviceName(params.deviceName);
        const profile = await bootstrapFirstAdmin({
          username: params.username,
          displayName: params.displayName,
          password: params.password,
        });
        deviceIdRef.current = getOrCreateDeviceIdForUser(profile.uid);
        setDeviceId(deviceIdRef.current);
        const regDevice = await registerOrUpdateDevice({
          deviceId: deviceIdRef.current,
          name: params.deviceName,
          userId: profile.uid,
          username: profile.username,
          role: profile.role,
        });
        setBootstrapNeeded(false);
        setUser(profile);
        attachProfileListener(profile);
        setDevice(regDevice);
        setNeedsDeviceRegistration(false);
        attachDeviceListener(profile);
      } finally {
        bootstrappingRef.current = false;
      }
    },
    [attachDeviceListener]
  );

  const registerDevice = useCallback(
    async (deviceName: string) => {
      if (!user) throw new Error('Not signed in.');
      const trimmed = deviceName.trim();
      if (!trimmed) throw new Error('Please enter a device name.');
      registeringRef.current = true;
      try {
        setStoredDeviceName(trimmed);
        const rec = await registerOrUpdateDevice({
          deviceId: deviceIdRef.current,
          name: trimmed,
          userId: user.uid,
          username: user.username,
          role: user.role,
        });
        setDevice(rec);
        setNeedsDeviceRegistration(false);
      } finally {
        registeringRef.current = false;
      }
    },
    [user]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!auth?.currentUser?.email) throw new Error('Not signed in.');
      if (newPassword.length < 8) {
        throw new Error('New password must be at least 8 characters.');
      }
      const credential = EmailAuthProvider.credential(
        auth.currentUser.email,
        currentPassword
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
    },
    []
  );

  const logout = useCallback(async () => {
    await performSignOut();
  }, [performSignOut]);

  return (
    <AuthContext.Provider
      value={{
        isConfigured: isFirebaseConfigured,
        loading,
        bootstrapNeeded,
        user,
        deviceId,
        device,
        needsDeviceRegistration,
        authError,
        clearAuthError,
        login,
        setupFirstOwner,
        registerDevice,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
