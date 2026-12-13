import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUDIT_QUERY_LIMIT,
  SALES_QUERY_LIMIT,
  deleteAuditLogId,
  editAuditLogId,
  isPossiblyTruncated,
  settleWrite,
} from '../src/lib/writeOutcome.ts';

test('deterministic audit ids match the Firestore rules scheme', () => {
  assert.equal(editAuditLogId('abc123', 2), 'abc123__v2');
  assert.equal(editAuditLogId('abc123', 1), 'abc123__v1');
  assert.equal(deleteAuditLogId('abc123'), 'abc123__delete');
});

test('truncation detection triggers exactly at the query limit', () => {
  assert.equal(isPossiblyTruncated(SALES_QUERY_LIMIT - 1, SALES_QUERY_LIMIT), false);
  assert.equal(isPossiblyTruncated(SALES_QUERY_LIMIT, SALES_QUERY_LIMIT), true);
  assert.equal(isPossiblyTruncated(AUDIT_QUERY_LIMIT, AUDIT_QUERY_LIMIT), true);
  assert.equal(isPossiblyTruncated(0, AUDIT_QUERY_LIMIT), false);
});

test('settleWrite reports synced for a fast online write', async () => {
  const queued = await settleWrite(Promise.resolve(), { online: true, timeoutMs: 1000 });
  assert.equal(queued, false);
});

test('settleWrite reports queued immediately when offline', async () => {
  const never = new Promise(() => {});
  const queued = await settleWrite(never, { online: false });
  assert.equal(queued, true);
});

test('settleWrite reports queued when an online write stalls', async () => {
  const never = new Promise(() => {});
  const queued = await settleWrite(never, { online: true, timeoutMs: 20 });
  assert.equal(queued, true);
});

test('settleWrite surfaces a fast online rejection', async () => {
  await assert.rejects(
    settleWrite(Promise.reject(new Error('permission-denied')), {
      online: true,
      timeoutMs: 1000,
    }),
    /permission-denied/
  );
});
