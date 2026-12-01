import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Edit3,
  History,
  Laptop,
  Search,
  Trash2,
} from 'lucide-react';
import { DatePreset, formatDateTime, formatPKR } from '../../lib/format';
import { AuditLogEntry } from '../../types';

interface AuditLogsViewProps {
  logs: AuditLogEntry[];
  loading: boolean;
  datePreset: DatePreset;
  customStart: string;
  customEnd: string;
  onDatePresetChange: (preset: DatePreset) => void;
  onCustomDateChange: (start: string, end: string) => void;
}

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'custom', label: 'Custom' },
];

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({
  logs,
  loading,
  datePreset,
  customStart,
  customEnd,
  onDatePresetChange,
  onCustomDateChange,
}) => {
  const [actionFilter, setActionFilter] = useState<'all' | 'edit' | 'delete'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (!q) return true;
      const hay = `${log.actorUsername} ${log.actorDeviceName} ${log.before.serviceName} ${log.after?.serviceName || ''} ${log.before.note} ${log.after?.note || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [logs, actionFilter, search]);

  const stats = useMemo(() => {
    let edits = 0;
    let deletes = 0;
    let deletedTotal = 0;
    for (const l of filtered) {
      if (l.action === 'edit') edits += 1;
      else {
        deletes += 1;
        deletedTotal += l.before.finalPrice;
      }
    }
    return { total: filtered.length, edits, deletes, deletedTotal };
  }, [filtered]);

  return (
    <div className="space-y-4">
      {/* Header & Filters */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-base font-bold text-cream flex items-center gap-2">
              <History className="w-5 h-5 text-gold" /> Edit & Delete Activity Log
            </h2>
            <p className="text-xs text-dim">
              Reception ya Admin ki har edit aur delete activity permanent record hoti hai (pehle kya tha aur kya change/delete hua)
            </p>
          </div>
        </div>

        {/* Date Presets */}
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

        {/* Search + Action Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service, staff username, ya device..."
              className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl pl-10 pr-4 py-2.5 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#040d1a] border border-white/10 sm:w-64 shrink-0">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'edit', label: 'Edits' },
                { id: 'delete', label: 'Deletes' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setActionFilter(btn.id)}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
                  actionFilter === btn.id
                    ? 'bg-gold text-navy'
                    : 'text-dim hover:text-cream'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Total Activities</p>
          <p className="text-lg font-mono font-bold text-cream">{stats.total}</p>
        </div>
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Total Edits</p>
          <p className="text-lg font-mono font-bold text-amber-300">{stats.edits}</p>
        </div>
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Total Deletes</p>
          <p className="text-lg font-mono font-bold text-red-400">{stats.deletes}</p>
        </div>
        <div className="glass-subtle rounded-xl px-3.5 py-2.5">
          <p className="text-[11px] text-dim">Deleted Amount</p>
          <p className="text-base font-mono font-bold text-red-300">
            {formatPKR(stats.deletedTotal)}
          </p>
        </div>
      </div>

      {/* Timeline Cards */}
      {loading ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-dim">
          Loading activity log...
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-1">
          <p className="text-sm font-semibold text-cream">No edit or delete activity</p>
          <p className="text-xs text-dim">
            Selected period mein kisi ne koi sale edit ya delete nahi ki.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((log) => {
            const isDelete = log.action === 'delete';
            const b = log.before;
            const a = log.after;
            const diffAmount = a ? a.finalPrice - b.finalPrice : -b.finalPrice;

            return (
              <div
                key={log.id}
                className={`glass-card rounded-2xl p-4 space-y-3 border ${
                  isDelete ? 'border-red-500/30' : 'border-amber-500/30'
                }`}
              >
                {/* Activity Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                        isDelete
                          ? 'bg-red-500/15 border-red-500/40 text-red-300'
                          : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {isDelete ? (
                        <Trash2 className="w-3 h-3" />
                      ) : (
                        <Edit3 className="w-3 h-3" />
                      )}
                      {isDelete ? 'Deleted' : 'Edited'}
                    </span>

                    <span className="text-xs font-semibold text-cream">
                      @{log.actorUsername}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-dim uppercase">
                      {log.actorRole}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-cream/80">
                      <Laptop className="w-3.5 h-3.5 text-gold" />
                      {log.actorDeviceName}
                    </span>
                  </div>

                  <span className="text-[11px] font-mono text-dim">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>

                {/* Details Body */}
                {isDelete ? (
                  <div className="rounded-xl bg-red-950/20 border border-red-500/20 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-red-300 font-semibold">
                          Deleted Entry Details
                        </p>
                        <p className="text-sm sm:text-base font-bold text-cream mt-0.5">
                          {b.serviceName}{' '}
                          <span className="font-mono text-gold">×{b.qty}</span>
                        </p>
                        <p className="text-[11px] text-dim">
                          {b.category} · Rate {formatPKR(b.unitPrice)} ·{' '}
                          {b.paymentMode.toUpperCase()}
                          {b.discountAmount > 0
                            ? ` · Discount ${formatPKR(b.discountAmount)}`
                            : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-mono font-bold text-red-300 line-through">
                          {formatPKR(b.finalPrice)}
                        </span>
                      </div>
                    </div>

                    {b.note && (
                      <p className="text-xs text-cream/80 bg-[#040d1a]/70 rounded-lg px-2.5 py-1 inline-block">
                        Note: {b.note}
                      </p>
                    )}

                    <p className="text-[11px] text-dim pt-1 border-t border-white/5">
                      Originally logged by <span className="text-cream">@{b.username}</span> on{' '}
                      <span className="text-cream">{b.deviceName}</span> at{' '}
                      {formatDateTime(b.createdAt)}
                    </p>
                  </div>
                ) : (
                  a && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* BEFORE */}
                        <div className="rounded-xl bg-[#040d1a] border border-white/10 p-3 space-y-1.5 text-xs">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-dim">
                            Pehle (Before)
                          </span>
                          <p className="text-sm font-semibold text-cream/90">
                            {b.serviceName}{' '}
                            <span className="font-mono text-dim">×{b.qty}</span>
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-dim">
                            <span>Rate: {formatPKR(b.unitPrice)}</span>
                            <span>Discount: {formatPKR(b.discountAmount)}</span>
                            <span>Mode: {b.paymentMode.toUpperCase()}</span>
                          </div>
                          <p className="font-mono text-sm font-bold text-cream/80">
                            Total: {formatPKR(b.finalPrice)}
                          </p>
                          {b.note && (
                            <p className="text-[11px] text-dim truncate">Note: {b.note}</p>
                          )}
                        </div>

                        {/* AFTER */}
                        <div className="rounded-xl bg-amber-500/5 border border-amber-500/30 p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-gold inline-flex items-center gap-1">
                              <ArrowRight className="w-3 h-3" /> Edit Ke Baad (After)
                            </span>
                            {diffAmount !== 0 && (
                              <span
                                className={`font-mono text-[11px] font-bold ${
                                  diffAmount > 0 ? 'text-emerald-300' : 'text-red-300'
                                }`}
                              >
                                {diffAmount > 0 ? '+' : ''}
                                {formatPKR(diffAmount)}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-sm font-semibold ${
                              a.serviceName !== b.serviceName || a.qty !== b.qty
                                ? 'text-gold2'
                                : 'text-cream'
                            }`}
                          >
                            {a.serviceName}{' '}
                            <span className="font-mono text-gold">×{a.qty}</span>
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                            <span
                              className={
                                a.unitPrice !== b.unitPrice ? 'text-gold font-semibold' : 'text-dim'
                              }
                            >
                              Rate: {formatPKR(a.unitPrice)}
                            </span>
                            <span
                              className={
                                a.discountAmount !== b.discountAmount
                                  ? 'text-gold font-semibold'
                                  : 'text-dim'
                              }
                            >
                              Discount: {formatPKR(a.discountAmount)}
                            </span>
                            <span
                              className={
                                a.paymentMode !== b.paymentMode
                                  ? 'text-gold font-semibold'
                                  : 'text-dim'
                              }
                            >
                              Mode: {a.paymentMode.toUpperCase()}
                            </span>
                          </div>
                          <p
                            className={`font-mono text-sm font-bold ${
                              a.finalPrice !== b.finalPrice ? 'text-gold' : 'text-cream'
                            }`}
                          >
                            Total: {formatPKR(a.finalPrice)}
                          </p>
                          {a.note && (
                            <p
                              className={`text-[11px] truncate ${
                                a.note !== b.note ? 'text-gold' : 'text-dim'
                              }`}
                            >
                              Note: {a.note}
                            </p>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-dim px-1">
                        Original entry by <span className="text-cream">@{b.username}</span> on{' '}
                        <span className="text-cream">{b.deviceName}</span> at{' '}
                        {formatDateTime(b.createdAt)}
                      </p>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
