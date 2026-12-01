import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { DEFAULT_SERVICES } from '../data/defaultServices';
import {
  AppUser,
  AuditActor,
  AuditLogEntry,
  DeviceRecord,
  DeviceStatus,
  OutflowEntry,
  OutflowType,
  SaleDraft,
  SaleEntry,
  SaleSnapshot,
  ServiceItem,
  UserRole,
} from '../types';
import { detectDeviceMetadata } from './device';
import { auth, db, getSecondaryAuth, usernameToEmail } from './firebase';

function requireDb() {
  if (!db) {
    throw new Error('Firebase Firestore is not initialized.');
  }
  return db;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function checkBootstrapInitialized(): Promise<boolean> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'meta', 'bootstrap'));
  return snap.exists();
}

export async function bootstrapFirstAdmin(params: {
  username: string;
  displayName: string;
  password: string;
}): Promise<AppUser> {
  if (!auth) throw new Error('Firebase Auth is not initialized.');
  const firestore = requireDb();

  const cleanUsername = params.username.trim().toLowerCase().replace(/\s+/g, '');
  const email = usernameToEmail(cleanUsername);
  const cred = await createUserWithEmailAndPassword(auth, email, params.password);

  const userProfile: AppUser = {
    uid: cred.user.uid,
    username: cleanUsername,
    displayName: params.displayName.trim() || cleanUsername,
    role: 'admin',
    active: true,
    createdAt: Date.now(),
  };

  const batch = writeBatch(firestore);
  batch.set(doc(firestore, 'users', cred.user.uid), {
    ...userProfile,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(firestore, 'meta', 'bootstrap'), {
    initialized: true,
    createdBy: cred.user.uid,
    createdAt: serverTimestamp(),
  });
  await batch.commit();

  await seedDefaultServicesIfEmpty();
  return userProfile;
}

export async function seedDefaultServicesIfEmpty(): Promise<number> {
  const firestore = requireDb();
  const existing = await getDocs(query(collection(firestore, 'services'), limit(1)));
  if (!existing.empty) return 0;

  const batch = writeBatch(firestore);
  for (const srv of DEFAULT_SERVICES) {
    batch.set(doc(firestore, 'services', srv.id), srv);
  }
  await batch.commit();
  return DEFAULT_SERVICES.length;
}

export async function fetchUserProfile(uid: string): Promise<AppUser | null> {
  const firestore = requireDb();
  const ref = doc(firestore, 'users', uid);
  let snap;
  try {
    snap = await getDoc(ref);
    if (!snap.exists()) {
      snap = await getDocFromServer(ref);
    }
  } catch {
    await new Promise((r) => setTimeout(r, 600));
    snap = await getDocFromServer(ref);
  }
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    uid: snap.id,
    username: String(data.username || 'staff'),
    displayName: String(data.displayName || data.username || 'Staff'),
    role: data.role === 'admin' ? 'admin' : 'reception',
    active: data.active !== false,
    createdAt: toMillis(data.createdAt),
  };
}

export async function registerOrUpdateDevice(params: {
  deviceId: string;
  name: string;
  userId: string;
  username: string;
  role: UserRole;
}): Promise<DeviceRecord> {
  const firestore = requireDb();
  const ref = doc(firestore, 'devices', params.deviceId);
  const existingSnap = await getDoc(ref);
  const meta = detectDeviceMetadata();

  if (existingSnap.exists()) {
    const existing = existingSnap.data();
    if (existing.status === 'revoked') {
      throw new Error('This device has been revoked by Admin.');
    }
    const updatedName = params.name.trim() || String(existing.name || 'Device');
    await updateDoc(ref, {
      name: updatedName,
      userId: params.userId,
      username: params.username,
      role: params.role,
      platform: meta.platform,
      browser: meta.browser,
      deviceType: meta.deviceType,
      status: 'active',
      lastActiveAt: serverTimestamp(),
    });
    return {
      id: params.deviceId,
      name: updatedName,
      userId: params.userId,
      username: params.username,
      role: params.role,
      platform: meta.platform,
      browser: meta.browser,
      deviceType: meta.deviceType,
      status: 'active',
      createdAt: toMillis(existing.createdAt),
      lastActiveAt: Date.now(),
    };
  }

  const record = {
    name: params.name.trim(),
    userId: params.userId,
    username: params.username,
    role: params.role,
    platform: meta.platform,
    browser: meta.browser,
    deviceType: meta.deviceType,
    status: 'active' as DeviceStatus,
    createdAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  };

  await setDoc(ref, record);
  return {
    id: params.deviceId,
    name: record.name,
    userId: record.userId,
    username: record.username,
    role: record.role,
    platform: record.platform,
    browser: record.browser,
    deviceType: record.deviceType,
    status: 'active',
    createdAt: Date.now(),
    lastActiveAt: Date.now(),
  };
}

export async function touchDeviceHeartbeat(deviceId: string): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'devices', deviceId), {
    lastActiveAt: serverTimestamp(),
  });
}

export function subscribeDeviceRecord(
  deviceId: string,
  onChange: (record: DeviceRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'devices', deviceId),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const d = snap.data({ serverTimestamps: 'estimate' });
      onChange({
        id: snap.id,
        name: String(d.name || 'Unnamed Device'),
        userId: String(d.userId || ''),
        username: String(d.username || ''),
        role: d.role === 'admin' ? 'admin' : 'reception',
        platform: String(d.platform || 'Unknown'),
        browser: String(d.browser || 'Browser'),
        deviceType: (d.deviceType as DeviceRecord['deviceType']) || 'desktop',
        status: d.status === 'revoked' ? 'revoked' : 'active',
        createdAt: toMillis(d.createdAt),
        lastActiveAt: toMillis(d.lastActiveAt),
      });
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllDevices(
  onChange: (devices: DeviceRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(collection(firestore, 'devices'), orderBy('lastActiveAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: DeviceRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data({ serverTimestamps: 'estimate' });
        return {
          id: docSnap.id,
          name: String(d.name || 'Unnamed Device'),
          userId: String(d.userId || ''),
          username: String(d.username || ''),
          role: d.role === 'admin' ? 'admin' : 'reception',
          platform: String(d.platform || 'Unknown'),
          browser: String(d.browser || 'Browser'),
          deviceType: (d.deviceType as DeviceRecord['deviceType']) || 'desktop',
          status: d.status === 'revoked' ? 'revoked' : 'active',
          createdAt: toMillis(d.createdAt),
          lastActiveAt: toMillis(d.lastActiveAt),
        };
      });
      onChange(list);
    },
    (err) => onError?.(err)
  );
}

export async function updateDeviceStatus(
  deviceId: string,
  status: DeviceStatus
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'devices', deviceId), { status });
}

export async function renameDevice(deviceId: string, name: string): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'devices', deviceId), { name: name.trim() });
}

export function subscribeServices(
  onChange: (services: ServiceItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(collection(firestore, 'services'), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onChange([]);
        return;
      }
      const list: ServiceItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || ''),
          category: String(d.category || 'Custom'),
          unitPrice: Number(d.unitPrice || 0),
          isVariablePrice: Boolean(d.isVariablePrice),
          isEditableDefault: Boolean(d.isEditableDefault),
          unitLabel: d.unitLabel ? String(d.unitLabel) : undefined,
          aliases: Array.isArray(d.aliases) ? d.aliases.map(String) : [],
          active: d.active !== false,
          sortOrder: Number(d.sortOrder || 999),
        };
      });
      onChange(list);
    },
    (err) => onError?.(err)
  );
}

export async function upsertService(service: ServiceItem): Promise<void> {
  const firestore = requireDb();
  await setDoc(doc(firestore, 'services', service.id), {
    name: service.name.trim(),
    category: service.category,
    unitPrice: Number(service.unitPrice || 0),
    isVariablePrice: Boolean(service.isVariablePrice),
    isEditableDefault: Boolean(service.isEditableDefault),
    unitLabel: service.unitLabel || null,
    aliases: service.aliases || [],
    active: service.active,
    sortOrder: service.sortOrder,
  });
}

export async function deleteService(serviceId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'services', serviceId));
}

export function subscribeSalesRange(
  startMs: number,
  endMs: number,
  onChange: (sales: SaleEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'sales'),
    where('createdAt', '>=', Timestamp.fromMillis(startMs)),
    where('createdAt', '<=', Timestamp.fromMillis(endMs)),
    orderBy('createdAt', 'desc'),
    limit(1500)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: SaleEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data({ serverTimestamps: 'estimate' });
        return {
          id: docSnap.id,
          serviceName: String(d.serviceName || ''),
          serviceId: d.serviceId ? String(d.serviceId) : null,
          category: String(d.category || 'Custom'),
          isCustom: Boolean(d.isCustom),
          qty: Number(d.qty || 1),
          unitPrice: Number(d.unitPrice || 0),
          calculatedPrice: Number(d.calculatedPrice || 0),
          finalPrice: Number(d.finalPrice || 0),
          discountAmount: Number(d.discountAmount || 0),
          paymentMode: d.paymentMode === 'online' ? 'online' : 'cash',
          note: String(d.note || ''),
          deviceId: String(d.deviceId || ''),
          deviceName: String(d.deviceName || 'Unknown Device'),
          userId: String(d.userId || ''),
          username: String(d.username || 'staff'),
          createdAt: toMillis(d.createdAt),
          updatedAt: d.updatedAt ? toMillis(d.updatedAt) : null,
          updatedBy: d.updatedBy ? String(d.updatedBy) : null,
        };
      });
      onChange(list);
    },
    (err) => onError?.(err)
  );
}

export async function createSaleEntry(
  draft: SaleDraft,
  context: {
    deviceId: string;
    deviceName: string;
    userId: string;
    username: string;
  }
): Promise<string> {
  const firestore = requireDb();
  const ref = await addDoc(collection(firestore, 'sales'), {
    serviceName: draft.serviceName.trim(),
    serviceId: draft.serviceId,
    category: draft.category,
    isCustom: draft.isCustom,
    qty: Number(draft.qty),
    unitPrice: Number(draft.unitPrice),
    calculatedPrice: Number(draft.calculatedPrice),
    finalPrice: Number(draft.finalPrice),
    discountAmount: Number(draft.discountAmount),
    paymentMode: draft.paymentMode,
    note: draft.note.trim(),
    deviceId: context.deviceId,
    deviceName: context.deviceName,
    userId: context.userId,
    username: context.username,
    createdAt: serverTimestamp(),
    updatedAt: null,
    updatedBy: null,
  });
  void touchDeviceHeartbeat(context.deviceId).catch(() => {});
  return ref.id;
}

function toSaleSnapshot(s: SaleEntry): SaleSnapshot {
  return {
    serviceName: s.serviceName,
    category: s.category,
    isCustom: s.isCustom,
    qty: s.qty,
    unitPrice: s.unitPrice,
    calculatedPrice: s.calculatedPrice,
    finalPrice: s.finalPrice,
    discountAmount: s.discountAmount,
    paymentMode: s.paymentMode,
    note: s.note,
    deviceName: s.deviceName,
    username: s.username,
    createdAt: s.createdAt,
  };
}

export async function updateSaleEntry(
  originalSale: SaleEntry,
  updates: {
    serviceName: string;
    category: string;
    qty: number;
    unitPrice: number;
    calculatedPrice: number;
    finalPrice: number;
    discountAmount: number;
    paymentMode: 'cash' | 'online';
    note: string;
  },
  actor: AuditActor
): Promise<void> {
  const firestore = requireDb();
  const cleanUpdates = {
    ...updates,
    serviceName: updates.serviceName.trim(),
    note: updates.note.trim(),
  };

  const before = toSaleSnapshot(originalSale);
  const after: SaleSnapshot = {
    ...before,
    ...cleanUpdates,
  };

  const trackedKeys: (keyof typeof cleanUpdates)[] = [
    'serviceName',
    'category',
    'qty',
    'unitPrice',
    'calculatedPrice',
    'finalPrice',
    'discountAmount',
    'paymentMode',
    'note',
  ];
  const changedFields = trackedKeys.filter((k) => before[k] !== after[k]);

  const batch = writeBatch(firestore);
  batch.update(doc(firestore, 'sales', originalSale.id), {
    ...cleanUpdates,
    updatedAt: serverTimestamp(),
    updatedBy: actor.username,
  });
  batch.set(doc(collection(firestore, 'auditLogs')), {
    action: 'edit',
    saleId: originalSale.id,
    actorUserId: actor.userId,
    actorUsername: actor.username,
    actorRole: actor.role,
    actorDeviceId: actor.deviceId,
    actorDeviceName: actor.deviceName,
    before,
    after,
    changedFields,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function deleteSaleEntry(
  originalSale: SaleEntry,
  actor: AuditActor
): Promise<void> {
  const firestore = requireDb();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'sales', originalSale.id));
  batch.set(doc(collection(firestore, 'auditLogs')), {
    action: 'delete',
    saleId: originalSale.id,
    actorUserId: actor.userId,
    actorUsername: actor.username,
    actorRole: actor.role,
    actorDeviceId: actor.deviceId,
    actorDeviceName: actor.deviceName,
    before: toSaleSnapshot(originalSale),
    after: null,
    changedFields: ['deleted'],
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

export function subscribeAuditLogsRange(
  startMs: number,
  endMs: number,
  onChange: (logs: AuditLogEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'auditLogs'),
    where('createdAt', '>=', Timestamp.fromMillis(startMs)),
    where('createdAt', '<=', Timestamp.fromMillis(endMs)),
    orderBy('createdAt', 'desc'),
    limit(500)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: AuditLogEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data({ serverTimestamps: 'estimate' });
        const b = (d.before || {}) as Record<string, unknown>;
        const a = d.after as Record<string, unknown> | null;
        const mapSnapshot = (raw: Record<string, unknown>): SaleSnapshot => ({
          serviceName: String(raw.serviceName || ''),
          category: String(raw.category || 'Custom'),
          isCustom: Boolean(raw.isCustom),
          qty: Number(raw.qty || 1),
          unitPrice: Number(raw.unitPrice || 0),
          calculatedPrice: Number(raw.calculatedPrice || 0),
          finalPrice: Number(raw.finalPrice || 0),
          discountAmount: Number(raw.discountAmount || 0),
          paymentMode: raw.paymentMode === 'online' ? 'online' : 'cash',
          note: String(raw.note || ''),
          deviceName: String(raw.deviceName || 'Unknown Device'),
          username: String(raw.username || 'staff'),
          createdAt: toMillis(raw.createdAt),
        });

        return {
          id: docSnap.id,
          action: d.action === 'delete' ? 'delete' : 'edit',
          saleId: String(d.saleId || ''),
          actorUserId: String(d.actorUserId || ''),
          actorUsername: String(d.actorUsername || 'staff'),
          actorRole: d.actorRole === 'admin' ? 'admin' : 'reception',
          actorDeviceId: String(d.actorDeviceId || ''),
          actorDeviceName: String(d.actorDeviceName || 'Unknown Device'),
          before: mapSnapshot(b),
          after: a ? mapSnapshot(a) : null,
          changedFields: Array.isArray(d.changedFields)
            ? d.changedFields.map(String)
            : [],
          createdAt: toMillis(d.createdAt),
        };
      });
      onChange(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAllUsers(
  onChange: (users: AppUser[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(collection(firestore, 'users'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: AppUser[] = snap.docs.map((docSnap) => {
        const d = docSnap.data({ serverTimestamps: 'estimate' });
        return {
          uid: docSnap.id,
          username: String(d.username || ''),
          displayName: String(d.displayName || d.username || ''),
          role: d.role === 'admin' ? 'admin' : 'reception',
          active: d.active !== false,
          createdAt: toMillis(d.createdAt),
        };
      });
      onChange(list);
    },
    (err) => onError?.(err)
  );
}

export async function createStaffUser(params: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}): Promise<AppUser> {
  const firestore = requireDb();
  const cleanUsername = params.username.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error('Username must be at least 3 characters.');
  }
  const secondaryAuth = getSecondaryAuth();
  const email = usernameToEmail(cleanUsername);
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    email,
    params.password
  );

  const profile: AppUser = {
    uid: cred.user.uid,
    username: cleanUsername,
    displayName: params.displayName.trim() || cleanUsername,
    role: params.role,
    active: true,
    createdAt: Date.now(),
  };

  try {
    await setDoc(doc(firestore, 'users', cred.user.uid), {
      ...profile,
      createdAt: serverTimestamp(),
    });
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  return profile;
}

export async function updateUserActive(uid: string, active: boolean): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'users', uid), { active });
}

export async function updateUserRole(uid: string, role: UserRole): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'users', uid), { role });
}

export function subscribeOutflowsRange(
  startMs: number,
  endMs: number,
  onChange: (entries: OutflowEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'outflows'),
    where('createdAt', '>=', Timestamp.fromMillis(startMs)),
    where('createdAt', '<=', Timestamp.fromMillis(endMs)),
    orderBy('createdAt', 'desc'),
    limit(1500)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: OutflowEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data({ serverTimestamps: 'estimate' });
        const rawType = String(d.type || 'expense');
        const type: OutflowType =
          rawType === 'purchase' || rawType === 'maintenance' || rawType === 'wage'
            ? rawType
            : 'expense';
        return {
          id: docSnap.id,
          type,
          label: String(d.label || ''),
          amount: Number(d.amount || 0),
          deviceId: String(d.deviceId || ''),
          deviceName: String(d.deviceName || 'Unknown Device'),
          userId: String(d.userId || ''),
          username: String(d.username || 'staff'),
          createdAt: toMillis(d.createdAt),
        };
      });
      onChange(list);
    },
    (err) => onError?.(err)
  );
}

export async function createOutflowEntry(
  entry: {
    type: OutflowType;
    label: string;
    amount: number;
  },
  context: {
    deviceId: string;
    deviceName: string;
    userId: string;
    username: string;
  }
): Promise<string> {
  const firestore = requireDb();
  const ref = await addDoc(collection(firestore, 'outflows'), {
    type: entry.type,
    label: entry.label.trim(),
    amount: Number(entry.amount),
    deviceId: context.deviceId,
    deviceName: context.deviceName,
    userId: context.userId,
    username: context.username,
    createdAt: serverTimestamp(),
  });
  void touchDeviceHeartbeat(context.deviceId).catch(() => {});
  return ref.id;
}

export async function deleteOutflowEntry(entryId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'outflows', entryId));
}
