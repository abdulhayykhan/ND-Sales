import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  Search,
  Trash2,
} from 'lucide-react';
import { DatePreset, formatDateTime, formatPKR } from '../../lib/format';
import { deleteOutflowEntry } from '../../lib/salesService';
import { DeviceRecord, OutflowEntry, OutflowType } from '../../types';

interface OtherLogsViewProps {
  entries: OutflowEntry[];
  loading: boolean;
  devices: DeviceRecord[];
  datePreset: DatePreset;
  customStart: string;
  customEnd: string;
  onDatePresetChange: (preset: DatePreset) => void;
  onCustomDateChange: (start: string, end: string) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: 'thisMonth', label: 'Month' },
  { value: 'custom', label: 'Custom' },
];

const TYPE_META: Record<OutflowType, { label: string; badgeClass: string }> = {
  expense: {
    label: 'Expense',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  purchase: {
    label: 'Purchase',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  maintenance: {
    label: 'Maintenance',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
  wage: {
    label: 'Wage',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
};

function escapeCsv(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const OtherLogsView: React.FC<OtherLogsViewProps> = ({
  entries,
  loading,
  devices,
  datePreset,
  customStart,
  customEnd,
  onDatePresetChange,
  onCustomDateChange,
  onSuccess,
  onError,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | OutflowType>('all');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (deviceFilter !== 'all' && e.deviceId !== deviceFilter) return false;
      if (!q) return true;
      return (
        e.label.toLowerCase().includes(q) ||
        e.username.toLowerCase().includes(q) ||
        e.deviceName.toLowerCase().includes(q) ||
        TYPE_META[e.type].label.toLowerCase().includes(q)
      );
    });
  }, [entries, typeFilter, deviceFilter, search]);

  const totals = useMemo(() => {
    let total = 0;
    let expense = 0;
    let purchase = 0;
    let maintenance = 0;
    let wage = 0;
    for (const e of filtered) {
      total += e.amount;
      if (e.type === 'expense') expense += e.amount;
      else if (e.type === 'purchase') purchase += e.amount;
      else if (e.type === 'maintenance') maintenance += e.amount;
      else if (e.type === 'wage') wage += e.amount;
    }
    return { total, expense, purchase, maintenance, wage };
  }, [filtered]);

  const handleDelete = async (entry: OutflowEntry) => {
    if (
      !window.confirm(
        `Delete ${TYPE_META[entry.type].label} entry "${entry.label}" (${formatPKR(entry.amount)})? Ye wapas nahi aayegi.`
      )
    ) {
      return;
    }
    setDeletingId(entry.id);
    try {
      await deleteOutflowEntry(entry.id);
      onSuccess(`Deleted ${TYPE_META[entry.type].label}: ${entry.label} (${formatPKR(entry.amount)})`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete nahi ho saka.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Date & Time', 'Type', 'Detail / Name', 'Amount (PKR)', 'Device', 'Staff'];
    const rows = filtered.map((e) => [
      formatDateTime(e.createdAt),
      TYPE_META[e.type].label,
      e.label,
      e.amount,
      e.deviceName,
      e.username,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsv).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nd-other-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onSuccess(`Exported ${filtered.length} records to CSV`);
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4 text-gold" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-cream">
                Other Logs (Expenses, Purchases, Maintenance, Wages)
              </h2>
              <p className="text-xs text-dim">
                Sirf Admin view · Saare shop outflows ek jagah filter aur export karein
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="px-3 py-2 rounded-xl bg-gold/15 hover:bg-gold/25 border border-gold/35 text-xs font-bold text-gold flex items-center gap-1.5 disabled:opacity-40 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-dim mr-1" />
          {DATE_PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => onDatePresetChange(p.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                datePreset === p.value
                  ? 'bg-gold text-navy border-gold'
                  : 'bg-[#040d1a] text-dim hover:text-cream border-white/10'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {datePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] text-dim block mb-1">From Date</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomDateChange(e.target.value, customEnd)}
                className="w-full bg-[#040d1a] border border-white/15 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="text-[11px] text-dim block mb-1">To Date</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomDateChange(customStart, e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 rounded-xl px-3 py-2 text-xs text-cream outline-none focus:border-gold"
              />
            </div>
          </div>
        )}

        {/* Type Pills + Search + Device */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'expense', label: 'Expenses' },
                { id: 'purchase', label: 'Purchases' },
                { id: 'maintenance', label: 'Maintenance' },
                { id: 'wage', label: 'Wages' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                  typeFilter === t.id
                    ? 'bg-gold/20 text-gold border-gold/40'
                    : 'bg-[#040d1a] text-dim hover:text-cream border-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-dim absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, item, work, person..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#040d1a] border border-white/10 focus:border-gold focus:outline-none text-xs text-cream placeholder:text-dim/50"
              />
            </div>

            <select
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#040d1a] border border-white/10 focus:border-gold focus:outline-none text-xs text-cream"
            >
              <option value="all">All Devices</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          <div className="rounded-xl bg-[#040d1a] border border-gold/25 px-3 py-2">
            <p className="text-[10px] text-dim uppercase">Filtered Total ({filtered.length})</p>
            <p className="text-sm font-mono font-bold text-gold">{formatPKR(totals.total)}</p>
          </div>
          <div className="rounded-xl bg-[#040d1a] border border-white/10 px-3 py-2">
            <p className="text-[10px] text-dim uppercase">Expenses</p>
            <p className="text-sm font-mono font-bold text-rose-300">{formatPKR(totals.expense)}</p>
          </div>
          <div className="rounded-xl bg-[#040d1a] border border-white/10 px-3 py-2">
            <p className="text-[10px] text-dim uppercase">Purchases</p>
            <p className="text-sm font-mono font-bold text-amber-300">{formatPKR(totals.purchase)}</p>
          </div>
          <div className="rounded-xl bg-[#040d1a] border border-white/10 px-3 py-2">
            <p className="text-[10px] text-dim uppercase">Maintenance</p>
            <p className="text-sm font-mono font-bold text-orange-300">{formatPKR(totals.maintenance)}</p>
          </div>
          <div className="rounded-xl bg-[#040d1a] border border-white/10 px-3 py-2">
            <p className="text-[10px] text-dim uppercase">Wages</p>
            <p className="text-sm font-mono font-bold text-purple-300">{formatPKR(totals.wage)}</p>
          </div>
        </div>
      </div>

      {/* Records List */}
      <div className="glass-card rounded-2xl p-4 sm:p-5">
        {loading ? (
          <p className="text-xs text-dim py-8 text-center">Loading records...</p>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-dim py-8 text-center">
            Is filter mein koi record nahi mila.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {filtered.map((entry) => {
              const meta = TYPE_META[entry.type];
              return (
                <div
                  key={entry.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <p className="text-sm font-medium text-cream truncate">
                        {entry.label}
                      </p>
                    </div>
                    <p className="text-[11px] text-dim">
                      {formatDateTime(entry.createdAt)} · {entry.deviceName} (@{entry.username})
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono font-bold text-sm text-gold">
                      {formatPKR(entry.amount)}
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === entry.id}
                      onClick={() => handleDelete(entry)}
                      aria-label="Delete entry"
                      className="p-1.5 rounded-lg text-dim hover:text-red-300 hover:bg-red-500/10 transition disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
