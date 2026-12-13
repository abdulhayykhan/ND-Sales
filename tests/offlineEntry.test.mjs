import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleWrite } from '../src/lib/writeOutcome.ts';

// Faithful simulation of the counter form submit path without a real phone.
// Firestore write promises only resolve on server acknowledgement, so while
// offline the underlying write promise never settles. The forms await
// settleWrite(write), clear the form, and show a queued message. This test
// mirrors that exact sequence with a never-settling write and verifies the
// form completes, a second entry can follow immediately, and a fast online
// rules rejection still surfaces as an error. It does not prove real-device
// airplane-mode sync, persistent cache behavior, or PWA service worker
// behavior on a phone.

function mockFirestoreWrite(behavior) {
  if (behavior === 'offline-never-settles') return new Promise(() => {});
  if (behavior === 'rules-denied') {
    return Promise.reject(new Error('permission-denied'));
  }
  return Promise.resolve();
}

async function submitSaleForm(amount, behavior, online) {
  const state = { saving: true, message: '', formAmount: amount };
  try {
    const queued = await settleWrite(mockFirestoreWrite(behavior), {
      online,
      timeoutMs: 50,
    });
    state.formAmount = '';
    state.message = queued
      ? 'Sale queued offline, sync ho jayegi'
      : 'Sale saved';
  } catch (err) {
    state.message = err instanceof Error ? err.message : 'Save failed';
  } finally {
    state.saving = false;
  }
  return state;
}

test('offline sale form completes queued instead of hanging in Saving', async () => {
  const started = Date.now();
  const first = await submitSaleForm(500, 'offline-never-settles', false);
  assert.equal(first.saving, false);
  assert.equal(first.formAmount, '');
  assert.match(first.message, /queued offline/);
  assert.ok(Date.now() - started < 1000, 'form must not hang offline');
});

test('staff can enter a second sale immediately after a queued one', async () => {
  const first = await submitSaleForm(500, 'offline-never-settles', false);
  const second = await submitSaleForm(250, 'offline-never-settles', false);
  assert.match(first.message, /queued offline/);
  assert.match(second.message, /queued offline/);
  assert.equal(second.saving, false);
});

test('stalled online write also queues after the timeout', async () => {
  const state = await submitSaleForm(500, 'offline-never-settles', true);
  assert.match(state.message, /queued offline/);
  assert.equal(state.saving, false);
});

test('fast online rules rejection surfaces as an error, not queued', async () => {
  const state = await submitSaleForm(500, 'rules-denied', true);
  assert.equal(state.message, 'permission-denied');
  assert.equal(state.saving, false);
});
