import { useEffect, useState } from 'react';
import { getAuditLogs } from '../../api/audit.js';
import { getUsers } from '../../api/users.js';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';
import Table from '../../components/common/Table.jsx';

const emptyFilters = {
  user: '',
  action: '',
  from: '',
  to: '',
};

function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadLogs(activeFilters = filters) {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (activeFilters.user) params.user = activeFilters.user;
      if (activeFilters.action.trim()) params.action = activeFilters.action.trim();
      if (activeFilters.from) params.from = activeFilters.from;
      if (activeFilters.to) params.to = activeFilters.to;

      const res = await getAuditLogs(params);
      setLogs(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load audit log.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs(emptyFilters);
    getUsers()
      .then((res) => setUsers(Array.isArray(res.data) ? res.data : []))
      .catch(() => setUsers([]));
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    loadLogs(filters);
  }

  function handleReset() {
    setFilters(emptyFilters);
    loadLogs(emptyFilters);
  }

  const columns = [
    {
      key: 'createdAt',
      label: 'Time',
      render: (row) => (row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'),
    },
    {
      key: 'user',
      label: 'User',
      render: (row) =>
        row.user ? `${row.user.name} (${row.user.email})` : 'System',
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) => <span className="font-medium text-slate-900">{row.action}</span>,
    },
    {
      key: 'detail',
      label: 'Detail',
      render: (row) => row.detail || '—',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Audit Log</h1>
        <p className="text-sm text-slate-500 mt-1">
          Read-only record of logins, account updates, and system changes.
        </p>
      </div>

      <ErrorMessage message={error} />

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">User</label>
            <select
              name="user"
              value={filters.user}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All users</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Action"
            name="action"
            value={filters.action}
            onChange={handleChange}
            placeholder="login, create user..."
          />

          <Input
            label="From date"
            type="date"
            name="from"
            value={filters.from}
            onChange={handleChange}
          />

          <Input
            label="To date"
            type="date"
            name="to"
            value={filters.to}
            onChange={handleChange}
          />
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit">Apply filters</Button>
          <Button variant="secondary" onClick={handleReset}>
            Clear
          </Button>
        </div>
      </form>

      {loading ? (
        <Loading text="Loading audit log..." />
      ) : (
        <Table columns={columns} data={logs} emptyText="No audit records match these filters." />
      )}
    </div>
  );
}

export default AuditLog;
