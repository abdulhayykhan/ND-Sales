import React, { useState } from 'react';
import { Laptop, Smartphone, Tablet, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { detectDeviceMetadata, getSuggestedDeviceNames } from '../../lib/device';

export const DeviceSetupModal: React.FC = () => {
  const { user, registerDevice, logout } = useAuth();
  const meta = detectDeviceMetadata();
  const baseSuggestions = getSuggestedDeviceNames(meta.deviceType);
  const suggestions =
    user?.role === 'admin'
      ? [
          meta.deviceType === 'mobile'
            ? 'Owner Phone'
            : meta.deviceType === 'tablet'
              ? 'Owner Tablet'
              : 'Owner Laptop',
          ...baseSuggestions.filter(
            (s) => s !== 'Owner Phone' && s !== 'Owner Laptop'
          ),
        ]
      : baseSuggestions;

  const [deviceName, setDeviceName] = useState(suggestions[0] || 'Counter Device');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const Icon =
    meta.deviceType === 'mobile'
      ? Smartphone
      : meta.deviceType === 'tablet'
        ? Tablet
        : Laptop;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!deviceName.trim()) {
      setError('Device name zaroori hai (e.g. Counter PC, Reception Mobile).');
      return;
    }
    setSaving(true);
    try {
      await registerDevice(deviceName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Device register nahi ho saka.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy flex items-center justify-center p-4">
      <div className="max-w-md w-full glass-card rounded-2xl p-6 sm:p-8 shadow-card space-y-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
            <Icon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-cream">Register This Device</h2>
            <p className="text-xs text-dim">
              Signed in as <span className="text-gold font-semibold">@{user?.username}</span> ·{' '}
              {meta.platform} ({meta.browser})
            </p>
          </div>
        </div>

        <p className="text-xs text-cream/80 leading-relaxed">
          Is device ko ek pehchaan wala naam dein taake Admin Dashboard aur Sales Logs mein dikhe ke har entry kis device se hui hai. Ye sirf ek baar set karna hota hai.
        </p>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 flex gap-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-dim mb-1.5">
              Device Name
            </label>
            <input
              type="text"
              maxLength={40}
              placeholder="e.g. Counter PC, Reception Mobile"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-4 py-3 text-base sm:text-sm text-cream outline-none transition"
            />
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setDeviceName(item)}
                  className={`text-xs px-3 py-1 rounded-full border transition ${
                    deviceName === item
                      ? 'bg-gold/20 border-gold text-gold2'
                      : 'bg-white/5 border-white/10 text-dim hover:text-cream'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-3 rounded-xl border border-white/10 text-xs font-medium text-dim hover:text-cream transition"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-xl bg-gold hover:bg-gold2 disabled:opacity-60 text-navy font-bold text-sm shadow-glow transition"
            >
              {saving ? 'Registering...' : 'Save Device & Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
