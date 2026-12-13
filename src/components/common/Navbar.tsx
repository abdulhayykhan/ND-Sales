import React, { useEffect, useState } from 'react';
import {
  Download,
  KeyRound,
  Laptop,
  LogOut,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const Navbar: React.FC = () => {
  const { user, device, logout, changePassword } = useAuth();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSTip, setShowIOSTip] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);
    setIsIOS(/iPad|iPhone|iPod/.test(navigator.userAgent));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);
    if (newPassword.length < 8) {
      setPasswordError('New password kam az kam 8 characters ka hona chahiye.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password aur confirm password match nahi karte.');
      return;
    }
    setPasswordBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage('Password change ho gaya hai.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Password change failed.';
      setPasswordError(
        msg.includes('wrong-password') || msg.includes('invalid-credential')
          ? 'Current password galat hai.'
          : msg
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const DeviceIcon =
    device?.deviceType === 'mobile'
      ? Smartphone
      : device?.deviceType === 'tablet'
        ? Tablet
        : Laptop;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#05101f]/90 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.webp"
            alt="ND-Sales"
            className="w-9 h-9 rounded-xl object-contain bg-white p-1 border border-gold/40 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-2xl tracking-wider text-cream leading-none">
                ND-<span className="text-gold">SALES</span>
              </span>
              {user?.role === 'admin' && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/15 border border-gold/30 text-[10px] font-semibold uppercase tracking-wider text-gold2">
                  <Shield className="w-2.5 h-2.5" /> Admin
                </span>
              )}
            </div>
            <p className="text-[11px] text-dim truncate">
              <span className="hidden sm:inline">Naeem Documentation</span>
              <span className="sm:hidden">
                {device ? device.name : 'Naeem Documentation'}
              </span>
            </p>
          </div>
        </div>

        {/* Status + Device + Install + Logout */}
        <div className="flex items-center gap-2">
          {/* Online/Offline Pill */}
          <span
            title={isOnline ? 'Live Cloud Sync Active' : 'Offline, queuing entries locally'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
              isOnline
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span className="hidden sm:inline">{isOnline ? 'Live' : 'Offline'}</span>
          </span>

          {/* Registered Device Badge */}
          {device && (
            <span
              title={`Device: ${device.name} (${device.platform} · ${device.browser})`}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-cream/90 max-w-[180px] truncate"
            >
              <DeviceIcon className="w-3.5 h-3.5 text-gold shrink-0" />
              <span className="truncate">{device.name}</span>
            </span>
          )}

          {/* Install App PWA Button */}
          {!isStandalone && installPrompt && (
            <button
              onClick={handleInstall}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold2 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}

          {!isStandalone && !installPrompt && isIOS && (
            <div className="relative">
              <button
                onClick={() => setShowIOSTip((s) => !s)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold2 text-xs font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
              {showIOSTip && (
                <div className="absolute right-0 mt-2 w-64 glass-card rounded-xl p-3 text-xs text-cream shadow-card border border-gold/30 z-50">
                  iPhone/iPad par install karne ke liye Safari mein{' '}
                  <strong className="text-gold">Share</strong> icon tap karein aur{' '}
                  <strong className="text-gold">"Add to Home Screen"</strong> select karein.
                </div>
              )}
            </div>
          )}

          {/* User Chip & Logout */}
          <div className="flex items-center gap-1.5 pl-1.5 border-l border-white/10">
            <span className="text-xs text-dim hidden sm:inline">
              @{user?.username}
            </span>
            <button
              onClick={() => setShowPasswordModal(true)}
              title="Change Password"
              aria-label="Change Password"
              className="p-2 rounded-xl bg-white/5 hover:bg-gold/15 hover:text-gold border border-white/10 text-dim transition"
            >
              <KeyRound className="w-4 h-4" />
            </button>
            <button
              onClick={() => void logout()}
              title="Sign Out"
              className="p-2 rounded-xl bg-white/5 hover:bg-red-500/15 hover:text-red-300 border border-white/10 text-dim transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {showPasswordModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full glass-card rounded-2xl p-5 sm:p-6 shadow-card border border-gold/30 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-cream">Change Password</h3>
              <p className="text-xs text-dim mt-0.5">
                Pehle current password confirm karein, phir new password
                (kam az kam 8 characters) set karein.
              </p>
            </div>
            {passwordMessage && (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2.5">
                {passwordMessage}
              </p>
            )}
            {passwordError && (
              <p className="text-xs text-red-200 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5">
                {passwordError}
              </p>
            )}
            <form onSubmit={handleChangePassword} className="space-y-3">
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
              />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="New password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
              />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-cream transition"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={passwordBusy}
                  className="flex-1 py-2.5 rounded-xl bg-gold hover:bg-gold2 disabled:opacity-60 text-navy font-bold text-sm transition"
                >
                  {passwordBusy ? 'Changing...' : 'Change Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
