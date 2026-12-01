import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

export const Toast: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, 3200);
    return () => clearTimeout(t);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div className="fixed bottom-20 sm:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 animate-fade-in">
      <div
        className={`glass-card rounded-xl px-4 py-3 shadow-card flex items-center gap-3 border ${
          toast.type === 'success'
            ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-100'
            : 'border-red-500/40 bg-red-950/80 text-red-100'
        }`}
      >
        {toast.type === 'success' ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
        )}
        <span className="text-sm font-medium flex-1">{toast.text}</span>
        <button
          onClick={onDismiss}
          aria-label="Close notification"
          className="text-white/60 hover:text-white p-0.5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
