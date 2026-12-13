import React, { useMemo, useRef, useState } from 'react';
import { Banknote, CheckCircle2, Smartphone, Sparkles, Zap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatPKR } from '../../lib/format';
import { createSaleEntry } from '../../lib/salesService';
import { PaymentMode, ServiceItem } from '../../types';

interface OneTapSaleFormProps {
  services: ServiceItem[];
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
  onOpenFullEntry?: () => void;
}

export const OneTapSaleForm: React.FC<OneTapSaleFormProps> = ({
  services,
  onSaved,
  onError,
  onOpenFullEntry,
}) => {
  const { user, device } = useAuth();
  const amountInputRef = useRef<HTMLInputElement>(null);

  const [amountInput, setAmountInput] = useState('');
  const [serviceInput, setServiceInput] = useState('');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [saving, setSaving] = useState(false);

  const activeServices = useMemo(
    () => services.filter((s) => s.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [services]
  );

  const suggestions = useMemo(() => {
    const q = serviceInput.trim().toLowerCase();
    if (!q) return activeServices.slice(0, 8);
    return activeServices
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          (s.aliases || []).some((a) => a.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [activeServices, serviceInput]);

  const parsedAmount = Number(amountInput);
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handlePickService = (srv: ServiceItem) => {
    setSelectedService(srv);
    setServiceInput(srv.name);
    setShowSuggestions(false);
    if (!amountInput && !srv.isVariablePrice && srv.unitPrice > 0) {
      setAmountInput(String(srv.unitPrice));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      onError('Amount enter karein (0 se zyada).');
      amountInputRef.current?.focus();
      return;
    }
    if (!user || !device) {
      onError('Device session ready nahi hai, page refresh karein.');
      return;
    }

    const trimmedService = serviceInput.trim();
    const matched =
      selectedService && selectedService.name.toLowerCase() === trimmedService.toLowerCase()
        ? selectedService
        : null;

    setSaving(true);
    try {
      const finalServiceName = trimmedService || 'General Sale';
      const outcome = await createSaleEntry(
        {
          serviceName: finalServiceName,
          serviceId: matched ? matched.id : null,
          category: matched ? matched.category : 'Counter Sale',
          isCustom: !matched,
          qty: 1,
          unitPrice: parsedAmount,
          calculatedPrice: parsedAmount,
          finalPrice: parsedAmount,
          discountAmount: 0,
          paymentMode,
          note: '',
        },
        {
          deviceId: device.id,
          deviceName: device.name,
          userId: user.uid,
          username: user.username,
        }
      );

      setAmountInput('');
      setServiceInput('');
      setSelectedService(null);
      setShowSuggestions(false);
      onSaved(
        outcome.queued
          ? `Sale queued offline, sync ho jayegi: ${finalServiceName} (${formatPKR(parsedAmount)})`
          : `Sale saved: ${finalServiceName} (${formatPKR(parsedAmount)})`
      );
      setTimeout(() => amountInputRef.current?.focus(), 20);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Sale save nahi ho saki.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-card rounded-2xl p-4 sm:p-6 space-y-4 max-w-xl mx-auto"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center">
            <Zap className="w-4 h-4 text-gold fill-gold" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-cream leading-tight">
              1-Tap Sale
            </h2>
            <p className="text-[11px] text-dim">Amount likhein aur Save Sale tap karein</p>
          </div>
        </div>

        {onOpenFullEntry && (
          <button
            type="button"
            onClick={onOpenFullEntry}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-dim hover:text-cream flex items-center gap-1 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-gold" />
            <span>Full Entry</span>
          </button>
        )}
      </div>

      {/* 1. Primary Amount Field */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wider text-gold">
          Amount (PKR) *
        </label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-mono font-bold text-dim">
            Rs.
          </span>
          <input
            ref={amountInputRef}
            type="number"
            inputMode="decimal"
            min="1"
            step="any"
            autoFocus
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0"
            className="w-full pl-14 pr-4 py-4 rounded-xl bg-[#040d1a] border border-white/15 focus:border-gold focus:outline-none text-2xl sm:text-3xl font-mono font-bold text-cream placeholder:text-dim/40 transition"
          />
        </div>
      </div>

      {/* 2. Optional Service Field */}
      <div className="space-y-1.5 relative">
        <label className="text-xs font-semibold uppercase tracking-wider text-dim">
          Service <span className="text-dim/60 normal-case font-normal">(Optional)</span>
        </label>
        <input
          type="text"
          value={serviceInput}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
          onChange={(e) => {
            setServiceInput(e.target.value);
            setSelectedService(null);
            setShowSuggestions(true);
          }}
          placeholder="Optional: Photocopy, Color Print, Stamp..."
          className="w-full px-3.5 py-3 rounded-xl bg-[#040d1a] border border-white/10 focus:border-gold focus:outline-none text-sm text-cream placeholder:text-dim/50 transition"
        />

        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded-xl bg-[#071528] border border-white/15 shadow-2xl divide-y divide-white/5">
            {suggestions.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handlePickService(srv);
                }}
                className="w-full px-3.5 py-2.5 text-left hover:bg-gold/10 flex items-center justify-between gap-2 text-xs transition"
              >
                <span className="text-cream font-medium truncate">{srv.name}</span>
                <span className="font-mono text-gold shrink-0">
                  {srv.isVariablePrice ? 'Custom' : formatPKR(srv.unitPrice)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Compact Cash / Online toggle */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setPaymentMode('cash')}
          className={`py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
            paymentMode === 'cash'
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
          }`}
        >
          <Banknote className="w-4 h-4" />
          <span>Cash</span>
        </button>
        <button
          type="button"
          onClick={() => setPaymentMode('online')}
          className={`py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
            paymentMode === 'online'
              ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
              : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Online</span>
        </button>
      </div>

      {/* 3. Save Sale */}
      <button
        type="submit"
        disabled={saving || !isValidAmount}
        className="w-full btn-gold py-3.5 rounded-xl text-sm sm:text-base font-bold flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed transition active:scale-[0.99]"
      >
        <CheckCircle2 className="w-5 h-5" />
        <span>
          {saving
            ? 'Saving...'
            : isValidAmount
            ? `Save Sale · ${formatPKR(parsedAmount)}`
            : 'Save Sale'}
        </span>
      </button>
    </form>
  );
};
