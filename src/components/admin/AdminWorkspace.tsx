import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Laptop,
  ListOrdered,
  PlusCircle,
  Tag,
  Users,
} from 'lucide-react';
import { DEFAULT_SERVICES } from '../../data/defaultServices';
import { useAuth } from '../../context/AuthContext';
import { DatePreset, getPresetRange, toDateInputValue } from '../../lib/format';
import {
  subscribeAllDevices,
  subscribeAllUsers,
  subscribeSalesRange,
  subscribeServices,
} from '../../lib/salesService';
import { AppUser, DeviceRecord, SaleEntry, ServiceItem } from '../../types';
import { QuickSaleForm } from '../sales/QuickSaleForm';
import { SalesLogsView } from '../sales/SalesLogsView';
import { AdminAnalytics } from './AdminAnalytics';
import { DevicesManager } from './DevicesManager';
import { ServicesCatalogManager } from './ServicesCatalogManager';
import { StaffManager } from './StaffManager';

type AdminTab = 'analytics' | 'entry' | 'logs' | 'devices' | 'services' | 'staff';

interface AdminWorkspaceProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const TABS: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'entry', label: 'Quick Sale', icon: PlusCircle },
  { id: 'logs', label: 'Sales Logs', icon: ListOrdered },
  { id: 'devices', label: 'Devices', icon: Laptop },
  { id: 'services', label: 'Rates', icon: Tag },
  { id: 'staff', label: 'Staff', icon: Users },
];

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  onSuccess,
  onError,
}) => {
  const { user, deviceId } = useAuth();
  const [tab, setTab] = useState<AdminTab>('analytics');

  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);

  const [datePreset, setDatePreset] = useState<DatePreset>('7d');
  const [customStart, setCustomStart] = useState(() => toDateInputValue(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));

  const [sales, setSales] = useState<SaleEntry[]>([]);
  const [loadingSales, setLoadingSales] = useState(true);

  useEffect(() => {
    const unsubSrv = subscribeServices((list) => {
      if (list.length > 0) setServices(list);
    });
    const unsubDev = subscribeAllDevices(setDevices);
    const unsubUsers = subscribeAllUsers(setUsers);
    return () => {
      unsubSrv();
      unsubDev();
      unsubUsers();
    };
  }, []);

  const { startMs, endMs } = useMemo(
    () => getPresetRange(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );

  useEffect(() => {
    setLoadingSales(true);
    const unsub = subscribeSalesRange(
      startMs,
      endMs,
      (list) => {
        setSales(list);
        setLoadingSales(false);
      },
      (err) => {
        onError(err.message);
        setLoadingSales(false);
      }
    );
    return () => unsub();
  }, [startMs, endMs, onError]);

  return (
    <>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 sm:pb-8 space-y-5">
        {/* Desktop/Tablet Top Navigation Pills */}
        <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
                  active
                    ? 'bg-gold text-navy border-gold shadow-glow'
                    : 'bg-[#040d1a] text-dim hover:text-cream border-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                {t.id === 'devices' && devices.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-navy/20 text-navy' : 'bg-white/10 text-cream'
                    }`}
                  >
                    {devices.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === 'analytics' && (
          <AdminAnalytics
            sales={sales}
            devices={devices}
            loading={loadingSales}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
            onDatePresetChange={setDatePreset}
            onCustomDateChange={(s, e) => {
              setCustomStart(s);
              setCustomEnd(e);
            }}
          />
        )}

        {tab === 'entry' && (
          <div className="max-w-3xl">
            <QuickSaleForm
              services={services}
              onSaved={onSuccess}
              onError={onError}
            />
          </div>
        )}

        {tab === 'logs' && (
          <SalesLogsView
            sales={sales}
            loading={loadingSales}
            devices={devices}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
            onDatePresetChange={setDatePreset}
            onCustomDateChange={(s, e) => {
              setCustomStart(s);
              setCustomEnd(e);
            }}
            canModify={true}
            adminUsername={user?.username || 'admin'}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'devices' && (
          <DevicesManager
            devices={devices}
            sales={sales}
            currentDeviceId={deviceId}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'services' && (
          <ServicesCatalogManager
            services={services}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'staff' && (
          <StaffManager
            users={users}
            currentUserId={user?.uid || ''}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#05101f]/95 backdrop-blur-xl pb-safe">
        <div className="grid grid-cols-6 px-1.5 pt-1.5 gap-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 px-1 rounded-xl text-[10px] font-semibold flex flex-col items-center justify-center gap-1 transition ${
                  active
                    ? 'bg-gold/15 text-gold border border-gold/30'
                    : 'text-dim hover:text-cream'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-full">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
