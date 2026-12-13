import {
  Timestamp,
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
import {
  AUDIT_QUERY_LIMIT,
  OUTFLOWS_QUERY_LIMIT,
  SALES_QUERY_LIMIT,
  WriteOutcome,
  deleteAuditLogId,
  editAuditLogId,
  isPossiblyTruncated,
  settleWrite,
} from './writeOutcome';

export {
  AUDIT_QUERY_LIMIT,
  OUTFLOWS_QUERY_LIMIT,
  SALES_QUERY_LIMIT,
  deleteAuditLogId,
  editAuditLogId,
  isPossiblyTruncated,
  settleWrite,
};
export type { WriteOutcome };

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
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
    throw new Error('Username must be 3 to 32 characters: letters, numbers, dot, underscore, or hyphen.');
  }
  if (params.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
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
  // Store no creator identity here: this document is readable before
  // sign-in so the client can detect first-run setup.
  batch.set(doc(firestore, 'meta', 'bootstrap'), {
    initialized: true,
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
    if (existing.userId !== params.userId) {
      throw new Error('This device record belongs to another user.');
    }
    const updatedName = params.name.trim() || String(existing.name || 'Device');
    // Ownership fields never change. Rules only allow rename, metadata,
    // and heartbeat updates from the owning user.
    await updateDoc(ref, {
      name: updatedName,
      platform: meta.platform,
      browser: meta.browser,
      deviceType: meta.deviceType,
      lastActiveAt: serverTimestamp(),
    });
    return {
      id: params.deviceId,
      name: updatedName,
      userId: String(existing.userId),
      username: String(existing.username || params.username),
      role: existing.role === 'admin' ? 'admin' : 'reception',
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

export function subscribeOwnDevices(
  userId: string,
  onChange: (devices: DeviceRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'devices'),
    where('userId', '==', userId)
  );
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
      list.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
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
  onChange: (sales: SaleEntry[], possiblyTruncated: boolean) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'sales'),
    where('createdAt', '>=', Timestamp.fromMillis(startMs)),
    where('createdAt', '<=', Timestamp.fromMillis(endMs)),
    orderBy('createdAt', 'desc'),
    limit(SALES_QUERY_LIMIT)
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
          version: typeof d.version === 'number' ? d.version : 0,
        };
      });
      onChange(list, isPossiblyTruncated(list.length, SALES_QUERY_LIMIT));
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
): Promise<WriteOutcome> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'sales'));
  const write = setDoc(ref, {
    serviceName: draft.serviceName.trim(),
    serviceId: draft.serviceId,
    category: draft.category,
    isCustom: draft.isCustom,
    qty: Math.max(1, Math.floor(Number(draft.qty) || 1)),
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
    version: 1,
  });
  const queued = await settleWrite(write);
  void touchDeviceHeartbeat(context.deviceId).catch(() => {});
  return { id: ref.id, queued };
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

function toFirestoreSnapshot(s: SaleEntry) {
  const snap = toSaleSnapshot(s);
  return { ...snap, createdAt: Timestamp.fromMillis(s.createdAt) };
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
): Promise<WriteOutcome> {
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
  const nextVersion = (originalSale.version ?? 0) + 1;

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
    qty: Math.max(1, Math.floor(cleanUpdates.qty) || 1),
    updatedAt: serverTimestamp(),
    updatedBy: actor.username,
    version: nextVersion,
  });
  // Deterministic ID: Firestore rules reject this batch unless the audit
  // record mirrors the exact before and after sale documents.
  batch.set(doc(firestore, 'auditLogs', editAuditLogId(originalSale.id, nextVersion)), {
    action: 'edit',
    saleId: originalSale.id,
    version: nextVersion,
    actorUserId: actor.userId,
    actorUsername: actor.username,
    actorRole: actor.role,
    actorDeviceId: actor.deviceId,
    actorDeviceName: actor.deviceName,
    before: toFirestoreSnapshot(originalSale),
    after: {
      ...after,
      qty: Math.max(1, Math.floor(after.qty) || 1),
      createdAt: Timestamp.fromMillis(originalSale.createdAt),
    },
    changedFields: changedFields.length > 0 ? changedFields : ['note'],
    createdAt: serverTimestamp(),
  });

  const queued = await settleWrite(batch.commit());
  return { id: originalSale.id, queued };
}

export async function deleteSaleEntry(
  originalSale: SaleEntry,
  actor: AuditActor
): Promise<WriteOutcome> {
  const firestore = requireDb();
  const nextVersion = (originalSale.version ?? 0) + 1;
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'sales', originalSale.id));
  batch.set(doc(firestore, 'auditLogs', deleteAuditLogId(originalSale.id)), {
    action: 'delete',
    saleId: originalSale.id,
    version: nextVersion,
    actorUserId: actor.userId,
    actorUsername: actor.username,
    actorRole: actor.role,
    actorDeviceId: actor.deviceId,
    actorDeviceName: actor.deviceName,
    before: toFirestoreSnapshot(originalSale),
    after: null,
    changedFields: ['deleted'],
    createdAt: serverTimestamp(),
  });
  const queued = await settleWrite(batch.commit());
  return { id: originalSale.id, queued };
}

export function subscribeAuditLogsRange(
  startMs: number,
  endMs: number,
  onChange: (logs: AuditLogEntry[], possiblyTruncated: boolean) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'auditLogs'),
    where('createdAt', '>=', Timestamp.fromMillis(startMs)),
    where('createdAt', '<=', Timestamp.fromMillis(endMs)),
    orderBy('createdAt', 'desc'),
    limit(AUDIT_QUERY_LIMIT)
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
          version: typeof d.version === 'number' ? d.version : undefined,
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
      onChange(list, isPossiblyTruncated(list.length, AUDIT_QUERY_LIMIT));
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
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
    throw new Error('Username must be 3 to 32 characters: letters, numbers, dot, underscore, or hyphen.');
  }
  if (params.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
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
  onChange: (entries: OutflowEntry[], possiblyTruncated: boolean) => void,
  onError?: (err: Error) => void,
  ownerUserId?: string
): () => void {
  const firestore = requireDb();
  // Non-admin staff may only read their own non-wage outflows under the
  // security rules, so their query must filter by userId and by the
  // readable types for the rules to allow it. Wage entries are Admin-only
  // to read. This needs the composite index in firestore.indexes.json.
  const constraints = ownerUserId
    ? [
        where('userId', '==', ownerUserId),
        where('type', 'in', ['expense', 'purchase', 'maintenance']),
        where('createdAt', '>=', Timestamp.fromMillis(startMs)),
        where('createdAt', '<=', Timestamp.fromMillis(endMs)),
        orderBy('createdAt', 'desc'),
        limit(OUTFLOWS_QUERY_LIMIT),
      ]
    : [
        where('createdAt', '>=', Timestamp.fromMillis(startMs)),
        where('createdAt', '<=', Timestamp.fromMillis(endMs)),
        orderBy('createdAt', 'desc'),
        limit(OUTFLOWS_QUERY_LIMIT),
      ];
  const q = query(collection(firestore, 'outflows'), ...constraints);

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
      onChange(list, isPossiblyTruncated(list.length, OUTFLOWS_QUERY_LIMIT));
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
): Promise<WriteOutcome> {
  const firestore = requireDb();
  const ref = doc(collection(firestore, 'outflows'));
  const write = setDoc(ref, {
    type: entry.type,
    label: entry.label.trim(),
    amount: Number(entry.amount),
    deviceId: context.deviceId,
    deviceName: context.deviceName,
    userId: context.userId,
    username: context.username,
    createdAt: serverTimestamp(),
  });
  const queued = await settleWrite(write);
  void touchDeviceHeartbeat(context.deviceId).catch(() => {});
  return { id: ref.id, queued };
}

export async function deleteOutflowEntry(entryId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'outflows', entryId));
}

/**
 * Live profile listener so Admin deactivation or role changes take effect
 * in an already signed-in session instead of leaving a broken UI.
 */
export function subscribeUserProfile(
  uid: string,
  onChange: (profile: AppUser | null) => void,
  onError?: (err: Error) => void
): () => void {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const data = snap.data({ serverTimestamps: 'estimate' });
      onChange({
        uid: snap.id,
        username: String(data.username || 'staff'),
        displayName: String(data.displayName || data.username || 'Staff'),
        role: data.role === 'admin' ? 'admin' : 'reception',
        active: data.active !== false,
        createdAt: toMillis(data.createdAt),
      });
    },
    (err) => onError?.(err)
  );
}

export interface BackupExport {
  exportedAt: string;
  counts: Record<string, number>;
  possiblyTruncated: Record<string, boolean>;
  limits: Record<string, number>;
  data: Record<string, Record<string, unknown>[]>;
}

function backupValue(val: unknown): unknown {
  if (val instanceof Timestamp) return val.toMillis();
  if (Array.isArray(val)) return val.map(backupValue);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = backupValue(v);
    }
    return out;
  }
  return val;
}

/**
 * Admin full data export for backup. Sales, outflows, and audit logs use
 * the same query limits as the app, and the result flags any collection
 * that hit its limit so a partial backup is never mistaken for a full one.
 * User profiles contain no credentials; passwords live only in Firebase
 * Auth and are never exported.
 */
export async function fetchBackupExport(): Promise<BackupExport> {
  const firestore = requireDb();
  const specs: { name: string; limitCount: number | null; orderField: string }[] = [
    { name: 'sales', limitCount: SALES_QUERY_LIMIT, orderField: 'createdAt' },
    { name: 'outflows', limitCount: OUTFLOWS_QUERY_LIMIT, orderField: 'createdAt' },
    { name: 'auditLogs', limitCount: AUDIT_QUERY_LIMIT, orderField: 'createdAt' },
    // Services have no createdAt; ordering by it would exclude every doc.
    { name: 'services', limitCount: null, orderField: 'sortOrder' },
    { name: 'devices', limitCount: null, orderField: 'createdAt' },
    { name: 'users', limitCount: null, orderField: 'createdAt' },
  ];

  const data: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};
  const possiblyTruncated: Record<string, boolean> = {};
  const limits: Record<string, number> = {};

  for (const spec of specs) {
    const base = collection(firestore, spec.name);
    const q =
      spec.limitCount === null
        ? query(base, orderBy(spec.orderField, spec.orderField === 'sortOrder' ? 'asc' : 'desc'))
        : query(base, orderBy(spec.orderField, 'desc'), limit(spec.limitCount));
    const snap = await getDocs(q);
    data[spec.name] = snap.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(backupValue(docSnap.data()) as Record<string, unknown>),
    }));
    counts[spec.name] = snap.size;
    if (spec.limitCount !== null) {
      limits[spec.name] = spec.limitCount;
      possiblyTruncated[spec.name] = isPossiblyTruncated(
        snap.size,
        spec.limitCount
      );
    } else {
      possiblyTruncated[spec.name] = false;
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    counts,
    possiblyTruncated,
    limits,
    data,
  };
}
