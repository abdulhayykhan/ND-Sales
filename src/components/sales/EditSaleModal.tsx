import React, { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';
import { SERVICE_CATEGORIES } from '../../data/defaultServices';
import { formatPKR } from '../../lib/format';
import { updateSaleEntry } from '../../lib/salesService';
import { AuditActor, PaymentMode, SaleEntry } from '../../types';

interface EditSaleModalProps {
  sale: SaleEntry | null;
  actor: AuditActor;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const EditSaleModal: React.FC<EditSaleModalProps> = ({
  sale,
  actor,
  onClose,
  onSuccess,
  onError,
}) => {
  const [serviceName, setServiceName] = useState('');
  const [category, setCategory] = useState('Custom');
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [finalPriceInput, setFinalPriceInput] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sale) return;
    setServiceName(sale.serviceName);
    setCategory(sale.category);
    setQty(sale.qty);
    setUnitPrice(sale.unitPrice);
    setFinalPriceInput(
      sale.discountAmount > 0 ? String(sale.finalPrice) : ''
    );
    setPaymentMode(sale.paymentMode);
    setNote(sale.note || '');
  }, [sale]);

  if (!sale) return null;

  const calculatedPrice = Math.max(0, Math.round(unitPrice * Math.max(1, qty)));
  const finalPrice =
    finalPriceInput.trim() !== ''
      ? Math.max(0, Math.round(Number(finalPriceInput) || 0))
      : calculatedPrice;
  const discountAmount = Math.max(0, calculatedPrice - finalPrice);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim()) {
      onError('Service name khali nahi ho sakta.');
      return;
    }
    if (finalPrice > calculatedPrice && calculatedPrice > 0) {
      onError('Final discounted price calculated price se zyada nahi ho sakti.');
      return;
    }

    setSaving(true);
    try {
      await updateSaleEntry(
        sale,
        {
          serviceName,
          category,
          qty: Math.max(1, Math.floor(qty) || 1),
          unitPrice: Math.max(0, unitPrice),
          calculatedPrice,
          finalPrice,
          discountAmount,
          paymentMode,
          note,
        },
        actor
      );
      onSuccess('Sale entry updated successfully.');
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-lg w-full glass-card rounded-2xl p-5 sm:p-6 shadow-card border border-gold/30 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-mono text-gold uppercase">
              Edit Entry
            </span>
            <h3 className="text-lg font-bold text-cream">Update Sale Entry</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-dim hover:text-cream"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs text-dim mb-1">Service / Work Name</label>
            <input
              type="text"
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-cream outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-dim mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-sm text-cream outline-none"
              >
                {[...SERVICE_CATEGORIES, 'Custom', 'Counter Sale'].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-dim mb-1">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-sm text-cream outline-none"
              >
                <option value="cash">Cash</option>
                <option value="online">Online</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-dim mb-1">Qty</label>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-base sm:text-sm font-mono text-cream outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-dim mb-1">Unit Price</label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={unitPrice}
                onChange={(e) => setUnitPrice(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-base sm:text-sm font-mono text-cream outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-dim mb-1">
                Discounted
              </label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={finalPriceInput}
                onChange={(e) => setFinalPriceInput(e.target.value)}
                placeholder={String(calculatedPrice)}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-base sm:text-sm font-mono text-cream outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-dim mb-1">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-cream outline-none"
            />
          </div>

          <div className="rounded-xl bg-[#040d1a] border border-white/10 px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="text-dim">
              Calculated: {formatPKR(calculatedPrice)} · Discount:{' '}
              {formatPKR(discountAmount)}
            </span>
            <span className="text-base font-mono font-bold text-gold">
              {formatPKR(finalPrice)}
            </span>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-white/15 text-xs font-semibold text-dim hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-gold hover:bg-gold2 disabled:opacity-60 text-navy text-xs font-bold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
