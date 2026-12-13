import React, { useState } from 'react';
import { AlertTriangle, DatabaseBackup, Download } from 'lucide-react';
import { BackupExport, fetchBackupExport } from '../../lib/salesService';

interface BackupExportViewProps {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const BackupExportView: React.FC<BackupExportViewProps> = ({
  onSuccess,
  onError,
}) => {
  const [busy, setBusy] = useState(false);
  const [lastExport, setLastExport] = useState<BackupExport | null>(null);

  const handleExport = async () => {
    setBusy(true);
    try {
      const backup = await fetchBackupExport();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nd-sales-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setLastExport(backup);
      const truncated = Object.entries(backup.possiblyTruncated)
        .filter(([, v]) => v)
        .map(([k]) => k);
      if (truncated.length > 0) {
        onError(
          `Backup downloaded lekin ye collections limit par hain, purane records miss ho sakte hain: ${truncated.join(', ')}.`
        );
      } else {
        onSuccess('Full backup JSON downloaded.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Backup export failed.');
    } finally {
      setBusy(false);
    }
  };

  const truncatedSets = lastExport
    ? Object.entries(lastExport.possiblyTruncated)
        .filter(([, v]) => v)
        .map(([k]) => `${k} (limit ${lastExport.limits[k]})`)
    : [];

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center">
            <DatabaseBackup className="w-4 h-4 text-gold" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-cream">
              Data Backup Export
            </h2>
            <p className="text-xs text-dim">
              Sirf Admin. Sales, outflows, audit logs, services, devices aur
              staff profiles ek JSON file mein download karein.
            </p>
          </div>
        </div>

        <div className="text-xs text-dim space-y-1.5 leading-relaxed">
          <p>
            Har haftay ek backup download karke shop computer ke ilawa kisi
            doosri jagah bhi rakhein, jaise personal drive ya USB.
          </p>
          <p>
            Sales aur outflows latest 1500, audit logs latest 500 records tak
            export hotay hain. Limit hit ho to neeche warning aayegi, taake
            partial backup ko full na samjha jaye.
          </p>
          <p>
            Passwords is file mein nahi hotay. Restore ek manual developer
            kaam hai, app ke andar one-click restore nahi hai.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={busy}
          className="px-4 py-2.5 rounded-xl bg-gold text-navy text-sm font-bold flex items-center gap-2 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {busy ? 'Backup ban raha hai...' : 'Download Full Backup (JSON)'}
        </button>

        {lastExport && (
          <div className="rounded-xl border border-white/10 bg-[#040d1a] p-3.5 space-y-2">
            <p className="text-xs font-bold text-cream">
              Last export: {new Date(lastExport.exportedAt).toLocaleString()}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(lastExport.counts).map(([name, count]) => (
                <div
                  key={name}
                  className="rounded-lg bg-white/5 px-3 py-2 text-xs"
                >
                  <span className="text-dim">{name}: </span>
                  <span className="font-mono font-bold text-cream">
                    {count}
                  </span>
                </div>
              ))}
            </div>
            {truncatedSets.length > 0 && (
              <p className="text-xs text-amber-300 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  Ye collections query limit par hain, is backup mein sab se
                  purane records shayad miss hain: {truncatedSets.join(', ')}.
                  CSV exports date range chhota karke alag se bhi rakhein.
                </span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
