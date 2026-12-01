import React, { useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatPKR } from '../../lib/format';
import { createSaleEntry } from '../../lib/salesService';
import { PaymentMode, SaleDraft, ServiceItem } from '../../types';
import { SaleConfirmModal } from './SaleConfirmModal';

interface QuickSaleFormProps {
  services: ServiceItem[];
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

export const QuickSaleForm: React.FC<QuickSaleFormProps> = ({
  services,
  onSaved,
  onError,
}) => {
  const { user, device } = useAuth();
  const serviceInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);

  const activeServices = useMemo(
    () => services.filter((s) => s.active),
    [services]
  );

  const popularServices = useMemo(
    () =>
      QUICK_POPULAR_IDS.map((id) =>
        activeServices.find((s) => s.id === id)
      ).filter((s): s is ServiceItem => Boolean(s)),
    [activeServices]
  );

  const [serviceInput, setServiceInput] = useState('');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);

  const [qty, setQty] = useState<number>(1);
  const [unitPriceInput, setUnitPriceInput] = useState<string>('');
  const [discountedPriceInput, setDiscountedPriceInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [note, setNote] = useState('');

  const [pendingDraft, setPendingDraft] = useState<SaleDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  const isRateLocked = Boolean(
    selectedService &&
      !selectedService.isVariablePrice &&
      !selectedService.isEditableDefault &&
      selectedService.unitPrice > 0
  );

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

  const handleReviewClick = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = serviceInput.trim();
    if (!cleanName) {
      onError('Pehle kaam / service ka naam likhein ya list se select karein.');
      serviceInputRef.current?.focus();
      return;
    }

    if (unitPriceInput.trim() === '' || numericUnitPrice <= 0) {
      if (finalPrice <= 0) {
        onError('Rate / Price enter karein.');
        return;
      }
    }

    if (isDiscountHigherThanTotal) {
      onError(
        'Discounted price calculated price se zyada nahi ho sakti. Rate barhana ho to Custom/Editable rate use karein.'
      );
      return;
    }

    const effectiveCalculated =
      calculatedPrice > 0 ? calculatedPrice : finalPrice;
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

    setPendingDraft(draft);
  };

  const resetForm = () => {
    setServiceInput('');
    setSelectedService(null);
    setQty(1);
    setUnitPriceInput('');
    setDiscountedPriceInput('');
    setPaymentMode('cash');
    setNote('');
    setDropdownOpen(false);
    setTimeout(() => serviceInputRef.current?.focus(), 50);
  };

  const handleConfirmSave = async () => {
    if (!pendingDraft || !user || !device) return;
    setSubmitting(true);
    try {
      await createSaleEntry(pendingDraft, {
        deviceId: device.id,
        deviceName: device.name,
        userId: user.uid,
        username: user.username,
      });
      const msg = `Logged: ${pendingDraft.serviceName} ×${pendingDraft.qty} — ${formatPKR(pendingDraft.finalPrice)}`;
      setPendingDraft(null);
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

  return (
    <>
      <div className="glass-card rounded-2xl p-4 sm:p-6 shadow-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-cream flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-gold" /> Quick Sale Entry
            </h2>
            <p className="text-xs text-dim">
              Service type karein (suggestion se select karein ya custom kaam likhein)
            </p>
          </div>
          {serviceInput && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-dim hover:text-cream flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        {/* 1-Tap Quick Popular Services */}
        {popularServices.length > 0 && !selectedService && !serviceInput && (
          <div>
            <p className="text-[11px] uppercase tracking-wider text-dim mb-2 font-medium">
              Frequent Services (1-Tap)
            </p>
            <div className="flex flex-wrap gap-2">
              {popularServices.map((srv) => (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => selectCatalogService(srv)}
                  className="min-h-[38px] text-xs px-3 py-1.5 rounded-xl bg-[#040d1a] hover:bg-gold/15 active:scale-95 border border-white/10 hover:border-gold/40 text-cream/90 transition flex items-center gap-1.5"
                >
                  <span>{srv.name}</span>
                  <span className="text-[11px] font-mono text-gold">
                    {srv.unitPrice}
                    {srv.isEditableDefault ? '+' : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleReviewClick} className="space-y-4">
          {/* Service Search / Custom Input */}
          <div className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-dim">
                1. Kaam / Service Name *
              </label>
              {serviceInput.trim() && (
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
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
                placeholder="Type karein: photocopy, pvc, affidavit, spiral, ya koi custom kaam..."
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl pl-10 pr-10 py-3.5 text-base text-cream placeholder:text-dim/50 outline-none transition"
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
              <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-[#071628] border border-white/15 shadow-card max-h-64 overflow-y-auto divide-y divide-white/5">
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
                  <div className="px-4 py-3 text-xs text-sky-300 flex items-center justify-between">
                    <span>
                      No preset match —{' '}
                      <strong className="text-cream">"{serviceInput.trim()}"</strong> custom kaam ke taur par save hoga.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Row: Qty + Unit Rate + Calculated Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Qty */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                2. Quantity (Default 1)
              </label>
              <div className="flex items-center bg-[#040d1a] border border-white/15 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3.5 py-3 text-dim hover:text-cream hover:bg-white/5 transition"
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
                  className="px-3.5 py-3 text-dim hover:text-cream hover:bg-white/5 transition"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Unit Rate */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                3. Rate per Unit (Rs.)
              </label>
              <input
                ref={rateInputRef}
                type="number"
                min={0}
                inputMode="numeric"
                readOnly={isRateLocked}
                value={unitPriceInput}
                onChange={(e) => setUnitPriceInput(e.target.value)}
                placeholder={selectedService?.isVariablePrice ? 'Enter rate' : '0'}
                className={`w-full rounded-xl px-3.5 py-3 font-mono text-base font-semibold outline-none border transition ${
                  isRateLocked
                    ? 'bg-[#040d1a]/60 border-white/10 text-gold cursor-not-allowed'
                    : 'bg-[#040d1a] border-white/15 focus:border-gold text-cream'
                }`}
              />
              {selectedService?.isEditableDefault && (
                <p className="text-[11px] text-gold/80 mt-1">
                  Default rate editable hai (e.g. thick binding/standee)
                </p>
              )}
            </div>

            {/* Calculated Price */}
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Calculated Total
              </label>
              <div className="w-full rounded-xl px-3.5 py-3 bg-[#040d1a]/80 border border-white/10 font-mono text-base font-bold text-cream flex items-center justify-between">
                <span>{formatPKR(calculatedPrice)}</span>
                {selectedService && !selectedService.isVariablePrice && (
                  <span className="text-[10px] uppercase tracking-wider text-emerald-400">
                    Auto
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Row: Optional Discounted Price + Payment Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-dim">
                  4. Discounted Price (Optional)
                </label>
                {discountAmount > 0 && (
                  <span className="text-[11px] font-mono text-gold">
                    Discount: {formatPKR(discountAmount)}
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
                    ? `Optional (Default ${formatPKR(calculatedPrice)})`
                    : 'Optional final price'
                }
                className={`w-full bg-[#040d1a] border rounded-xl px-3.5 py-3 font-mono text-base text-cream placeholder:text-dim/50 outline-none transition ${
                  isDiscountHigherThanTotal
                    ? 'border-red-500/60 focus:border-red-400'
                    : 'border-white/15 focus:border-gold'
                }`}
              />
              {isDiscountHigherThanTotal && (
                <p className="text-[11px] text-red-300 mt-1">
                  Discounted price calculated amount se kam honi chahiye.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                5. Payment Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode('cash')}
                  className={`py-3 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition ${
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
                  className={`py-3 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition ${
                    paymentMode === 'online'
                      ? 'bg-sky-500/15 border-sky-500/60 text-sky-300'
                      : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
                  }`}
                >
                  <CreditCard className="w-4 h-4" /> Online
                </button>
              </div>
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label className="block text-xs font-medium text-dim mb-1.5">
              6. Note (Optional)
            </label>
            <input
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Customer name, size, reference..."
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-3 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none transition"
            />
          </div>

          {/* Final Payable Bar & Submit */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-white/10">
            <div className="flex items-center justify-between sm:block">
              <span className="text-xs text-dim">Final Payable Amount</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-mono font-bold text-gold">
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
              className="py-3.5 px-6 rounded-xl bg-gold hover:bg-gold2 text-navy font-bold text-sm shadow-glow transition flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" /> Review & Log Sale
            </button>
          </div>
        </form>
      </div>

      <SaleConfirmModal
        draft={pendingDraft}
        deviceName={device?.name || 'Counter Device'}
        username={user?.username || 'staff'}
        isReception={user?.role !== 'admin'}
        submitting={submitting}
        onCancel={() => setPendingDraft(null)}
        onConfirm={handleConfirmSave}
      />
    </>
  );
};
