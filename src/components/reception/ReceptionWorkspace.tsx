import React, { useEffect, useMemo, useState } from 'react';
import {
  ListOrdered,
  MoreHorizontal,
  Receipt,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_SERVICES } from '../../data/defaultServices';
import { useAuth } from '../../context/AuthContext';
import {
  DatePreset,
  formatPKR,
  getPresetRange,
  toDateInputValue,
} from '../../lib/format';
import {
  subscribeOutflowsRange,
  subscribeOwnDevices,
  subscribeSalesRange,
  subscribeServices,
} from '../../lib/salesService';
import { DeviceRecord, OutflowEntry, SaleEntry, ServiceItem } from '../../types';
import { TruncationWarning } from '../common/TruncationWarning';
import { OutflowTabView } from '../outflows/OutflowTabView';
import { OneTapSaleForm } from '../sales/OneTapSaleForm';
import { QuickSaleForm } from '../sales/QuickSaleForm';
import { SalesLogsView } from '../sales/SalesLogsView';

type ReceptionTab =
  | 'entry'
  | 'full-entry'
  | 'logs'
  | 'expenses'
  | 'purchases'
  | 'maintenance'
  | 'wages';

interface ReceptionWorkspaceProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const TABS: { id: ReceptionTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'entry', label: '1-Tap', icon: Zap },
  { id: 'full-entry', label: 'Full Entry', icon: Sparkles },
  { id: 'logs', label: 'Sales Logs', icon: ListOrdered },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'purchases', label: 'Purchases', icon: ShoppingBag },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench },
  { id: 'wages', label: 'Wages', icon: UserCheck },
];

export const ReceptionWorkspace: React.FC<ReceptionWorkspaceProps> = ({
  onSuccess,
  onError,
}) => {
  const { user, device } = useAuth();
  const [tab, setTab] = useState<ReceptionTab>('entry');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);

  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [customStart, setCustomStart] = useState(() => toDateInputValue(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));

  const [sales, setSales] = useState<SaleEntry[]>([]);
  const [loadingSales, setLoadingSales] = useState(true);
  const [outflows, setOutflows] = useState<OutflowEntry[]>([]);
  const [loadingOutflows, setLoadingOutflows] = useState(true);
  const [salesTruncated, setSalesTruncated] = useState(false);
  const [outflowsTruncated, setOutflowsTruncated] = useState(false);

  useEffect(() => {
    const unsubSrv = subscribeServices((list) => {
      if (list.length > 0) setServices(list);
    });
    const unsubDev = user
      ? subscribeOwnDevices(user.uid, setDevices)
      : () => {};
    return () => {
      unsubSrv();
      unsubDev();
    };
  }, [user]);

  const { startMs, endMs } = useMemo(
    () => getPresetRange(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );

  useEffect(() => {
    setLoadingSales(true);
    const unsub = subscribeSalesRange(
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
    // Reception reads only their own non-wage outflows under the security
    // rules. Wage entries are Admin-only to read, including their own.
    const unsubOut = subscribeOutflowsRange(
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
      },
      user?.uid
    );

    return () => {
      unsub();
      unsubOut();
    };
  }, [startMs, endMs, onError, user?.uid]);

  const todayStats = useMemo(() => {
    if (datePreset !== 'today') return null;
    const total = sales.reduce((sum, s) => sum + s.finalPrice, 0);
    return { count: sales.length, total };
  }, [sales, datePreset]);

  const isMoreTabActive =
    tab === 'purchases' || tab === 'maintenance' || tab === 'wages';

  return (
    <>
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 sm:pb-8 space-y-5">
        {/* Top Switcher (Desktop/Tablet) + Quick Counter Summary */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                </button>
              );
            })}
          </div>

          {todayStats && (
            <div className="flex items-center justify-between sm:justify-start gap-3 text-xs glass-subtle rounded-xl px-3.5 py-2.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="text-dim">Aaj ki Entries:</span>
                <span className="font-mono font-bold text-cream">
                  {todayStats.count}
                </span>
              </div>
              <span className="text-white/20 hidden sm:inline">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-dim">Total:</span>
                <span className="font-mono font-bold text-gold">
                  {formatPKR(todayStats.total)}
                </span>
              </div>
            </div>
          )}
        </div>

        <TruncationWarning
          truncatedSets={[
            ...(salesTruncated ? ['Sales (1500 record limit)'] : []),
            ...(outflowsTruncated ? ['Outflows (1500 record limit)'] : []),
          ]}
        />

        {tab === 'entry' && (
          <div className="space-y-5">
            <OneTapSaleForm
              services={services}
              onSaved={onSuccess}
              onError={onError}
              onOpenFullEntry={() => setTab('full-entry')}
            />

            {sales.length > 0 && datePreset === 'today' && (
              <div className="glass-card rounded-2xl p-4 space-y-2.5 max-w-xl mx-auto">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-dim">
                    Recent Today Entries
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('logs')}
                    className="text-xs text-gold hover:underline"
                  >
                    View All Logs →
                  </button>
                </div>
                <div className="divide-y divide-white/5">
                  {sales.slice(0, 5).map((s) => (
                    <div
                      key={s.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-cream font-medium truncate">
                          {s.serviceName}{' '}
                          <span className="text-gold font-mono">×{s.qty}</span>
                        </p>
                        <p className="text-[11px] text-dim">
                          {s.deviceName} · {s.paymentMode.toUpperCase()}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-gold shrink-0">
                        {formatPKR(s.finalPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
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
            canExport={false}
            actor={{
              userId: user?.uid || '',
              username: user?.username || 'reception',
              role: user?.role || 'reception',
              deviceId: device?.id || '',
              deviceName: device?.name || 'Reception Device',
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
      </div>

      {/* Mobile "More" Drawer for Purchases / Machine Maintenance / Wages */}
      {mobileMoreOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full glass-card rounded-t-2xl p-4 pb-6 space-y-2 border-t border-gold/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-gold">
                Shop Records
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
                  className={`w-full p-3.5 rounded-xl border flex items-center gap-3 text-left transition ${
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

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#05101f]/95 backdrop-blur-xl pb-safe">
        <div className="grid grid-cols-5 px-1.5 pt-1.5 gap-1">
          {[
            { id: 'entry' as const, label: '1-Tap', icon: Zap },
            { id: 'full-entry' as const, label: 'Full', icon: Sparkles },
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
                className={`py-2 px-1 rounded-xl text-[10px] font-semibold flex flex-col items-center justify-center gap-1 transition ${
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
            className={`py-2 px-1 rounded-xl text-[10px] font-semibold flex flex-col items-center justify-center gap-1 transition ${
              isMoreTabActive || mobileMoreOpen
                ? 'bg-gold/15 text-gold border border-gold/30'
                : 'text-dim hover:text-cream'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
