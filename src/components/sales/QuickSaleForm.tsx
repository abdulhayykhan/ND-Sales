import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Minus,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatPKR } from '../../lib/format';
import { createSaleEntry } from '../../lib/salesService';
import { PaymentMode, SaleDraft, SaleEntry, ServiceItem } from '../../types';

interface QuickSaleFormProps {
  services: ServiceItem[];
  recentSales?: SaleEntry[];
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}

const QUICK_POPULAR_IDS = [
  'photocopy-a4',
  'bw-print-a4',
  'color-print-a4',
  'lamination-soft',
  'lamination-hard',
  'passport-pics',
  'nadra-biometric',
  'pvc-card',
  'spiral-binding',
];

const QUICK_QTY_PRESETS = [2, 5, 10, 20, 50];
const EXPRESS_MODE_KEY = 'nd_sales_express_mode';

export const QuickSaleForm: React.FC<QuickSaleFormProps> = ({
  services,
  recentSales = [],
  onSaved,
  onError,
}) => {
  const { user, device } = useAuth();
  const serviceInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);

  const [expressMode, setExpressMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(EXPRESS_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [lastLoggedDraft, setLastLoggedDraft] = useState<SaleDraft | null>(null);

  const activeServices = useMemo(
    () => services.filter((s) => s.active),
    [services]
  );

  // Rank frequent services by real usage in recentSales, backfilled with shop defaults
  const popularServices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of recentSales) {
      if (s.serviceId) {
        counts.set(s.serviceId, (counts.get(s.serviceId) || 0) + 1);
      }
    }

    const byId = new Map(activeServices.map((s) => [s.id, s]));
    const rankedIds = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
      .filter((id) => byId.has(id));

    const combined: ServiceItem[] = [];
    const seen = new Set<string>();

    for (const id of [...rankedIds, ...QUICK_POPULAR_IDS]) {
      if (seen.has(id)) continue;
      const srv = byId.get(id);
      if (srv) {
        seen.add(id);
        combined.push(srv);
      }
      if (combined.length >= 9) break;
    }
    return combined;
  }, [activeServices, recentSales]);

  const repeatCandidate: SaleDraft | null = useMemo(() => {
    if (lastLoggedDraft) return lastLoggedDraft;
    const latest = recentSales[0];
    if (!latest) return null;
    return {
      serviceName: latest.serviceName,
      serviceId: latest.serviceId,
      category: latest.category,
      isCustom: latest.isCustom,
      qty: latest.qty,
      unitPrice: latest.unitPrice,
      calculatedPrice: latest.calculatedPrice,
      finalPrice: latest.finalPrice,
      discountAmount: latest.discountAmount,
      paymentMode: latest.paymentMode,
      note: latest.note,
    };
  }, [lastLoggedDraft, recentSales]);

  const [serviceInput, setServiceInput] = useState('');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);

  const [qty, setQty] = useState<number>(1);
  const [unitPriceInput, setUnitPriceInput] = useState<string>('');
  const [discountedPriceInput, setDiscountedPriceInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Global keyboard shortcut: press "/" outside inputs to focus Service search
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      serviceInputRef.current?.focus();
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  const toggleExpressMode = () => {
    setExpressMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(EXPRESS_MODE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const suggestions = useMemo(() => {
    const q = serviceInput.trim().toLowerCase();
    if (!q) return activeServices.slice(0, 12);

    const scored = activeServices
      .map((srv) => {
        const nameLower = srv.name.toLowerCase();
        const catLower = srv.category.toLowerCase();
        const aliases = (srv.aliases || []).map((a) => a.toLowerCase());

        let score = 0;
        if (nameLower === q) score = 100;
        else if (nameLower.startsWith(q)) score = 80;
        else if (aliases.some((a) => a.startsWith(q))) score = 70;
        else if (nameLower.includes(q)) score = 50;
        else if (aliases.some((a) => a.includes(q))) score = 40;
        else if (catLower.includes(q)) score = 20;

        return { srv, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.srv.sortOrder - b.srv.sortOrder);

    return scored.slice(0, 10).map((x) => x.srv);
  }, [activeServices, serviceInput]);

  const submitDraft = async (draft: SaleDraft, prefix = 'Saved') => {
    if (submitting || !user || !device) return;
    setSubmitting(true);
    try {
      await createSaleEntry(draft, {
        deviceId: device.id,
        deviceName: device.name,
        userId: user.uid,
        username: user.username,
      });
      setLastLoggedDraft(draft);
      const msg = `${prefix}: ${draft.serviceName} ×${draft.qty} — ${formatPKR(draft.finalPrice)}`;
      resetForm();
      onSaved(msg);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Entry save nahi ho saki. Dobara try karein.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectCatalogService = (srv: ServiceItem) => {
    setSelectedService(srv);
    setServiceInput(srv.name);
    setDropdownOpen(false);
    setHighlightIndex(0);
    if (srv.isVariablePrice) {
      setUnitPriceInput('');
      setTimeout(() => rateInputRef.current?.focus(), 60);
    } else {
      setUnitPriceInput(String(srv.unitPrice));
    }
    setDiscountedPriceInput('');
  };

  const handlePopularTap = (srv: ServiceItem) => {
    if (expressMode && !srv.isVariablePrice && srv.unitPrice > 0) {
      const draft: SaleDraft = {
        serviceName: srv.name,
        serviceId: srv.id,
        category: srv.category,
        isCustom: false,
        qty: 1,
        unitPrice: srv.unitPrice,
        calculatedPrice: srv.unitPrice,
        finalPrice: srv.unitPrice,
        discountAmount: 0,
        paymentMode,
        note: '',
      };
      void submitDraft(draft, '⚡ Express Saved');
      return;
    }
    selectCatalogService(srv);
  };

  const handleRepeatLast = () => {
    if (!repeatCandidate || submitting) return;
    void submitDraft(repeatCandidate, '🔁 Repeated');
  };

  const handleServiceTextChange = (val: string) => {
    setServiceInput(val);
    setDropdownOpen(true);
    setHighlightIndex(0);
    if (selectedService && val.trim() !== selectedService.name) {
      setSelectedService(null);
      setUnitPriceInput('');
      setDiscountedPriceInput('');
    }
  };

  const handleServiceKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && dropdownOpen && !selectedService) {
      const target = suggestions[highlightIndex];
      if (target && serviceInput.trim().length > 0) {
        e.preventDefault();
        selectCatalogService(target);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const numericUnitPrice = Math.max(0, Number(unitPriceInput) || 0);
  const safeQty = Math.max(1, Math.floor(qty) || 1);
  const calculatedPrice = Math.round(numericUnitPrice * safeQty);

  const hasDiscountInput = discountedPriceInput.trim() !== '';
  const parsedDiscounted = hasDiscountInput
    ? Math.max(0, Number(discountedPriceInput) || 0)
    : calculatedPrice;

  const isDiscountHigherThanTotal =
    hasDiscountInput && parsedDiscounted > calculatedPrice && calculatedPrice > 0;

  const finalPrice = hasDiscountInput ? Math.round(parsedDiscounted) : calculatedPrice;
  const discountAmount = Math.max(0, calculatedPrice - finalPrice);

  const resetForm = () => {
    setServiceInput('');
    setSelectedService(null);
    setQty(1);
    setUnitPriceInput('');
    setDiscountedPriceInput('');
    setPaymentMode('cash');
    setNote('');
    setExtrasOpen(false);
    setDropdownOpen(false);
    setTimeout(() => serviceInputRef.current?.focus(), 50);
  };

  const handleDirectSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !user || !device) return;

    const cleanName = serviceInput.trim();
    if (!cleanName) {
      onError('Pehle kaam / service ka naam likhein ya list se select karein.');
      serviceInputRef.current?.focus();
      return;
    }

    if ((unitPriceInput.trim() === '' || numericUnitPrice <= 0) && finalPrice <= 0) {
      onError('Rate / Price enter karein.');
      rateInputRef.current?.focus();
      return;
    }

    if (isDiscountHigherThanTotal) {
      onError(
        'Discounted price calculated price se kam honi chahiye. Zyada ke liye upar Rate edit kar dein.'
      );
      return;
    }

    const effectiveCalculated = calculatedPrice > 0 ? calculatedPrice : finalPrice;
    const effectiveUnit =
      numericUnitPrice > 0
        ? numericUnitPrice
        : Math.round(effectiveCalculated / safeQty);

    const draft: SaleDraft = {
      serviceName: cleanName,
      serviceId: selectedService ? selectedService.id : null,
      category: selectedService ? selectedService.category : 'Custom',
      isCustom: !selectedService,
      qty: safeQty,
      unitPrice: effectiveUnit,
      calculatedPrice: effectiveCalculated,
      finalPrice,
      discountAmount: Math.max(0, effectiveCalculated - finalPrice),
      paymentMode,
      note: note.trim(),
    };

    await submitDraft(draft, 'Saved');
  };

  return (
    <div className="glass-card rounded-2xl p-3.5 sm:p-6 shadow-card space-y-3.5 sm:space-y-4">
      {/* Header + Express Mode Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-cream flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-gold shrink-0" />
            <span>Quick Sale Entry</span>
          </h2>
          <p className="text-[11px] text-dim hidden sm:block">
            Service select karein ya custom likhein · <span className="font-mono text-cream/80">Enter</span> to save · <span className="font-mono text-cream/80">/</span> to search
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleExpressMode}
            title="On karne par Frequent Service tap karte hi 1-tap mein save ho jati hai"
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition ${
              expressMode
                ? 'bg-gold/20 border-gold text-gold2 shadow-glow'
                : 'bg-[#040d1a] border-white/15 text-dim hover:text-cream'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${expressMode ? 'text-gold fill-gold' : ''}`} />
            <span>1-Tap {expressMode ? 'ON' : 'OFF'}</span>
          </button>

          {serviceInput && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-dim hover:text-cream flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/5 border border-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 1-Tap Repeat Last Entry */}
      {repeatCandidate && !serviceInput && (
        <button
          type="button"
          disabled={submitting}
          onClick={handleRepeatLast}
          className="w-full rounded-xl bg-gold/10 hover:bg-gold/20 active:scale-[0.99] disabled:opacity-60 border border-gold/30 px-3 py-2 flex items-center justify-between gap-2 text-left transition"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Repeat className="w-3.5 h-3.5 text-gold shrink-0" />
            <span className="text-xs text-cream truncate">
              Repeat: <strong className="text-gold2">{repeatCandidate.serviceName}</strong>{' '}
              <span className="font-mono">×{repeatCandidate.qty}</span>
            </span>
          </div>
          <span className="text-xs font-mono font-bold text-gold shrink-0">
            {formatPKR(repeatCandidate.finalPrice)} ({repeatCandidate.paymentMode})
          </span>
        </button>
      )}

      {/* 1-Tap Popular / Top Used Services */}
      {popularServices.length > 0 && !selectedService && !serviceInput && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[11px] uppercase tracking-wider text-dim font-medium">
              {expressMode ? '⚡ Tap to Save Instantly (Qty 1)' : 'Frequent Services (1-Tap)'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {popularServices.map((srv) => (
              <button
                key={srv.id}
                type="button"
                disabled={submitting}
                onClick={() => handlePopularTap(srv)}
                className={`min-h-[36px] text-xs px-2.5 py-1.5 rounded-xl active:scale-95 border transition flex items-center gap-1.5 ${
                  expressMode && !srv.isVariablePrice && srv.unitPrice > 0
                    ? 'bg-gold/10 hover:bg-gold/20 border-gold/35 text-cream'
                    : 'bg-[#040d1a] hover:bg-gold/15 border-white/10 hover:border-gold/40 text-cream/90'
                }`}
              >
                {expressMode && !srv.isVariablePrice && srv.unitPrice > 0 && (
                  <Zap className="w-3 h-3 text-gold shrink-0" />
                )}
                <span>{srv.name}</span>
                <span className="text-[11px] font-mono text-gold">
                  {srv.isVariablePrice ? 'Manual' : `${srv.unitPrice}${srv.isEditableDefault ? '+' : ''}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleDirectSave} className="space-y-3">
        {/* Service Search / Custom Input */}
        <div className="relative">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-dim">
              1. Kaam / Service Name *
            </label>
            {serviceInput.trim() && (
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  selectedService
                    ? 'bg-gold/15 text-gold2 border border-gold/30'
                    : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                }`}
              >
                {selectedService ? selectedService.category : 'Custom Work'}
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={serviceInputRef}
              type="text"
              value={serviceInput}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
              onChange={(e) => handleServiceTextChange(e.target.value)}
              onKeyDown={handleServiceKeyDown}
              placeholder="Type: photocopy, pvc, affidavit, spiral, ya custom..."
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl pl-10 pr-10 py-3 text-base text-cream placeholder:text-dim/50 outline-none transition"
            />
            {serviceInput && (
              <button
                type="button"
                onClick={() => {
                  setServiceInput('');
                  setSelectedService(null);
                  setUnitPriceInput('');
                  setDiscountedPriceInput('');
                  serviceInputRef.current?.focus();
                }}
                aria-label="Clear service input"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-dim hover:text-cream p-1"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Autocomplete Dropdown */}
          {dropdownOpen && (
            <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-[#071628] border border-white/15 shadow-card max-h-60 overflow-y-auto divide-y divide-white/5">
              {suggestions.length > 0 ? (
                suggestions.map((srv, idx) => (
                  <button
                    key={srv.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectCatalogService(srv);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition ${
                      idx === highlightIndex
                        ? 'bg-gold/15 text-cream'
                        : 'hover:bg-white/5 text-cream/90'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{srv.name}</p>
                      <p className="text-[11px] text-dim flex items-center gap-1">
                        <Tag className="w-3 h-3 text-gold/70" />
                        {srv.category}
                        {srv.unitLabel ? ` · per ${srv.unitLabel}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#040d1a] border border-white/10 text-gold">
                      {srv.isVariablePrice
                        ? 'Manual'
                        : `Rs. ${srv.unitPrice.toLocaleString('en-PK')}${srv.isEditableDefault ? '+' : ''}`}
                    </span>
                  </button>
                ))
              ) : (
                <div className="px-4 py-3 text-xs text-sky-300">
                  No preset match —{' '}
                  <strong className="text-cream">"{serviceInput.trim()}"</strong> custom kaam ke taur par save hoga.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compact 2-Column Row on Mobile & Desktop: Qty + Editable Rate */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {/* Qty + Quick Presets */}
          <div>
            <label className="block text-xs font-medium text-dim mb-1">
              2. Quantity
            </label>
            <div className="flex items-center bg-[#040d1a] border border-white/15 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-3 py-2.5 text-dim hover:text-cream hover:bg-white/5 transition"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full bg-transparent text-center font-mono text-base font-bold text-cream py-2.5 outline-none"
              />
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="px-3 py-2.5 text-dim hover:text-cream hover:bg-white/5 transition"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-1 mt-1.5 overflow-x-auto no-scrollbar">
              {QUICK_QTY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQty(preset)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border transition shrink-0 ${
                    qty === preset
                      ? 'bg-gold/20 border-gold text-gold2'
                      : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
                  }`}
                >
                  ×{preset}
                </button>
              ))}
            </div>
          </div>

          {/* Editable Unit Rate */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-dim">
                3. Rate (Editable)
              </label>
              {calculatedPrice > 0 && (
                <span className="text-[10px] font-mono text-emerald-300">
                  ={formatPKR(calculatedPrice)}
                </span>
              )}
            </div>
            <input
              ref={rateInputRef}
              type="number"
              min={0}
              inputMode="numeric"
              value={unitPriceInput}
              onChange={(e) => setUnitPriceInput(e.target.value)}
              placeholder={selectedService?.isVariablePrice ? 'Enter rate' : '0'}
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 font-mono text-base font-semibold text-gold outline-none transition"
            />
            <p className="text-[10px] text-dim mt-1.5 truncate">
              Per unit rate (editable)
            </p>
          </div>
        </div>

        {/* Compact Payment Toggle + Collapsible Discount/Note */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="grid grid-cols-2 gap-1.5 flex-1 min-w-[190px]">
            <button
              type="button"
              onClick={() => setPaymentMode('cash')}
              className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                paymentMode === 'cash'
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                  : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
              }`}
            >
              <Banknote className="w-4 h-4" /> Cash
            </button>
            <button
              type="button"
              onClick={() => setPaymentMode('online')}
              className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                paymentMode === 'online'
                  ? 'bg-sky-500/15 border-sky-500/60 text-sky-300'
                  : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
              }`}
            >
              <CreditCard className="w-4 h-4" /> Online
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExtrasOpen((o) => !o)}
            className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              extrasOpen || discountAmount > 0 || note.trim()
                ? 'bg-gold/15 border-gold/40 text-gold2'
                : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
            }`}
          >
            <span>+ Discount / Note</span>
            {extrasOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Collapsible Discount & Note */}
        {extrasOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-dim">
                  Discounted Price (Optional)
                </label>
                {discountAmount > 0 && (
                  <span className="text-[11px] font-mono text-gold">
                    -{formatPKR(discountAmount)}
                  </span>
                )}
              </div>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={discountedPriceInput}
                onChange={(e) => setDiscountedPriceInput(e.target.value)}
                placeholder={
                  calculatedPrice > 0
                    ? `Default ${formatPKR(calculatedPrice)}`
                    : 'Final discounted price'
                }
                className={`w-full bg-[#040d1a] border rounded-xl px-3.5 py-2.5 font-mono text-base text-cream placeholder:text-dim/50 outline-none transition ${
                  isDiscountHigherThanTotal
                    ? 'border-red-500/60 focus:border-red-400'
                    : 'border-white/15 focus:border-gold'
                }`}
              />
              {isDiscountHigherThanTotal && (
                <p className="text-[11px] text-red-300 mt-1">
                  Calculated amount se kam honi chahiye.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-dim mb-1">
                Note (Optional)
              </label>
              <input
                type="text"
                maxLength={140}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Customer name, size, reference..."
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none transition"
              />
            </div>
          </div>
        )}

        {/* Final Payable Bar & Direct Save */}
        <div className="pt-2.5 flex items-center justify-between gap-3 border-t border-white/10">
          <div>
            <span className="text-[11px] text-dim block">Final Amount</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-mono font-bold text-gold">
                {formatPKR(finalPrice)}
              </span>
              {discountAmount > 0 && (
                <span className="text-xs font-mono line-through text-dim">
                  {formatPKR(calculatedPrice)}
                </span>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="py-3 px-5 sm:px-7 rounded-xl bg-gold hover:bg-gold2 active:scale-[0.98] disabled:opacity-60 text-navy font-bold text-sm shadow-glow transition flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : 'Save Sale'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
