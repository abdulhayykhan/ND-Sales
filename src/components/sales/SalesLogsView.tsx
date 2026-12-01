import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Banknote,
  Calendar,
  CreditCard,
  Download,
  Edit3,
  Filter,
  Laptop,
  Search,
  Tag,
  Trash2,
  Lock,
} from 'lucide-react';
import { SERVICE_CATEGORIES } from '../../data/defaultServices';
import {
  DatePreset,
  exportSalesToCSV,
  formatDateTime,
  formatPKR,
  formatTime,
} from '../../lib/format';
import { DeviceRecord, SaleEntry } from '../../types';
import { DeleteSaleModal } from './DeleteSaleModal';
import { EditSaleModal } from './EditSaleModal';

type SortOption = 'newest' | 'oldest' | 'highest' | 'lowest' | 'qtyDesc';

interface SalesLogsViewProps {
  sales: SaleEntry[];
  loading: boolean;
  devices: DeviceRecord[];
  datePreset: DatePreset;
  customStart: string;
  customEnd: string;
  onDatePresetChange: (preset: DatePreset) => void;
  onCustomDateChange: (start: string, end: string) => void;
  canModify: boolean;
  adminUsername: string;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'custom', label: 'Custom' },
];

export const SalesLogsView: React.FC<SalesLogsViewProps> = ({
  sales,
  loading,
  devices,
  datePreset,
  customStart,
  customEnd,
  onDatePresetChange,
  onCustomDateChange,
  canModify,
  adminUsername,
  onSuccess,
  onError,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'cash' | 'online'>('all');
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [editingSale, setEditingSale] = useState<SaleEntry | null>(null);
  const [deletingSale, setDeletingSale] = useState<SaleEntry | null>(null);

  const deviceOptions = useMemo(() => {
    const map = new Map<string, string>();
    devices.forEach((d) => map.set(d.id, d.name));
    sales.forEach((s) => {
      if (s.deviceId && !map.has(s.deviceId)) {
        map.set(s.deviceId, s.deviceName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [devices, sales]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sales.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (paymentFilter !== 'all' && s.paymentMode !== paymentFilter) return false;
      if (deviceFilter !== 'all' && s.deviceId !== deviceFilter) return false;
      if (discountedOnly && s.discountAmount <= 0) return false;
      if (q) {
        const hay = `${s.serviceName} ${s.category} ${s.note} ${s.deviceName} ${s.username}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return b.createdAt - a.createdAt;
      if (sortBy === 'oldest') return a.createdAt - b.createdAt;
      if (sortBy === 'highest') return b.finalPrice - a.finalPrice;
      if (sortBy === 'lowest') return a.finalPrice - b.finalPrice;
      return b.qty - a.qty;
    });
  }, [
    sales,
    search,
    categoryFilter,
    paymentFilter,
    deviceFilter,
    discountedOnly,
    sortBy,
  ]);

  const totals = useMemo(() => {
    return filteredSales.reduce(
      (acc, s) => {
        acc.total += s.finalPrice;
        acc.discount += s.discountAmount;
        if (s.paymentMode === 'cash') acc.cash += s.finalPrice;
        else acc.online += s.finalPrice;
        return acc;
      },
      { total: 0, cash: 0, online: 0, discount: 0 }
    );
  }, [filteredSales]);

  const handleExport = () => {
    if (filteredSales.length === 0) {
      onError('Export karne ke liye koi sales data nahi hai.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    exportSalesToCSV(filteredSales, `nd-sales-${datePreset}-${stamp}.csv`);
    onSuccess(`Exported ${filteredSales.length} entries to CSV.`);
  };

  return (
    <div className="space-y-4">
      {/* Date Preset Bar + Search */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <Calendar className="w-4 h-4 text-gold mr-1 shrink-0" />
            {DATE_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => onDatePresetChange(p.value)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  datePreset === p.value
                    ? 'bg-gold text-navy shadow-glow'
                    : 'bg-[#040d1a] text-dim hover:text-cream border border-white/10'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${
                filtersOpen ||
                categoryFilter !== 'all' ||
                paymentFilter !== 'all' ||
                deviceFilter !== 'all' ||
                discountedOnly
                  ? 'bg-gold/15 border-gold/40 text-gold2'
                  : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
              }`}
            >
              <Filter className="w-3.5 h-3.5" /> Filters
            </button>

            {canModify && (
              <button
                type="button"
                onClick={handleExport}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#040d1a] hover:bg-white/10 border border-white/10 text-cream flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5 text-gold" /> CSV
              </button>
            )}
          </div>
        </div>

        {/* Custom Date Inputs */}
        {datePreset === 'custom' && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] text-dim mb-1">From Date</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomDateChange(e.target.value, customEnd)}
                className="w-full bg-[#040d1a] border border-white/15 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-dim mb-1">To Date</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomDateChange(customStart, e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
              />
            </div>
          </div>
        )}

        {/* Search + Sort Row */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service, note, device, ya staff..."
              className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl pl-10 pr-4 py-2.5 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-dim shrink-0 hidden sm:block" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full sm:w-48 bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl px-3 py-2.5 text-sm sm:text-xs font-medium text-cream outline-none"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="highest">Sort: Highest Amount</option>
              <option value="lowest">Sort: Lowest Amount</option>
              <option value="qtyDesc">Sort: Highest Qty</option>
            </select>
          </div>
        </div>

        {/* Expanded Filters */}
        {filtersOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-white/10">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#040d1a] border border-white/10 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
            >
              <option value="all">All Categories</option>
              {[...SERVICE_CATEGORIES, 'Custom'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as 'all' | 'cash' | 'online')
              }
              className="bg-[#040d1a] border border-white/10 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
            >
              <option value="all">All Payments (Cash + Online)</option>
              <option value="cash">Cash Only</option>
              <option value="online">Online Only</option>
            </select>

            <select
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="bg-[#040d1a] border border-white/10 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
            >
              <option value="all">All Devices</option>
              {deviceOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setDiscountedOnly((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-medium transition ${
                discountedOnly
                  ? 'bg-gold/20 border-gold text-gold2'
                  : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
              }`}
            >
              {discountedOnly ? '✓ Discounted Only' : 'Discounted Only'}
            </button>
          </div>
        )}
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Total Sales ({filteredSales.length})</p>
          <p className="text-lg font-mono font-bold text-gold">
            {formatPKR(totals.total)}
          </p>
        </div>
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Cash</p>
          <p className="text-base font-mono font-bold text-emerald-300">
            {formatPKR(totals.cash)}
          </p>
        </div>
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Online</p>
          <p className="text-base font-mono font-bold text-sky-300">
            {formatPKR(totals.online)}
          </p>
        </div>
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Discounts Given</p>
          <p className="text-base font-mono font-bold text-amber-300">
            {formatPKR(totals.discount)}
          </p>
        </div>
      </div>

      {/* Read-only notice for Reception */}
      {!canModify && (
        <div className="flex items-center gap-2 text-[11px] text-dim px-1">
          <Lock className="w-3.5 h-3.5 text-gold/80 shrink-0" />
          <span>
            Reception View: Aap saari entries dekh, filter aur sort kar sakte hain. Edit/Delete sirf Admin ke paas available hai.
          </span>
        </div>
      )}

      {/* Logs List */}
      {loading ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-dim">
          Loading live sales logs...
        </div>
      ) : filteredSales.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-1">
          <p className="text-sm font-semibold text-cream">No sales entries found</p>
          <p className="text-xs text-dim">
            Selected date range ya filters ke mutabiq koi record nahi mila.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredSales.map((s) => (
            <div
              key={s.id}
              className="glass-card rounded-xl p-3.5 sm:p-4 hover:border-white/15 transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm sm:text-base font-semibold text-cream">
                      {s.serviceName}
                    </h4>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-white/10 text-gold font-bold">
                      ×{s.qty}
                    </span>
                    {s.isCustom && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 font-medium">
                        Custom
                      </span>
                    )}
                    {s.updatedAt && (
                      <span
                        title={`Edited by @${s.updatedBy || 'admin'}`}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-200"
                      >
                        Edited
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-dim">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="w-3 h-3 text-gold/70" />
                      {s.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-cream/80">
                      <Laptop className="w-3 h-3 text-gold/80" />
                      {s.deviceName}
                    </span>
                    <span>@{s.username}</span>
                    <span title={formatDateTime(s.createdAt)}>
                      {datePreset === 'today'
                        ? formatTime(s.createdAt)
                        : formatDateTime(s.createdAt)}
                    </span>
                  </div>

                  {s.note && (
                    <p className="text-xs text-cream/75 bg-[#040d1a]/70 rounded-lg px-2.5 py-1 inline-block mt-1">
                      {s.note}
                    </p>
                  )}
                </div>

                {/* Amount + Payment + Admin Controls */}
                <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                  <div className="flex items-baseline gap-1.5">
                    {s.discountAmount > 0 && (
                      <span className="text-xs font-mono line-through text-dim">
                        {formatPKR(s.calculatedPrice)}
                      </span>
                    )}
                    <span className="text-base sm:text-lg font-mono font-bold text-gold">
                      {formatPKR(s.finalPrice)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        s.paymentMode === 'cash'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                      }`}
                    >
                      {s.paymentMode === 'cash' ? (
                        <Banknote className="w-3 h-3" />
                      ) : (
                        <CreditCard className="w-3 h-3" />
                      )}
                      {s.paymentMode === 'cash' ? 'Cash' : 'Online'}
                    </span>

                    {canModify && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingSale(s)}
                          title="Edit Entry"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-gold/20 text-dim hover:text-gold transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingSale(s)}
                          title="Delete Entry"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-dim hover:text-red-300 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {canModify && (
        <>
          <EditSaleModal
            sale={editingSale}
            adminUsername={adminUsername}
            onClose={() => setEditingSale(null)}
            onSuccess={onSuccess}
            onError={onError}
          />
          <DeleteSaleModal
            sale={deletingSale}
            onClose={() => setDeletingSale(null)}
            onSuccess={onSuccess}
            onError={onError}
          />
        </>
      )}
    </div>
  );
};
