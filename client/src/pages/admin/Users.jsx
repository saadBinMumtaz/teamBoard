import { useEffect, useState } from 'react';
import { createUser, getUsers, updateUser } from '../../api/users.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';
import Table from '../../components/common/Table.jsx';

const initialForm = {
  name: '',
  email: '',
  password: '',
  role: 'supervisor',
  area: '',
};

function Users() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadUsers(selectedRole = roleFilter) {
    setLoading(true);
    setError('');
    try {
      const res = await getUsers(selectedRole);
      setUsers(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers(roleFilter);
  }, [roleFilter]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      await createUser({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        area: form.area.trim(),
      });
      setForm(initialForm);
      setSuccess('Account created successfully.');
      await loadUsers(roleFilter);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create account.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(user) {
    if (String(user._id) === String(currentUser?._id)) return;
    if (user.isActive && !window.confirm(`Deactivate ${user.name}'s account?`)) return;
    setError('');
    setSuccess('');
    try {
      await updateUser(user._id, { isActive: !user.isActive });
      setSuccess(
        `${user.name} has been ${user.isActive ? 'deactivated' : 'reactivated'}.`
      );
      await loadUsers(roleFilter);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update account.');
    }
  }

  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'email', label: 'Email' },
    {
      key: 'role',
      label: 'Role',
      render: (row) => <span className="capitalize font-medium">{row.role}</span>,
    },
    {
      key: 'area',
      label: 'Area',
      render: (row) => row.area || '—',
    },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => (
        <span
          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
            row.isActive
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-red-100 text-red-700'
          }`}
        >
          {row.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) => {
        const isSelf = String(row._id) === String(currentUser?._id);
        return (
          <Button
            variant={row.isActive ? 'danger' : 'secondary'}
            className="px-3 py-1 text-xs"
            disabled={isSelf}
            onClick={() => handleToggleActive(row)}
          >
            {isSelf ? 'Current user' : row.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">User Accounts</h1>
          <p className="text-sm text-slate-500 mt-1">
            Create supervisor, coordinator, and admin accounts or deactivate users.
          </p>
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All roles</option>
          <option value="student">Student</option>
          <option value="supervisor">Supervisor</option>
          <option value="coordinator">Coordinator</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Create staff account</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Full name"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="Dr. Ahmed Ali"
            required
          />
          <Input
            label="Email"
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="ahmed@university.edu"
            required
          />
          <Input
            label="Initial password"
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            placeholder="Temporary password"
            required
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
            <select
              name="role"
              value={form.role}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="supervisor">Supervisor</option>
              <option value="coordinator">Coordinator</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <Input
            label="Research area (optional)"
            name="area"
            value={form.area}
            onChange={handleChange}
            placeholder="AI, Web Systems, Networks"
          />
        </div>

        <div>
          <Button type="submit" disabled={saving}>
            {saving ? 'Creating...' : 'Create account'}
          </Button>
        </div>
      </form>

      {loading ? (
        <Loading text="Loading users..." />
      ) : (
        <Table columns={columns} data={users} emptyText="No users found." />
      )}
    </div>
  );
}

export default Users;
