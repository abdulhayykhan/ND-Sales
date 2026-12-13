import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Laptop,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { formatDateTime, formatPKR } from '../../lib/format';
import { renameDevice, updateDeviceStatus } from '../../lib/salesService';
import { DeviceRecord, SaleEntry } from '../../types';

interface DevicesManagerProps {
  devices: DeviceRecord[];
  sales: SaleEntry[];
  currentDeviceId: string;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const DevicesManager: React.FC<DevicesManagerProps> = ({
  devices,
  sales,
  currentDeviceId,
  onSuccess,
  onError,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const statsByDevice = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const s of sales) {
      const cur = map.get(s.deviceId) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += s.finalPrice;
      map.set(s.deviceId, cur);
    }
    return map;
  }, [sales]);

  const startRename = (d: DeviceRecord) => {
    setEditingId(d.id);
    setNameDraft(d.name);
  };

  const handleRenameSave = async (deviceId: string) => {
    if (!nameDraft.trim()) {
      onError('Device name khali nahi ho sakta.');
      return;
    }
    setBusyId(deviceId);
    try {
      await renameDevice(deviceId, nameDraft);
      setEditingId(null);
      onSuccess('Device renamed.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Rename failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusToggle = async (d: DeviceRecord) => {
    if (d.id === currentDeviceId && d.status === 'active') {
      onError('Aap apni current active device khud revoke nahi kar sakte.');
      return;
    }
    const next = d.status === 'active' ? 'revoked' : 'active';
    if (
      !window.confirm(
        next === 'revoked'
          ? `"${d.name}" (${d.username}) revoke karein? Ye device foran sign out ho jayegi.`
          : `"${d.name}" (${d.username}) dobara activate karein?`
      )
    ) {
      return;
    }
    setBusyId(d.id);
    try {
      await updateDeviceStatus(d.id, next);
      onSuccess(
        next === 'revoked'
          ? `${d.name} revoked, device automatically logged out.`
          : `${d.name} reactivated.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-4 sm:p-5">
        <h2 className="text-base font-bold text-cream flex items-center gap-2">
          <Laptop className="w-5 h-5 text-gold" /> Connected Devices
        </h2>
        <p className="text-xs text-dim mt-1">
          Saari registered devices jo kabhi ND-Sales par login hui hain. Har entry ke saath inhi ka naam record hota hai. Kisi bhi device ko rename ya revoke kar sakte hain.
        </p>
      </div>

      {devices.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-dim">
          No devices registered yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {devices.map((d) => {
            const Icon =
              d.deviceType === 'mobile'
                ? Smartphone
                : d.deviceType === 'tablet'
                  ? Tablet
                  : Laptop;
            const st = statsByDevice.get(d.id) || { count: 0, total: 0 };
            const isCurrent = d.id === currentDeviceId;

            return (
              <div
                key={d.id}
                className={`glass-card rounded-2xl p-4 space-y-3 border ${
                  d.status === 'revoked'
                    ? 'border-red-500/30 opacity-80'
                    : isCurrent
                      ? 'border-gold/40'
                      : 'border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      {editingId === d.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            className="w-full bg-[#040d1a] border border-gold rounded-lg px-2.5 py-1 text-sm text-cream outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() => void handleRenameSave(d.id)}
                            className="p-1.5 rounded-lg bg-gold text-navy"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1.5 rounded-lg bg-white/10 text-dim"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-cream truncate">
                            {d.name}
                          </h3>
                          {isCurrent && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold/15 text-gold2 border border-gold/30">
                              This Device
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                              d.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-red-500/15 text-red-300 border border-red-500/30'
                            }`}
                          >
                            {d.status === 'active' ? 'Active' : 'Revoked'}
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-dim mt-0.5">
                        User: <span className="text-cream">@{d.username}</span> ({d.role}) ·{' '}
                        {d.platform} / {d.browser}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[#040d1a] rounded-xl p-3 border border-white/5">
                  <div>
                    <p className="text-[11px] text-dim">Sales (Selected Period)</p>
                    <p className="font-mono font-bold text-gold">
                      {formatPKR(st.total)} ({st.count})
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-dim">Last Active</p>
                    <p className="text-cream truncate">
                      {formatDateTime(d.lastActiveAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => startRename(d)}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-cream flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-gold" /> Rename
                  </button>

                  {!isCurrent && (
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void handleStatusToggle(d)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                        d.status === 'active'
                          ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30 text-red-300'
                          : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                      }`}
                    >
                      {d.status === 'active' ? (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" /> Revoke
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" /> Reactivate
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
