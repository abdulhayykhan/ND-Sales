import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Banknote,
  Check,
  CreditCard,
  Laptop,
  Tag,
  X,
} from 'lucide-react';
import { formatPKR } from '../../lib/format';
import { SaleDraft } from '../../types';

interface SaleConfirmModalProps {
  draft: SaleDraft | null;
  deviceName: string;
  username: string;
  isReception: boolean;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const SaleConfirmModal: React.FC<SaleConfirmModalProps> = ({
  draft,
  deviceName,
  username,
  isReception,
  submitting,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft, submitting, onCancel]);

  if (!draft) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full glass-card rounded-2xl p-6 shadow-card border border-gold/30 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-gold">
              Verify Before Saving
            </span>
            <h3 className="text-lg font-bold text-cream mt-0.5">
              Confirm Sale Entry
            </h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-dim hover:text-cream"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Card */}
        <div className="rounded-xl bg-[#040d1a] border border-white/10 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-dim">Work / Service</p>
              <p className="text-base font-semibold text-cream mt-0.5">
                {draft.serviceName}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-dim">
                  <Tag className="w-3 h-3 text-gold" /> {draft.category}
                </span>
                {draft.isCustom && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300">
                    Custom
                  </span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-dim">Qty</p>
              <p className="text-lg font-mono font-bold text-cream">×{draft.qty}</p>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-dim">
              <span>Unit Rate × Qty</span>
              <span className="font-mono">
                {formatPKR(draft.unitPrice)} × {draft.qty} ={' '}
                {formatPKR(draft.calculatedPrice)}
              </span>
            </div>

            {draft.discountAmount > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Discount Applied</span>
                <span className="font-mono">- {formatPKR(draft.discountAmount)}</span>
              </div>
            )}

            <div className="flex justify-between items-center pt-1.5 border-t border-white/10">
              <span className="font-semibold text-cream">Final Payable</span>
              <span className="text-2xl font-mono font-bold text-gold">
                {formatPKR(draft.finalPrice)}
              </span>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                draft.paymentMode === 'cash'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
              }`}
            >
              {draft.paymentMode === 'cash' ? (
                <Banknote className="w-3.5 h-3.5" />
              ) : (
                <CreditCard className="w-3.5 h-3.5" />
              )}
              {draft.paymentMode === 'cash' ? 'Cash Payment' : 'Online Payment'}
            </span>

            <span className="inline-flex items-center gap-1.5 text-dim">
              <Laptop className="w-3.5 h-3.5 text-gold" />
              {deviceName} (@{username})
            </span>
          </div>

          {draft.note && (
            <div className="text-xs text-cream/80 bg-white/5 rounded-lg px-3 py-2 border border-white/5">
              <span className="text-dim">Note: </span>
              {draft.note}
            </div>
          )}
        </div>

        {isReception && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-gold shrink-0 mt-0.5" />
            <span>
              Dhyan se check kar lein — save hone ke baad reception is entry ko edit ya delete nahi kar sakti.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="py-3 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-semibold text-cream transition"
          >
            Back & Edit
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="py-3 px-4 rounded-xl bg-gold hover:bg-gold2 disabled:opacity-60 text-navy text-sm font-bold shadow-glow transition flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            {submitting ? 'Saving...' : 'Confirm & Save'}
          </button>
        </div>
      </div>
    </div>
  );
};
