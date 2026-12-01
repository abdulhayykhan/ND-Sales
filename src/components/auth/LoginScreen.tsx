import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
  Laptop,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { detectDeviceMetadata, getSuggestedDeviceNames } from '../../lib/device';

export const LoginScreen: React.FC = () => {
  const { bootstrapNeeded, authError, clearAuthError, login, setupFirstOwner } =
    useAuth();
  const meta = detectDeviceMetadata();
  const suggestions = getSuggestedDeviceNames(meta.deviceType);

  const [mode, setMode] = useState<'login' | 'bootstrap'>(
    bootstrapNeeded ? 'bootstrap' : 'login'
  );
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [deviceName, setDeviceName] = useState(suggestions[0] || 'Counter PC');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const error = localError || authError;

  useEffect(() => {
    if (authError) {
      setSubmitting(false);
    }
  }, [authError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!username.trim() || !password) {
      setLocalError('Username aur password dono enter karein.');
      return;
    }

    if (mode === 'bootstrap') {
      if (password.length < 6) {
        setLocalError('Password kam az kam 6 characters ka hona chahiye.');
        return;
      }
      if (!deviceName.trim()) {
        setLocalError('Is device ka naam enter karein.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'bootstrap') {
        await setupFirstOwner({
          username,
          displayName: displayName || username,
          password,
          deviceName,
        });
      } else {
        await login(username, password);
      }
    } catch (err) {
      setSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Login failed.';
      if (
        msg.includes('invalid-credential') ||
        msg.includes('wrong-password') ||
        msg.includes('user-not-found')
      ) {
        setLocalError('Username ya password galat hai (capital letters aur space check karein).');
      } else if (msg.includes('too-many-requests')) {
        setLocalError('Zyada galat attempts ki wajah se temporary block hua hai — 1 minute baad try karein.');
      } else if (msg.includes('network-request-failed')) {
        setLocalError('Internet connection slow ya offline hai — network check karke dubara try karein.');
      } else if (msg.includes('user-disabled')) {
        setLocalError('Ye account disabled hai.');
      } else if (msg.includes('email-already-in-use')) {
        setLocalError('Ye username pehle se maujood hai.');
      } else {
        setLocalError(msg);
      }
    }
  };

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden flex items-center justify-center p-4">
      {/* Ambient navy/gold glow */}
      <div className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full bg-gold/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl" />

      <div className="w-full max-w-md glass-card rounded-2xl p-6 sm:p-8 shadow-card relative z-10">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-white border-2 border-gold/50 p-2 mb-3 shadow-glow flex items-center justify-center">
            <img
              src="/logo.webp"
              alt="Naeem Documentation"
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="font-display text-3xl tracking-wider text-cream">
            ND-<span className="text-gold">SALES</span>
          </h1>
          <p className="text-xs text-dim tracking-wide uppercase mt-0.5">
            Naeem Documentation · Counter & Live Analytics
          </p>
        </div>

        {/* Mode Tabs when first-time bootstrap is available */}
        {bootstrapNeeded && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#040b16] border border-white/10 mb-5">
            <button
              type="button"
              onClick={() => setMode('bootstrap')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                mode === 'bootstrap'
                  ? 'bg-gold text-navy'
                  : 'text-dim hover:text-cream'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Owner Setup
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                mode === 'login'
                  ? 'bg-gold text-navy'
                  : 'text-dim hover:text-cream'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Staff Login
            </button>
          </div>
        )}

        {mode === 'bootstrap' && bootstrapNeeded && (
          <div className="mb-4 rounded-xl bg-gold/10 border border-gold/25 px-3.5 py-2.5 text-xs text-gold2">
            First-time setup: Apna primary <strong>Owner (Admin)</strong> username aur password banayein. Is ke baad app ke andar se reception accounts ban jayenge.
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-dim mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={mode === 'bootstrap' ? 'e.g. admin' : 'e.g. reception1 or admin'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl pl-10 pr-4 py-3 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none transition"
              />
            </div>
          </div>

          {mode === 'bootstrap' && (
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Owner Display Name
              </label>
              <input
                type="text"
                placeholder="e.g. Naeem / Abdul Hayy"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl px-4 py-3 text-sm text-cream placeholder:text-dim/50 outline-none transition"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-dim mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'bootstrap' ? 'new-password' : 'current-password'}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl pl-10 pr-11 py-3 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-dim hover:text-cream p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'bootstrap' && (
            <div>
              <label className="block text-xs font-medium text-dim mb-1.5">
                Device Name (Is device ka naam)
              </label>
              <div className="relative">
                <Laptop className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="e.g. Owner Phone / Counter PC"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl pl-10 pr-4 py-3 text-sm text-cream placeholder:text-dim/50 outline-none transition"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDeviceName(s)}
                    className={`text-[11px] px-2.5 py-1 rounded-full border transition ${
                      deviceName === s
                        ? 'bg-gold/20 border-gold text-gold2'
                        : 'bg-white/5 border-white/10 text-dim hover:text-cream'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-gold hover:bg-gold2 disabled:opacity-60 text-navy font-bold text-sm shadow-glow transition flex items-center justify-center gap-2"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'bootstrap'
                ? 'Create Owner Account & Launch'
                : 'Sign In & Remember Device'}
          </button>
        </form>

        <p className="text-[11px] text-dim text-center mt-5">
          One-time login: Ek bar sign in karne ke baad ye device automatically yaad rahega.
        </p>
      </div>
    </div>
  );
};
