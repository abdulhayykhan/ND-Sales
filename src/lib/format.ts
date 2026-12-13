import type { SaleEntry } from '../types';

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe < 0) {
    return `-Rs. ${Math.abs(safe).toLocaleString('en-PK')}`;
  }
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-PK', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function startOfDayMs(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function endOfDayMs(date: Date): number {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'thisMonth' | 'custom';

export function getPresetRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): { startMs: number; endMs: number } {
  const now = new Date();
  if (preset === 'today') {
    return { startMs: startOfDayMs(now), endMs: endOfDayMs(now) };
  }
  if (preset === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { startMs: startOfDayMs(y), endMs: endOfDayMs(y) };
  }
  if (preset === '7d') {
    const s = new Date(now);
    s.setDate(s.getDate() - 6);
    return { startMs: startOfDayMs(s), endMs: endOfDayMs(now) };
  }
  if (preset === '30d') {
    const s = new Date(now);
    s.setDate(s.getDate() - 29);
    return { startMs: startOfDayMs(s), endMs: endOfDayMs(now) };
  }
  if (preset === 'thisMonth') {
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startMs: startOfDayMs(s), endMs: endOfDayMs(now) };
  }

  const parsedStart = customStart ? new Date(`${customStart}T00:00:00`) : now;
  const parsedEnd = customEnd ? new Date(`${customEnd}T23:59:59`) : now;
  const startMs = Number.isNaN(parsedStart.getTime())
    ? startOfDayMs(now)
    : startOfDayMs(parsedStart);
  const endMs = Number.isNaN(parsedEnd.getTime())
    ? endOfDayMs(now)
    : endOfDayMs(parsedEnd);
  return startMs <= endMs ? { startMs, endMs } : { startMs: endMs, endMs: startMs };
}

/**
 * Escape one CSV cell. String cells that a spreadsheet could interpret as
 * a formula (leading =, +, -, @, tab, or carriage return, optionally after
 * spaces) are prefixed with a single quote so they open as plain text.
 * Numeric cells are left untouched so amounts stay numeric.
 */
export function csvEscape(val: string | number | boolean): string {
  let str = String(val ?? '');
  if (typeof val === 'string' && /^\s*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(rows: (string | number | boolean)[][]): string {
  return rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
}

export function exportSalesToCSV(sales: SaleEntry[], filename: string): void {
  const headers = [
    'Date & Time',
    'Service / Work',
    'Category',
    'Type',
    'Qty',
    'Unit Price (PKR)',
    'Calculated Price (PKR)',
    'Discount (PKR)',
    'Final Price (PKR)',
    'Payment Mode',
    'Device Name',
    'Logged By',
    'Note',
  ];

  const rows = sales.map((s) => [
    formatDateTime(s.createdAt),
    s.serviceName,
    s.category,
    s.isCustom ? 'Custom' : 'Catalog',
    s.qty,
    s.unitPrice,
    s.calculatedPrice,
    s.discountAmount,
    s.finalPrice,
    s.paymentMode.toUpperCase(),
    s.deviceName,
    s.username,
    s.note || '',
  ]);

  const csvContent = '\uFEFF' + buildCsv([headers, ...rows]);

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
