import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  DatabaseBackup,
  FileSpreadsheet,
  History,
  Laptop,
  ListOrdered,
  MoreHorizontal,
  Receipt,
  ShoppingBag,
  Sparkles,
  Tag,
  UserCheck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_SERVICES } from '../../data/defaultServices';
import { useAuth } from '../../context/AuthContext';
import { DatePreset, getPresetRange, toDateInputValue } from '../../lib/format';
import {
  subscribeAllDevices,
  subscribeAllUsers,
  subscribeAuditLogsRange,
  subscribeOutflowsRange,
  subscribeSalesRange,
  subscribeServices,
} from '../../lib/salesService';
import {
  AppUser,
  AuditLogEntry,
  DeviceRecord,
  OutflowEntry,
  SaleEntry,
  ServiceItem,
} from '../../types';
import { TruncationWarning } from '../common/TruncationWarning';
import { OutflowTabView } from '../outflows/OutflowTabView';
import { OneTapSaleForm } from '../sales/OneTapSaleForm';
import { QuickSaleForm } from '../sales/QuickSaleForm';
import { SalesLogsView } from '../sales/SalesLogsView';
import { AdminAnalytics } from './AdminAnalytics';
import { BackupExportView } from './BackupExportView';
import { AuditLogsView } from './AuditLogsView';
import { DevicesManager } from './DevicesManager';
import { OtherLogsView } from './OtherLogsView';
import { ServicesCatalogManager } from './ServicesCatalogManager';
import { StaffManager } from './StaffManager';

type AdminTab =
  | 'entry'
  | 'full-entry'
  | 'analytics'
  | 'logs'
  | 'other-logs'
  | 'expenses'
  | 'purchases'
  | 'maintenance'
  | 'wages'
  | 'activity'
  | 'devices'
  | 'services'
  | 'staff'
  | 'backup';

interface AdminWorkspaceProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const TABS: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'entry', label: '1-Tap', icon: Zap },
  { id: 'full-entry', label: 'Full Entry', icon: Sparkles },
  { id: 'logs', label: 'Sales Logs', icon: ListOrdered },
  { id: 'other-logs', label: 'Other Logs', icon: FileSpreadsheet },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'purchases', label: 'Purchases', icon: ShoppingBag },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench },
  { id: 'wages', label: 'Wages', icon: UserCheck },
  { id: 'activity', label: 'Activity', icon: History },
  { id: 'devices', label: 'Devices', icon: Laptop },
  { id: 'services', label: 'Rates', icon: Tag },
  { id: 'staff', label: 'Staff', icon: Users },
  { id: 'backup', label: 'Backup', icon: DatabaseBackup },
];

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  onSuccess,
  onError,
}) => {
  const { user, device, deviceId } = useAuth();
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);

  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [customStart, setCustomStart] = useState(() => toDateInputValue(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));

  const [sales, setSales] = useState<SaleEntry[]>([]);
  const [loadingSales, setLoadingSales] = useState(true);

  const [outflows, setOutflows] = useState<OutflowEntry[]>([]);
  const [loadingOutflows, setLoadingOutflows] = useState(true);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [salesTruncated, setSalesTruncated] = useState(false);
  const [outflowsTruncated, setOutflowsTruncated] = useState(false);
  const [auditTruncated, setAuditTruncated] = useState(false);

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
    const unsubSales = subscribeSalesRange(
      startMs,
      endMs,
      (list, truncated) => {
        setSales(list);
        setSalesTruncated(truncated);
        setLoadingSales(false);
      },
      (err) => {
        onError(err.message);
        setLoadingSales(false);
      }
    );

    setLoadingOutflows(true);
    const unsubOutflows = subscribeOutflowsRange(
      startMs,
      endMs,
      (list, truncated) => {
        setOutflows(list);
        setOutflowsTruncated(truncated);
        setLoadingOutflows(false);
      },
      (err) => {
        onError(err.message);
        setLoadingOutflows(false);
      }
    );

    setLoadingAudit(true);
    const unsubAudit = subscribeAuditLogsRange(
      startMs,
      endMs,
      (list, truncated) => {
        setAuditLogs(list);
        setAuditTruncated(truncated);
        setLoadingAudit(false);
      },
      (err) => {
        onError(err.message);
        setLoadingAudit(false);
      }
    );

    return () => {
      unsubSales();
      unsubOutflows();
      unsubAudit();
    };
  }, [startMs, endMs, onError]);

  const actor = useMemo(
    () => ({
      userId: user?.uid || '',
      username: user?.username || 'admin',
      role: user?.role || ('admin' as const),
      deviceId: device?.id || deviceId,
      deviceName: device?.name || 'Owner Device',
    }),
    [user, device, deviceId]
  );

  const isMoreTabActive =
    tab === 'full-entry' ||
    tab === 'other-logs' ||
    tab === 'purchases' ||
    tab === 'maintenance' ||
    tab === 'wages' ||
    tab === 'activity' ||
    tab === 'devices' ||
    tab === 'services' ||
    tab === 'staff' ||
    tab === 'backup';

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
                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
                  active
                    ? 'bg-gold text-navy border-gold shadow-glow'
                    : 'bg-[#040d1a] text-dim hover:text-cream border-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                {t.id === 'devices' && devices.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 rounded-full ${
                      active ? 'bg-navy/20 text-navy' : 'bg-white/10 text-cream'
                    }`}
                  >
                    {devices.length}
                  </span>
                )}
                {t.id === 'activity' && auditLogs.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 rounded-full font-mono ${
                      active
                        ? 'bg-navy/20 text-navy'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {auditLogs.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <TruncationWarning
          truncatedSets={[
            ...(salesTruncated ? ['Sales (1500 record limit)'] : []),
            ...(outflowsTruncated ? ['Outflows (1500 record limit)'] : []),
            ...(auditTruncated ? ['Audit logs (500 record limit)'] : []),
          ]}
        />

        {tab === 'entry' && (
          <OneTapSaleForm
            services={services}
            onSaved={onSuccess}
            onError={onError}
            onOpenFullEntry={() => setTab('full-entry')}
          />
        )}

        {tab === 'full-entry' && (
          <div className="max-w-3xl mx-auto">
            <QuickSaleForm
              services={services}
              recentSales={sales}
              onSaved={onSuccess}
              onError={onError}
            />
          </div>
        )}

        {tab === 'analytics' && (
          <AdminAnalytics
            sales={sales}
            outflows={outflows}
            devices={devices}
            auditLogs={auditLogs}
            loading={loadingSales || loadingOutflows}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
            onDatePresetChange={setDatePreset}
            onCustomDateChange={(s, e) => {
              setCustomStart(s);
              setCustomEnd(e);
            }}
            onOpenActivity={() => setTab('activity')}
          />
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
            canExport={true}
            actor={actor}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'other-logs' && (
          <OtherLogsView
            entries={outflows}
            loading={loadingOutflows}
            devices={devices}
            datePreset={datePreset}
            customStart={customStart}
            customEnd={customEnd}
            onDatePresetChange={setDatePreset}
            onCustomDateChange={(s, e) => {
              setCustomStart(s);
              setCustomEnd(e);
            }}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'expenses' && (
          <OutflowTabView
            type="expense"
            entries={outflows}
            loading={loadingOutflows}
            datePreset={datePreset}
            onDatePresetChange={setDatePreset}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'purchases' && (
          <OutflowTabView
            type="purchase"
            entries={outflows}
            loading={loadingOutflows}
            datePreset={datePreset}
            onDatePresetChange={setDatePreset}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'maintenance' && (
          <OutflowTabView
            type="maintenance"
            entries={outflows}
            loading={loadingOutflows}
            datePreset={datePreset}
            onDatePresetChange={setDatePreset}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'wages' && (
          <OutflowTabView
            type="wage"
            entries={outflows}
            loading={loadingOutflows}
            datePreset={datePreset}
            onDatePresetChange={setDatePreset}
            onSuccess={onSuccess}
            onError={onError}
          />
        )}

        {tab === 'activity' && (
          <AuditLogsView
            logs={auditLogs}
            loading={loadingAudit}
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

        {tab === 'backup' && (
          <BackupExportView onSuccess={onSuccess} onError={onError} />
        )}
      </div>

      {/* Mobile "More" Drawer */}
      {mobileMoreOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] overflow-y-auto glass-card rounded-t-2xl p-4 pb-6 space-y-2 border-t border-gold/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-gold">
                All Sections & Settings
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                className="p-1 rounded-lg bg-white/5 text-dim"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {(
              [
                {
                  id: 'full-entry',
                  label: 'Full Entry (Voice / Qty / Discount)',
                  desc: 'Complete sale log with Voice & catalog chips',
                  icon: Sparkles,
                },
                {
                  id: 'other-logs',
                  label: 'Other Logs (Outflows)',
                  desc: 'Expenses, Purchases, Maintenance & Wages logs',
                  icon: FileSpreadsheet,
                },
                {
                  id: 'purchases',
                  label: 'Purchases',
                  desc: 'Item purchase aur amount',
                  icon: ShoppingBag,
                },
                {
                  id: 'maintenance',
                  label: 'Machine Maintenance',
                  desc: 'Kia kaam hua aur amount',
                  icon: Wrench,
                },
                {
                  id: 'wages',
                  label: 'Wages',
                  desc: 'Bande ka name aur wage',
                  icon: UserCheck,
                },
                {
                  id: 'activity',
                  label: `Activity Audit (${auditLogs.length})`,
                  desc: 'Edit / delete before & after history',
                  icon: History,
                },
                {
                  id: 'devices',
                  label: `Connected Devices (${devices.length})`,
                  desc: 'View, rename ya revoke devices',
                  icon: Laptop,
                },
                {
                  id: 'services',
                  label: 'Services & Rate List',
                  desc: 'Manage 48+ rates & custom services',
                  icon: Tag,
                },
                {
                  id: 'staff',
                  label: 'Staff Logins',
                  desc: 'Create & manage reception accounts',
                  icon: Users,
                },
                {
                  id: 'backup',
                  label: 'Data Backup',
                  desc: 'Full JSON export download karein',
                  icon: DatabaseBackup,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileMoreOpen(false);
                  }}
                  className={`w-full p-3 rounded-xl border flex items-center gap-3 text-left transition ${
                    tab === item.id
                      ? 'bg-gold/15 border-gold/40 text-cream'
                      : 'bg-[#040d1a] border-white/10 text-cream/90'
                  }`}
                >
                  <Icon className="w-5 h-5 text-gold shrink-0" />
                  <div>
                    <p className="text-sm font-bold">{item.label}</p>
                    <p className="text-[11px] text-dim">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation (5 crisp thumb targets) */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#05101f]/95 backdrop-blur-xl pb-safe">
        <div className="grid grid-cols-5 px-1.5 pt-1.5 gap-1">
          {[
            { id: 'analytics' as const, label: 'Stats', icon: BarChart3 },
            { id: 'entry' as const, label: '1-Tap', icon: Zap },
            { id: 'logs' as const, label: 'Logs', icon: ListOrdered },
            { id: 'expenses' as const, label: 'Expenses', icon: Receipt },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileMoreOpen(false);
                }}
                className={`relative py-2 px-1 rounded-xl text-[10px] font-semibold flex flex-col items-center justify-center gap-1 transition ${
                  active
                    ? 'bg-gold/15 text-gold border border-gold/30'
                    : 'text-dim hover:text-cream'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen((o) => !o)}
            className={`relative py-2 px-1 rounded-xl text-[10px] font-semibold flex flex-col items-center justify-center gap-1 transition ${
              isMoreTabActive || mobileMoreOpen
                ? 'bg-gold/15 text-gold border border-gold/30'
                : 'text-dim hover:text-cream'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span>More</span>
            {auditLogs.length > 0 && (
              <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-navy font-mono text-[9px] font-bold flex items-center justify-center">
                {auditLogs.length > 99 ? '99+' : auditLogs.length}
              </span>
            )}
          </button>
        </div>
      </nav>
    </>
  );
};
