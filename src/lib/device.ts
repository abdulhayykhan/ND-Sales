import { DeviceType } from '../types';

const DEVICE_ID_KEY = 'nd_sales_device_id';
const DEVICE_NAME_KEY = 'nd_sales_device_name';

export function getOrCreateDeviceId(): string {
  let existing = localStorage.getItem(DEVICE_ID_KEY);
  if (!existing) {
    existing =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_KEY, existing);
  }
  return existing;
}

export function getStoredDeviceName(): string {
  return localStorage.getItem(DEVICE_NAME_KEY) || '';
}

export function setStoredDeviceName(name: string): void {
  localStorage.setItem(DEVICE_NAME_KEY, name.trim());
}

export function clearStoredDeviceName(): void {
  localStorage.removeItem(DEVICE_NAME_KEY);
}

export function detectDeviceMetadata(): {
  platform: string;
  browser: string;
  deviceType: DeviceType;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Unknown OS';

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /OPR\//i.test(ua)
      ? 'Opera'
      : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
        ? 'Chrome'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? 'Safari'
          : /Firefox\//i.test(ua)
            ? 'Firefox'
            : 'Browser';

  const deviceType: DeviceType = /iPad|Tablet/i.test(ua)
    ? 'tablet'
    : /Mobi|Android|iPhone|iPod/i.test(ua)
      ? 'mobile'
      : 'desktop';

  return { platform, browser, deviceType };
}

export function getSuggestedDeviceNames(deviceType: DeviceType): string[] {
  if (deviceType === 'mobile') {
    return ['Reception Mobile', 'Owner Phone', 'Staff Mobile', 'Backup Phone'];
  }
  if (deviceType === 'tablet') {
    return ['Reception Tablet', 'Counter iPad', 'Admin Tablet'];
  }
  return ['Counter PC', 'Reception Desktop', 'Owner Laptop', 'Backoffice PC'];
}
