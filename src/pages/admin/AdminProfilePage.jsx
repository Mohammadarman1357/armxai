import { KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  SectionHeader,
} from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { apiFetch } from '../../lib/api.js';

export function AdminProfilePage() {
  const { user, updateName, changePassword } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  useEffect(() => {
    apiFetch('/api/auth/sessions')
      .then((res) => setSessions(res.sessions || []))
      .catch(() => {});
  }, []);

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Name must be at least 2 characters.');
      return;
    }
    setSavingName(true);
    try {
      await updateName(name.trim());
      toast.success('Admin profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingName(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password confirmation does not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Super Admin password updated and logged to Audit Logs.');
      const res = await apiFetch('/api/auth/sessions');
      setSessions(res.sessions || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <AdminLayout title="Admin Profile & Security">
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Credentials"
          title="Super Administrator Identity & Security"
          description="Manage your administrator profile, rotate credentials, and review active browser sessions."
        />

        <Card>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Super Administrator Identity
          </h2>
          <form onSubmit={handleSaveName} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Email Address"
              type="email"
              disabled
              value={user?.email || ''}
            />
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" size="sm" disabled={savingName}>
                {savingName ? 'Saving...' : 'Update Name'}
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-500" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Rotate Super Admin Password
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Requires current password verification. Revokes all other sessions and logs an audit entry.
          </p>
          <form onSubmit={handlePasswordChange} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm New Password"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <div className="flex justify-end sm:col-span-3">
              <Button type="submit" size="sm" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Rotate Password'}
              </Button>
            </div>
          </form>
        </Card>

        <Card padding="p-0" className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200/80 px-6 py-4 dark:border-white/[0.08]">
            <ShieldCheck className="h-4 w-4 text-blue-500" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Active Admin Sessions ({sessions.length})
            </h2>
          </div>
          {sessions.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No active sessions listed" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-6 py-3 font-medium">User Agent</th>
                    <th className="px-6 py-3 font-medium">Created</th>
                    <th className="px-6 py-3 font-medium">Expires</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="max-w-xs truncate px-6 py-3.5 text-slate-700 dark:text-slate-300">
                        {s.userAgent || 'Browser Session'}
                      </td>
                      <td className="px-6 py-3.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {new Date(s.createdAt).toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {new Date(s.expiresAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}
