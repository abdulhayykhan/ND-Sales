import React, { useState } from 'react';
import { Shield, UserCheck, UserPlus, UserX } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import {
  createStaffUser,
  updateUserActive,
  updateUserRole,
} from '../../lib/salesService';
import { AppUser, UserRole } from '../../types';

interface StaffManagerProps {
  users: AppUser[];
  currentUserId: string;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const StaffManager: React.FC<StaffManagerProps> = ({
  users,
  currentUserId,
  onSuccess,
  onError,
}) => {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('reception');
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || password.length < 8) {
      onError('Valid username aur kam az kam 8-character password enter karein.');
      return;
    }

    setCreating(true);
    try {
      const created = await createStaffUser({
        username,
        displayName: displayName || username,
        password,
        role,
      });
      setUsername('');
      setDisplayName('');
      setPassword('');
      setRole('reception');
      onSuccess(`Account @${created.username} (${created.role}) created.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Account create nahi ho saka.';
      if (msg.includes('email-already-in-use')) {
        onError('Ye username pehle se registered hai.');
      } else {
        onError(msg);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (u: AppUser) => {
    if (u.uid === currentUserId) {
      onError('Aap apna khud ka account deactivate nahi kar sakte.');
      return;
    }
    if (
      !window.confirm(
        u.active
          ? `@${u.username} ko deactivate karein? Wo foran sign out ho jayega aur login nahi kar sakega.`
          : `@${u.username} ko dobara activate karein?`
      )
    ) {
      return;
    }
    try {
      await updateUserActive(u.uid, !u.active);
      onSuccess(
        `@${u.username} ${u.active ? 'deactivated' : 'activated'}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleRoleToggle = async (u: AppUser) => {
    if (u.uid === currentUserId) {
      onError('Apna khud ka role change nahi kar sakte.');
      return;
    }
    const nextRole: UserRole = u.role === 'admin' ? 'reception' : 'admin';
    if (
      !window.confirm(
        `@${u.username} ka role ${u.role} se ${nextRole} kar dein?` +
          (nextRole === 'admin'
            ? ' Admin ko analytics, wages, rates aur staff management sab access mil jayega.'
            : '')
      )
    ) {
      return;
    }
    try {
      await updateUserRole(u.uid, nextRole);
      onSuccess(`@${u.username} role updated to ${nextRole}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Create Staff Form */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-cream flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-gold" /> Create Staff Login
          </h2>
          <p className="text-xs text-dim mt-0.5">
            Receptionist ya Admin ke liye username & password banayein (one-time device login ke liye)
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username (e.g. reception1)"
            className="bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
          />
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Full Name (optional)"
            className="bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 8 chars)"
            className="bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-sm text-cream outline-none"
          >
            <option value="reception">Role: Reception</option>
            <option value="admin">Role: Admin</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="py-2.5 px-4 rounded-xl bg-gold hover:bg-gold2 disabled:opacity-60 text-navy font-bold text-sm shadow-glow transition"
          >
            {creating ? 'Creating...' : '+ Add User'}
          </button>
        </form>
      </div>

      {/* Staff List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {users.map((u) => {
          const isSelf = u.uid === currentUserId;
          return (
            <div
              key={u.uid}
              className={`glass-card rounded-2xl p-4 flex items-center justify-between gap-3 ${
                u.active ? '' : 'opacity-65'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-cream truncate">
                    {u.displayName}
                  </h3>
                  <span className="text-xs font-mono text-dim">@{u.username}</span>
                  {isSelf && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold/15 text-gold2 border border-gold/30">
                      You
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1 text-[11px] text-dim">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                      u.role === 'admin'
                        ? 'bg-gold/15 text-gold border border-gold/30'
                        : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    }`}
                  >
                    <Shield className="w-2.5 h-2.5" />
                    {u.role.toUpperCase()}
                  </span>
                  <span>Created {formatDateTime(u.createdAt)}</span>
                </div>
              </div>

              {!isSelf && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRoleToggle(u)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-cream"
                  >
                    Make {u.role === 'admin' ? 'Reception' : 'Admin'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(u)}
                    title={u.active ? 'Deactivate user' : 'Activate user'}
                    className={`p-2 rounded-xl border transition ${
                      u.active
                        ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30 text-red-300'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    {u.active ? (
                      <UserX className="w-4 h-4" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
