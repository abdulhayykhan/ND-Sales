import type { SaleEntry } from '../types';
// Local copies keep this module importable by the Node test runner
// without a bundler. Keep in sync with format.ts.
function startOfDayMs(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
  });
}

export interface TrendBucket {
  label: string;
  cash: number;
  online: number;
  total: number;
}

export interface PeakHourBucket {
  hour: string;
  orders: number;
  revenue: number;
}

function hourLabel(h: number): string {
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}${ampm}`;
}

/** Hourly buckets for a single day, all 24 hours so nothing is dropped. */
export function buildHourlyTrend(sales: SaleEntry[]): TrendBucket[] {
  const buckets: TrendBucket[] = Array.from({ length: 24 }, (_, h) => ({
    label: hourLabel(h),
    cash: 0,
    online: 0,
    total: 0,
  }));
  for (const s of sales) {
    const bucket = buckets[new Date(s.createdAt).getHours()];
    if (s.paymentMode === 'cash') bucket.cash += s.finalPrice;
    else bucket.online += s.finalPrice;
    bucket.total += s.finalPrice;
  }
  return buckets;
}

/**
 * Daily buckets for a range, including zero-sales days. Skipping empty
 * days would compress the time axis and distort the trend. The range is
 * capped at 366 buckets so a huge custom range cannot hang the chart.
 */
export function buildDailyTrend(
  sales: SaleEntry[],
  startMs: number,
  endMs: number
): TrendBucket[] {
  const startDay = startOfDayMs(new Date(startMs));
  const endDay = startOfDayMs(new Date(endMs));
  const dayMs = 24 * 60 * 60 * 1000;
  const dayCount = Math.min(
    366,
    Math.max(1, Math.round((endDay - startDay) / dayMs) + 1)
  );

  const buckets: TrendBucket[] = [];
  const indexByDay = new Map<number, number>();
  for (let i = 0; i < dayCount; i++) {
    const ts = startDay + i * dayMs;
    indexByDay.set(ts, i);
    buckets.push({ label: formatShortDate(ts), cash: 0, online: 0, total: 0 });
  }

  for (const s of sales) {
    const day = startOfDayMs(new Date(s.createdAt));
    const idx = indexByDay.get(day);
    if (idx === undefined) continue;
    const bucket = buckets[idx];
    if (s.paymentMode === 'cash') bucket.cash += s.finalPrice;
    else bucket.online += s.finalPrice;
    bucket.total += s.finalPrice;
  }
  return buckets;
}

/** Order volume for every hour of the day, midnight to 11 PM. */
export function buildPeakHours(sales: SaleEntry[]): PeakHourBucket[] {
  const buckets: PeakHourBucket[] = Array.from({ length: 24 }, (_, h) => ({
    hour: hourLabel(h),
    orders: 0,
    revenue: 0,
  }));
  for (const s of sales) {
    const bucket = buckets[new Date(s.createdAt).getHours()];
    bucket.orders += 1;
    bucket.revenue += s.finalPrice;
  }
  return buckets;
}
