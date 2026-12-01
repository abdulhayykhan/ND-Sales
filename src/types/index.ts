export type UserRole = 'admin' | 'reception';

export type PaymentMode = 'cash' | 'online';

export type DeviceStatus = 'active' | 'revoked';

export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export interface AppUser {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt: number;
}

export interface DeviceRecord {
  id: string;
  name: string;
  userId: string;
  username: string;
  role: UserRole;
  platform: string;
  browser: string;
  deviceType: DeviceType;
  status: DeviceStatus;
  createdAt: number;
  lastActiveAt: number;
}

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  unitPrice: number;
  isVariablePrice: boolean;
  isEditableDefault?: boolean;
  unitLabel?: string;
  aliases?: string[];
  active: boolean;
  sortOrder: number;
}

export interface SaleEntry {
  id: string;
  serviceName: string;
  serviceId: string | null;
  category: string;
  isCustom: boolean;
  qty: number;
  unitPrice: number;
  calculatedPrice: number;
  finalPrice: number;
  discountAmount: number;
  paymentMode: PaymentMode;
  note: string;
  deviceId: string;
  deviceName: string;
  userId: string;
  username: string;
  createdAt: number;
  updatedAt?: number | null;
  updatedBy?: string | null;
}

export interface SaleDraft {
  serviceName: string;
  serviceId: string | null;
  category: string;
  isCustom: boolean;
  qty: number;
  unitPrice: number;
  calculatedPrice: number;
  finalPrice: number;
  discountAmount: number;
  paymentMode: PaymentMode;
  note: string;
}
