import { useEffect, useState } from 'react';
import {
  closeSession,
  createSession,
  getCoordinators,
  getSessions,
  reopenSession,
} from '../../api/sessions.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';
import Modal from '../../components/common/Modal.jsx';
import Table from '../../components/common/Table.jsx';

const initialForm = {
  name: '',
  startDate: '',
  endDate: '',
  minGroupSize: 2,
  maxGroupSize: 4,
  maxGroupsPerSupervisor: 5,
  coordinatorId: '',
};

function Sessions() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [coordinators, setCoordinators] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pendingClose, setPendingClose] = useState(null);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const res = await getSessions();
      setSessions(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load sessions.');
    }

    try {
      const coordRes = await getCoordinators();
      setCoordinators(Array.isArray(coordRes.data) ? coordRes.data : []);
    } catch {
      setCoordinators([]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      await createSession({
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        minGroupSize: Number(form.minGroupSize),
        maxGroupSize: Number(form.maxGroupSize),
        maxGroupsPerSupervisor: Number(form.maxGroupsPerSupervisor),
        coordinators: form.coordinatorId ? [form.coordinatorId] : [],
      });
      setForm(initialForm);
      setSuccess('Session created successfully.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create session.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClose(session, confirm = false) {
    setError('');
    setSuccess('');
    try {
      const res = await closeSession(session._id, confirm);
      if (res.data.needsConfirm) {
        setPendingClose({
          session,
          unapprovedGroups: res.data.unapprovedGroups || [],
        });
        return;
      }
      setPendingClose(null);
      setSuccess(`Session "${session.name}" closed and archived.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not close session.');
    }
  }

  async function handleReopen(session) {
    setError('');
    setSuccess('');
    try {
      await reopenSession(session._id);
      setSuccess(`Session "${session.name}" reopened.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reopen session.');
    }
  }

  const columns = [
    { key: 'name', label: 'Session' },
    {
      key: 'dates',
      label: 'Dates',
      render: (row) =>
        `${row.startDate?.slice(0, 10) || ''} to ${row.endDate?.slice(0, 10) || ''}`,
    },
    {
      key: 'groupSize',
      label: 'Group size',
      render: (row) => `${row.minGroupSize ?? '-'} – ${row.maxGroupSize ?? '-'}`,
    },
    { key: 'maxGroupsPerSupervisor', label: 'Max / Supervisor' },
    {
      key: 'coordinators',
      label: 'Coordinators',
      render: (row) =>
        row.coordinators?.length
          ? row.coordinators.map((c) => c.name || c.email).join(', ')
          : '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <span
          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
            row.status === 'open'
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-slate-200 text-slate-700'
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) =>
        row.status === 'open' ? (
          <Button
            variant="danger"
            className="px-3 py-1 text-xs"
            onClick={() => handleClose(row, false)}
          >
            Close
          </Button>
        ) : user?.role === 'admin' ? (
          <Button
            variant="secondary"
            className="px-3 py-1 text-xs"
            onClick={() => handleReopen(row)}
          >
            Reopen
          </Button>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Academic Sessions</h1>
        <p className="text-sm text-slate-500 mt-1">
          Create, close, and manage FYP sessions and group limits.
        </p>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Create new session</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Session name"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="Fall 2026"
            required
          />
          <Input
            label="Start date"
            type="date"
            name="startDate"
            value={form.startDate}
            onChange={handleChange}
            required
          />
          <Input
            label="End date"
            type="date"
            name="endDate"
            value={form.endDate}
            onChange={handleChange}
            required
          />
          <Input
            label="Min group size"
            type="number"
            min="1"
            name="minGroupSize"
            value={form.minGroupSize}
            onChange={handleChange}
            required
          />
          <Input
            label="Max group size"
            type="number"
            min="1"
            name="maxGroupSize"
            value={form.maxGroupSize}
            onChange={handleChange}
            required
          />
          <Input
            label="Max groups per supervisor"
            type="number"
            min="1"
            name="maxGroupsPerSupervisor"
            value={form.maxGroupsPerSupervisor}
            onChange={handleChange}
            required
          />
        </div>

        <div className="max-w-sm">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Coordinator
          </label>
          <select
            name="coordinatorId"
            value={form.coordinatorId}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">None selected</option>
            {coordinators.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} ({c.email})
              </option>
            ))}
          </select>
        </div>

        <div>
          <Button type="submit" disabled={saving}>
            {saving ? 'Creating...' : 'Create session'}
          </Button>
        </div>
      </form>

      {loading ? (
        <Loading text="Loading sessions..." />
      ) : (
        <Table columns={columns} data={sessions} emptyText="No sessions created yet." />
      )}

      <Modal
        open={Boolean(pendingClose)}
        onClose={() => setPendingClose(null)}
        title="Confirm closing session"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            The following groups in <strong>{pendingClose?.session?.name}</strong> do not
            have an approved proposal yet:
          </p>
          <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
            {pendingClose?.unapprovedGroups?.map((g) => (
              <li key={g._id}>{g.name}</li>
            ))}
          </ul>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPendingClose(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => handleClose(pendingClose.session, true)}
            >
              Close anyway
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default Sessions;
