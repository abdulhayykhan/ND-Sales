import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildDailyTrend,
  buildHourlyTrend,
  buildPeakHours,
} from '../src/lib/analytics.ts';

const sale = (createdAt, finalPrice, paymentMode = 'cash') => ({
  createdAt,
  finalPrice,
  paymentMode,
});

test('daily trend includes zero-sales days in range order', () => {
  const day = (d, h = 12) => new Date(2026, 11, d, h).getTime();
  const sales = [sale(day(1), 500), sale(day(3), 300, 'online')];
  const trend = buildDailyTrend(sales, day(1, 0), day(4, 23));
  assert.equal(trend.length, 4);
  assert.deepEqual(
    trend.map((b) => b.total),
    [500, 0, 300, 0]
  );
  assert.equal(trend[0].cash, 500);
  assert.equal(trend[2].online, 300);
});

test('daily trend with no sales still returns every day as zero', () => {
  const start = new Date(2026, 11, 1).getTime();
  const end = new Date(2026, 11, 7, 23).getTime();
  const trend = buildDailyTrend([], start, end);
  assert.equal(trend.length, 7);
  assert.ok(trend.every((b) => b.total === 0));
});

test('hourly trend covers all 24 hours including early morning sales', () => {
  const sales = [
    sale(new Date(2026, 11, 1, 2).getTime(), 200),
    sale(new Date(2026, 11, 1, 23).getTime(), 400, 'online'),
  ];
  const trend = buildHourlyTrend(sales);
  assert.equal(trend.length, 24);
  assert.equal(trend[2].total, 200);
  assert.equal(trend[23].online, 400);
  assert.equal(trend[0].label, '12AM');
  assert.equal(trend[12].label, '12PM');
});

test('peak hours counts sales outside shop hours instead of dropping them', () => {
  const sales = [
    sale(new Date(2026, 11, 1, 1).getTime(), 100),
    sale(new Date(2026, 11, 1, 8).getTime(), 100),
    sale(new Date(2026, 11, 1, 8).getTime(), 150),
    sale(new Date(2026, 11, 1, 23).getTime(), 100),
  ];
  const peak = buildPeakHours(sales);
  assert.equal(peak.length, 24);
  assert.equal(peak[1].orders, 1);
  assert.equal(peak[8].orders, 2);
  assert.equal(peak[8].revenue, 250);
  assert.equal(peak[23].orders, 1);
  assert.equal(
    peak.reduce((sum, b) => sum + b.orders, 0),
    sales.length
  );
});
