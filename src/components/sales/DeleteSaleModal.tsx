import React, { useState } from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { formatDateTime, formatPKR } from '../../lib/format';
import { deleteSaleEntry } from '../../lib/salesService';
import { AuditActor, SaleEntry } from '../../types';

interface DeleteSaleModalProps {
  sale: SaleEntry | null;
  actor: AuditActor;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const DeleteSaleModal: React.FC<DeleteSaleModalProps> = ({
  sale,
  actor,
  onClose,
  onSuccess,
  onError,
}) => {
  const [deleting, setDeleting] = useState(false);

  if (!sale) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteSaleEntry(sale, actor);
      onSuccess('Sale entry deleted.');
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-md w-full glass-card rounded-2xl p-6 shadow-card border border-red-500/30 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-cream">Delete Sale Entry?</h3>
              <p className="text-xs text-dim">Ye entry logs se remove ho jayegi</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-dim hover:text-cream"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#040d1a] border border-white/10 p-3.5 space-y-1 text-xs">
          <p className="text-sm font-semibold text-cream">
            {sale.serviceName} <span className="text-gold font-mono">×{sale.qty}</span>
          </p>
          <p className="text-dim">
            Amount: <span className="text-cream font-mono">{formatPKR(sale.finalPrice)}</span>{' '}
            ({sale.paymentMode.toUpperCase()})
          </p>
          <p className="text-dim">
            Device: <span className="text-cream">{sale.deviceName}</span> ·{' '}
            {formatDateTime(sale.createdAt)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-cream"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {deleting ? 'Deleting...' : 'Delete Entry'}
          </button>
        </div>
      </div>
    </div>
  );
};
