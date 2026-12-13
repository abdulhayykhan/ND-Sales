import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

let env;
const SALE_CREATED = Timestamp.fromMillis(1765000000000);

function saleData(overrides = {}) {
  return {
    serviceName: 'Photocopy (A4)',
    serviceId: 'photocopy-a4',
    category: 'Black & White / Photocopy',
    isCustom: false,
    qty: 10,
    unitPrice: 10,
    calculatedPrice: 100,
    finalPrice: 100,
    discountAmount: 0,
    paymentMode: 'cash',
    note: '',
    deviceId: 'dev-reception',
    deviceName: 'Counter PC',
    userId: 'reception1',
    username: 'reception1',
    createdAt: SALE_CREATED,
    updatedAt: null,
    updatedBy: null,
    version: 1,
    ...overrides,
  };
}

function snapshot(sale) {
  return {
    serviceName: sale.serviceName,
    category: sale.category,
    isCustom: sale.isCustom,
    qty: sale.qty,
    unitPrice: sale.unitPrice,
    calculatedPrice: sale.calculatedPrice,
    finalPrice: sale.finalPrice,
    discountAmount: sale.discountAmount,
    paymentMode: sale.paymentMode,
    note: sale.note,
    deviceName: sale.deviceName,
    username: sale.username,
    createdAt: sale.createdAt,
  };
}

function auditData(action, beforeSale, afterSale, overrides = {}) {
  return {
    action,
    saleId: 'sale1',
    version: 2,
    actorUserId: 'reception1',
    actorUsername: 'reception1',
    actorRole: 'reception',
    actorDeviceId: 'dev-reception',
    actorDeviceName: 'Counter PC',
    before: snapshot(beforeSale),
    after: afterSale ? snapshot(afterSale) : null,
    changedFields: action === 'delete' ? ['deleted'] : ['finalPrice', 'discountAmount'],
    createdAt: serverTimestamp(),
    ...overrides,
  };
}

async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const ts = Timestamp.fromMillis(1765000000000);
    await setDoc(doc(db, 'meta', 'bootstrap'), { initialized: true });
    await setDoc(doc(db, 'users', 'admin1'), {
      uid: 'admin1', username: 'admin', displayName: 'Owner',
      role: 'admin', active: true, createdAt: ts,
    });
    await setDoc(doc(db, 'users', 'reception1'), {
      uid: 'reception1', username: 'reception1', displayName: 'Reception',
      role: 'reception', active: true, createdAt: ts,
    });
    await setDoc(doc(db, 'devices', 'dev-admin'), {
      name: 'Owner Phone', userId: 'admin1', username: 'admin', role: 'admin',
      platform: 'Android', browser: 'Chrome', deviceType: 'mobile',
      status: 'active', createdAt: ts, lastActiveAt: ts,
    });
    await setDoc(doc(db, 'devices', 'dev-reception'), {
      name: 'Counter PC', userId: 'reception1', username: 'reception1',
      role: 'reception', platform: 'Windows', browser: 'Chrome',
      deviceType: 'desktop', status: 'active', createdAt: ts, lastActiveAt: ts,
    });
    await setDoc(doc(db, 'sales', 'sale1'), saleData());
    await setDoc(doc(db, 'outflows', 'wage-admin'), {
      type: 'wage', label: 'Helper', amount: 5000, deviceId: 'dev-admin',
      deviceName: 'Owner Phone', userId: 'admin1', username: 'admin', createdAt: ts,
    });
    await setDoc(doc(db, 'outflows', 'wage-own'), {
      type: 'wage', label: 'Helper', amount: 1000, deviceId: 'dev-reception',
      deviceName: 'Counter PC', userId: 'reception1', username: 'reception1',
      createdAt: ts,
    });
    await setDoc(doc(db, 'outflows', 'expense-own'), {
      type: 'expense', label: 'Chai', amount: 200, deviceId: 'dev-reception',
      deviceName: 'Counter PC', userId: 'reception1', username: 'reception1',
      createdAt: ts,
    });
  });
}

before(async () => {
  const hostPort = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-nd-sales',
    // Rules are loaded by the emulator itself from firestore.rules via
    // firebase.json when running through `firebase emulators:exec`.
    firestore: {
      host: hostPort[0],
      port: Number(hostPort[1]),
    },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  await seed();
});

after(async () => {
  await env?.cleanup();
});

const reception = () => env.authenticatedContext('reception1').firestore();
const admin = () => env.authenticatedContext('admin1').firestore();

test('valid sale create succeeds, spoofed identity and bad arithmetic fail', async () => {
  const db = reception();
  await assertSucceeds(setDoc(doc(db, 'sales', 'sale-new'), saleData({
    createdAt: serverTimestamp(),
  })));
  await assertFails(setDoc(doc(db, 'sales', 'sale-spoof'), saleData({
    username: 'admin', createdAt: serverTimestamp(),
  })));
  await assertFails(setDoc(doc(db, 'sales', 'sale-math'), saleData({
    finalPrice: 40, discountAmount: 0, createdAt: serverTimestamp(),
  })));
  await assertFails(setDoc(doc(db, 'sales', 'sale-device'), saleData({
    deviceId: 'dev-admin', deviceName: 'Owner Phone',
    createdAt: serverTimestamp(),
  })));
});

test('sale edit without audit record is rejected', async () => {
  const db = reception();
  await assertFails(updateDoc(doc(db, 'sales', 'sale1'), {
    finalPrice: 90, discountAmount: 10, version: 2,
    updatedAt: serverTimestamp(), updatedBy: 'reception1',
  }));
});

test('sale edit with deterministic matching audit record succeeds', async () => {
  const db = reception();
  const beforeSale = saleData();
  const afterSale = saleData({ finalPrice: 90, discountAmount: 10, version: 2 });
  const batch = writeBatch(db);
  batch.update(doc(db, 'sales', 'sale1'), {
    finalPrice: 90, discountAmount: 10, version: 2,
    updatedAt: serverTimestamp(), updatedBy: 'reception1',
  });
  batch.set(doc(db, 'auditLogs', 'sale1__v2'), auditData('edit', beforeSale, afterSale));
  await assertSucceeds(batch.commit());
});

test('standalone forged audit record is rejected', async () => {
  const db = reception();
  const beforeSale = saleData();
  const afterSale = saleData({ finalPrice: 90, discountAmount: 10, version: 2 });
  await assertFails(setDoc(
    doc(db, 'auditLogs', 'sale1__v2'),
    auditData('edit', beforeSale, afterSale)
  ));
});

test('sale delete without audit is rejected, with audit succeeds', async () => {
  const db = reception();
  await assertFails(deleteDoc(doc(db, 'sales', 'sale1')));
  const batch = writeBatch(db);
  batch.delete(doc(db, 'sales', 'sale1'));
  batch.set(
    doc(db, 'auditLogs', 'sale1__delete'),
    auditData('delete', saleData(), null)
  );
  await assertSucceeds(batch.commit());
});

test('reception cannot read any wages, reads own non-wage outflows', async () => {
  const db = reception();
  // Even a wage reception recorded themselves is Admin-only to read.
  await assertFails(getDoc(doc(db, 'outflows', 'wage-own')));
  await assertFails(getDoc(doc(db, 'outflows', 'wage-admin')));
  await assertSucceeds(getDoc(doc(db, 'outflows', 'expense-own')));
  await assertFails(deleteDoc(doc(db, 'outflows', 'expense-own')));
  // The reception list query filters by owner and readable types, which
  // the rules can prove. Without the type filter it must be rejected.
  const readable = query(
    collection(db, 'outflows'),
    where('userId', '==', 'reception1'),
    where('type', 'in', ['expense', 'purchase', 'maintenance']),
    orderBy('createdAt', 'desc')
  );
  const snap = await assertSucceeds(getDocs(readable));
  assert.equal(snap.docs.length, 1);
  assert.equal(snap.docs[0].id, 'expense-own');
  const unfiltered = query(
    collection(db, 'outflows'),
    where('userId', '==', 'reception1'),
    orderBy('createdAt', 'desc')
  );
  await assertFails(getDocs(unfiltered));
  await assertSucceeds(getDoc(doc(admin(), 'outflows', 'wage-admin')));
  await assertSucceeds(deleteDoc(doc(admin(), 'outflows', 'wage-admin')));
});

test('device records cannot be read or hijacked by another user', async () => {
  const db = reception();
  await assertFails(getDoc(doc(db, 'devices', 'dev-admin')));
  await assertFails(updateDoc(doc(db, 'devices', 'dev-admin'), {
    name: 'Hijacked', userId: 'reception1',
  }));
  await assertSucceeds(updateDoc(doc(db, 'devices', 'dev-reception'), {
    lastActiveAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(db, 'devices', 'dev-reception'), {
    status: 'revoked',
  }));
});

test('admin cannot demote or deactivate self, reception cannot change roles', async () => {
  await assertFails(updateDoc(doc(admin(), 'users', 'admin1'), { role: 'reception' }));
  await assertFails(updateDoc(doc(admin(), 'users', 'admin1'), { active: false }));
  await assertFails(updateDoc(doc(reception(), 'users', 'reception1'), { role: 'admin' }));
});

test('audit logs are admin-readable only and immutable', async () => {
  const db = reception();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'sales', 'sale1'));
  batch.set(doc(db, 'auditLogs', 'sale1__delete'), auditData('delete', saleData(), null));
  await assertSucceeds(batch.commit());
  await assertFails(getDoc(doc(db, 'auditLogs', 'sale1__delete')));
  await assertSucceeds(getDoc(doc(admin(), 'auditLogs', 'sale1__delete')));
  await assertFails(deleteDoc(doc(admin(), 'auditLogs', 'sale1__delete')));
  assert.ok(true);
});
