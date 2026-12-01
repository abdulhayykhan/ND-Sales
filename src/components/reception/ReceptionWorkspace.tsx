import React, { useEffect, useMemo, useState } from 'react';
import { ListOrdered, PlusCircle } from 'lucide-react';
import { DEFAULT_SERVICES } from '../../data/defaultServices';
import { useAuth } from '../../context/AuthContext';
import {
  DatePreset,
  formatPKR,
  getPresetRange,
  toDateInputValue,
} from '../../lib/format';
import {
  subscribeAllDevices,
  subscribeSalesRange,
  subscribeServices,
} from '../../lib/salesService';
import { DeviceRecord, SaleEntry, ServiceItem } from '../../types';
import { QuickSaleForm } from '../sales/QuickSaleForm';
import { SalesLogsView } from '../sales/SalesLogsView';

interface ReceptionWorkspaceProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ReceptionWorkspace: React.FC<ReceptionWorkspaceProps> = ({
  onSuccess,
  onError,
}) => {
  const { user, device } = useAuth();
  const [tab, setTab] = useState<'entry' | 'logs'>('entry');

  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);

  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [customStart, setCustomStart] = useState(() => toDateInputValue(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toDateInputValue(new Date()));

  const [sales, setSales] = useState<SaleEntry[]>([]);
  const [loadingSales, setLoadingSales] = useState(true);

  useEffect(() => {
    const unsubSrv = subscribeServices((list) => {
      if (list.length > 0) setServices(list);
    });
    const unsubDev = subscribeAllDevices(setDevices);
    return () => {
      unsubSrv();
      unsubDev();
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

  const todayStats = useMemo(() => {
    if (datePreset !== 'today') return null;
    const total = sales.reduce((sum, s) => sum + s.finalPrice, 0);
    return { count: sales.length, total };
  }, [sales, datePreset]);

  return (
    <>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 sm:pb-8 space-y-5">
        {/* Top Switcher (Desktop/Tablet) + Quick Counter Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="hidden sm:grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#040d1a] border border-white/10 w-72">
            <button
              type="button"
              onClick={() => setTab('entry')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                tab === 'entry'
                  ? 'bg-gold text-navy shadow-glow'
                  : 'text-dim hover:text-cream'
              }`}
            >
              <PlusCircle className="w-4 h-4" /> New Entry
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                tab === 'logs'
                  ? 'bg-gold text-navy shadow-glow'
                  : 'text-dim hover:text-cream'
              }`}
            >
              <ListOrdered className="w-4 h-4" /> Sales Logs
            </button>
          </div>

          {todayStats && (
            <div className="flex items-center justify-between sm:justify-start gap-3 text-xs glass-subtle rounded-xl px-3.5 py-2.5">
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

        {tab === 'entry' ? (
          <div className="space-y-5">
            <QuickSaleForm
              services={services}
              recentSales={sales}
              onSaved={onSuccess}
              onError={onError}
            />

            {/* Recent 5 entries preview under Quick Entry */}
            {sales.length > 0 && datePreset === 'today' && (
              <div className="glass-card rounded-2xl p-4 space-y-2.5">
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
        ) : (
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
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#05101f]/95 backdrop-blur-xl pb-safe">
        <div className="grid grid-cols-2 px-3 pt-1.5 gap-2">
          <button
            type="button"
            onClick={() => setTab('entry')}
            className={`py-2.5 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition ${
              tab === 'entry'
                ? 'bg-gold/15 text-gold border border-gold/30'
                : 'text-dim hover:text-cream'
            }`}
          >
            <PlusCircle className="w-5 h-5" />
            <span>New Entry</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`py-2.5 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition ${
              tab === 'logs'
                ? 'bg-gold/15 text-gold border border-gold/30'
                : 'text-dim hover:text-cream'
            }`}
          >
            <ListOrdered className="w-5 h-5" />
            <span>Sales Logs</span>
          </button>
        </div>
      </nav>
    </>
  );
};
