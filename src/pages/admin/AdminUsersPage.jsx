import { Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SectionHeader,
  Select,
  TableSkeleton,
} from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { apiFetch } from '../../lib/api.js';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    status: 'active',
    role: 'user',
    dailyLimit: '',
    monthlyLimit: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '25',
        status: statusFilter,
        search,
      });
      const res = await apiFetch(`/api/admin/users?${params.toString()}`);
      setUsers(res.users || []);
      setTotal(res.total || 0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openDetail = async (userId) => {
    try {
      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`);
      setDetail(res);
      setEditForm({
        name: res.user.name,
        status: res.user.status,
        role: res.user.role,
        dailyLimit: res.user.dailyLimit ?? '',
        monthlyLimit: res.user.monthlyLimit ?? '',
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load user details.');
    }
  };

  const handleSaveUserEdit = async (e) => {
    e.preventDefault();
    if (!detail) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(detail.user.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name.trim(),
          status: editForm.status,
          role: editForm.role,
          dailyLimit: editForm.dailyLimit === '' ? null : Number(editForm.dailyLimit),
          monthlyLimit: editForm.monthlyLimit === '' ? null : Number(editForm.monthlyLimit),
        }),
      });
      toast.success('User account updated.');
      await openDetail(detail.user.id);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickStatus = async (u, nextStatus) => {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`${u.email} marked ${nextStatus}.`);
      loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      toast.success(`Deleted ${deleteTarget.email}.`);
      setDeleteTarget(null);
      if (detail?.user.id === deleteTarget.id) setDetail(null);
      loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <AdminLayout title="User Management">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Directory"
          title={`Registered Accounts (${total})`}
          description="Manage access status, per-user AI request quotas, roles, and storage footprints."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="text"
                leftIcon={Search}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name or email..."
                className="h-9 text-xs"
              />
              <Select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 text-xs"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </Select>
            </div>
          }
        />

        <Card padding="p-0" className="overflow-hidden">
          {loading ? (
            <TableSkeleton rows={6} />
          ) : users.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No users matched your filters" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">User</th>
                    <th className="px-5 py-3 font-medium">Role</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Quotas (D / M)</th>
                    <th className="px-5 py-3 font-medium">Joined</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => openDetail(u.id)}
                            className="text-left hover:text-blue-500"
                          >
                            <p className="font-medium text-slate-900 dark:text-white">{u.name}</p>
                            <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                          </button>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-slate-600 dark:text-slate-300">
                          {u.role}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-slate-700 dark:text-slate-200">
                          {u.status}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {u.dailyLimit ?? 'default'} / {u.monthlyLimit ?? 'default'}
                        </td>
                        <td className="px-5 py-3.5 font-mono tabular-nums text-slate-400">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button variant="secondary" size="xs" onClick={() => openDetail(u.id)}>
                              Manage
                            </Button>
                            {!isSelf && u.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(u, 'suspended')}
                                title="Suspend user"
                                className="rounded p-1.5 text-slate-400 hover:bg-amber-500/10 hover:text-amber-500"
                              >
                                <UserX className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!isSelf && u.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatus(u, 'active')}
                                title="Restore user"
                                className="rounded p-1.5 text-slate-400 hover:bg-emerald-500/10 hover:text-emerald-500"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                title="Delete user"
                                className="rounded p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {total > 25 && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono">Page {page}</span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="xs"
                disabled={page * 25 >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.user?.name}
        subtitle={detail?.user?.email}
        maxWidth="max-w-2xl"
      >
        {detail && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/[0.08]">
                <p className="text-slate-500 dark:text-slate-400">Today / Month</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {detail.windowCounts.dailyRequests} / {detail.windowCounts.monthlyRequests}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/[0.08]">
                <p className="text-slate-500 dark:text-slate-400">Total Tokens</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {detail.usage.totalTokens.toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-white/[0.08]">
                <p className="text-slate-500 dark:text-slate-400">Threads / Files</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {detail.conversations.length} / {detail.files.length}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveUserEdit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Name"
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
              <Select
                label="Account Status"
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </Select>
              <Select
                label="Role"
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
              >
                <option value="user">General User</option>
                <option value="admin">Super Admin</option>
              </Select>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  label="Daily Limit"
                  type="number"
                  min="1"
                  placeholder="Default"
                  value={editForm.dailyLimit}
                  onChange={(e) => setEditForm({ ...editForm, dailyLimit: e.target.value })}
                />
                <Input
                  label="Monthly Limit"
                  type="number"
                  min="1"
                  placeholder="Default"
                  value={editForm.monthlyLimit}
                  onChange={(e) => setEditForm({ ...editForm, monthlyLimit: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="submit" size="sm" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete user account"
        description={`Permanently delete ${deleteTarget?.email} and all of their conversations, files, tasks, and memories?`}
        confirmLabel="Delete Account"
        destructive
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}
