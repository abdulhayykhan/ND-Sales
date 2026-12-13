import React, { useMemo, useRef, useState } from 'react';
import {
  PlusCircle,
  Receipt,
  ShoppingBag,
  Trash2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DatePreset, formatDateTime, formatPKR } from '../../lib/format';
import { createOutflowEntry, deleteOutflowEntry } from '../../lib/salesService';
import { OutflowEntry, OutflowType } from '../../types';

interface OutflowTabViewProps {
  type: OutflowType;
  entries: OutflowEntry[];
  loading: boolean;
  datePreset: DatePreset;
  onDatePresetChange: (preset: DatePreset) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

const OUTFLOW_CONFIG: Record<
  OutflowType,
  {
    title: string;
    subtitle: string;
    labelTitle: string;
    labelPlaceholder: string;
    amountTitle: string;
    buttonLabel: string;
    emptyText: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  expense: {
    title: 'Expenses',
    subtitle: 'Rozana ke expenses: description aur amount add karein',
    labelTitle: 'Description',
    labelPlaceholder: 'e.g. Chai, Electricity Bill, Cleaning, Transport...',
    amountTitle: 'Amount (PKR)',
    buttonLabel: 'Add Expense',
    emptyText: 'Is period mein koi expense record nahi hai.',
    icon: Receipt,
  },
  purchase: {
    title: 'Purchases',
    subtitle: 'Shop ke liye jo item purchase karein uska naam aur amount',
    labelTitle: 'Item Purchased',
    labelPlaceholder: 'e.g. A4 Rim Paper, Ink Bottle, Lamination Pouch...',
    amountTitle: 'Amount (PKR)',
    buttonLabel: 'Add Purchase',
    emptyText: 'Is period mein koi purchase record nahi hai.',
    icon: ShoppingBag,
  },
  maintenance: {
    title: 'Machine Maintenance',
    subtitle: 'Printer / photocopier / machine par kia kaam hua aur kitna kharch',
    labelTitle: 'Maintenance Work',
    labelPlaceholder: 'e.g. Photocopier Drum Change, Plotter Head Clean...',
    amountTitle: 'Amount (PKR)',
    buttonLabel: 'Add Maintenance',
    emptyText: 'Is period mein koi machine maintenance record nahi hai.',
    icon: Wrench,
  },
  wage: {
    title: 'Wages',
    subtitle: 'Staff ya worker ka naam aur wage amount record karein',
    labelTitle: 'Person Name',
    labelPlaceholder: 'e.g. Ali, Bilal, Helper...',
    amountTitle: 'Wage (PKR)',
    buttonLabel: 'Add Wage',
    emptyText: 'Is period mein koi wage record nahi hai.',
    icon: UserCheck,
  },
};

export const OutflowTabView: React.FC<OutflowTabViewProps> = ({
  type,
  entries,
  loading,
  datePreset,
  onDatePresetChange,
  onSuccess,
  onError,
}) => {
  const { user, device } = useAuth();
  const cfg = OUTFLOW_CONFIG[type];
  const Icon = cfg.icon;
  // Wage entries are Admin-only to read. Reception can still record a wage,
  // but the records list and total stay hidden for them.
  const wageHidden = type === 'wage' && user?.role !== 'admin';
  const labelRef = useRef<HTMLInputElement>(null);

  const [label, setLabel] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(
    () => entries.filter((e) => e.type === type),
    [entries, type]
  );

  const totalAmount = useMemo(
    () => filtered.reduce((sum, e) => sum + e.amount, 0),
    [filtered]
  );

  const parsedAmount = Number(amountInput);
  const canSubmit =
    label.trim().length > 0 && Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      onError(`${cfg.labelTitle} enter karein.`);
      labelRef.current?.focus();
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      onError('Valid amount enter karein (0 se zyada).');
      return;
    }
    if (!user || !device) {
      onError('Device session ready nahi hai.');
      return;
    }

    setSaving(true);
    try {
      const cleanLabel = label.trim();
      const outcome = await createOutflowEntry(
        {
          type,
          label: cleanLabel,
          amount: parsedAmount,
        },
        {
          deviceId: device.id,
          deviceName: device.name,
          userId: user.uid,
          username: user.username,
        }
      );
      setLabel('');
      setAmountInput('');
      onSuccess(
        wageHidden
          ? outcome.queued
            ? `Wage recorded for Admin: ${cleanLabel} (${formatPKR(parsedAmount)}) queued offline, sync ho jayegi`
            : `Wage recorded for Admin: ${cleanLabel} (${formatPKR(parsedAmount)})`
          : outcome.queued
            ? `${cfg.title}: ${cleanLabel} (${formatPKR(parsedAmount)}) queued offline, sync ho jayegi`
            : `${cfg.title}: ${cleanLabel} (${formatPKR(parsedAmount)}) saved`
      );
      setTimeout(() => labelRef.current?.focus(), 20);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Entry save nahi ho saki.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: OutflowEntry) => {
    if (
      !window.confirm(
        `Delete ${cfg.title} entry "${entry.label}" (${formatPKR(entry.amount)})? Ye wapas nahi aayegi.`
      )
    ) {
      return;
    }
    setDeletingId(entry.id);
    try {
      await deleteOutflowEntry(entry.id);
      onSuccess(`Deleted: ${entry.label} (${formatPKR(entry.amount)})`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete nahi ho saka.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Add Form */}
      <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-gold" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-cream leading-tight">
                {cfg.title}
              </h2>
              <p className="text-[11px] text-dim">{cfg.subtitle}</p>
            </div>
          </div>

          {!wageHidden && (
            <div className="text-right shrink-0">
              <p className="text-[10px] uppercase tracking-wider text-dim">Total</p>
              <p className="text-sm sm:text-base font-mono font-bold text-gold">
                {formatPKR(totalAmount)}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7 space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-dim">
              {cfg.labelTitle} *
            </label>
            <input
              ref={labelRef}
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={cfg.labelPlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040d1a] border border-white/10 focus:border-gold focus:outline-none text-sm text-cream placeholder:text-dim/50"
            />
          </div>

          <div className="sm:col-span-5 space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-dim">
              {cfg.amountTitle} *
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040d1a] border border-white/10 focus:border-gold focus:outline-none text-sm font-mono font-bold text-cream placeholder:text-dim/40"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !canSubmit}
          className="w-full btn-gold py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{saving ? 'Saving...' : cfg.buttonLabel}</span>
        </button>
      </form>

      {/* Wage records are Admin-only for reception */}
      {wageHidden ? (
        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-dim text-center py-2">
            Wage entries sirf Admin ko nazar aati hain. Aap wage record kar
            sakte hain, wo Admin ke paas save ho jayegi.
          </p>
        </div>
      ) : (
      <>
      {/* Date Filter & Entries List */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-dim">
            {cfg.title} Records ({filtered.length})
          </h3>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#040d1a] border border-white/10">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onDatePresetChange(p.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  datePreset === p.id
                    ? 'bg-gold text-navy'
                    : 'text-dim hover:text-cream'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-dim py-6 text-center">Loading records...</p>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-dim py-6 text-center">{cfg.emptyText}</p>
        ) : (
          <div className="divide-y divide-white/5">
            {filtered.map((entry) => (
              <div
                key={entry.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-cream truncate">
                    {entry.label}
                  </p>
                  <p className="text-[11px] text-dim">
                    {formatDateTime(entry.createdAt)} · {entry.deviceName} (@{entry.username})
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-sm text-gold">
                    {formatPKR(entry.amount)}
                  </span>
                  {user?.role === 'admin' && (
                    <button
                      type="button"
                      disabled={deletingId === entry.id}
                      onClick={() => handleDelete(entry)}
                      aria-label="Delete entry"
                      className="p-1.5 rounded-lg text-dim hover:text-red-300 hover:bg-red-500/10 transition disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};
