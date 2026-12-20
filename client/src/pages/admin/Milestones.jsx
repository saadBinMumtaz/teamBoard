import { useEffect, useState } from 'react';
import {
  createMilestone,
  deleteMilestone,
  getMilestones,
  updateMilestone,
} from '../../api/milestones.js';
import { getSessions } from '../../api/sessions.js';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';
import Table from '../../components/common/Table.jsx';

const emptyForm = {
  name: '',
  description: '',
  deadline: '',
  fileRequired: false,
};

function Milestones() {
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState('');
  const [milestones, setMilestones] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    async function loadSessions() {
      try {
        const res = await getSessions();
        const list = res.data || [];
        setSessions(list);
        if (list.length > 0) {
          setSessionId(list[0]._id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load sessions.');
        setLoading(false);
      }
    }
    loadSessions();
  }, []);

  async function loadMilestones(targetSession = sessionId) {
    if (!targetSession) {
      setMilestones([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await getMilestones(targetSession);
      setMilestones(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load milestones.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (sessionId) loadMilestones(sessionId);
  }, [sessionId]);

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  }

  function startEdit(item) {
    setEditingId(item._id);
    setForm({
      name: item.name || '',
      description: item.description || '',
      deadline: item.deadline ? item.deadline.slice(0, 10) : '',
      fileRequired: Boolean(item.fileRequired),
    });
    setError('');
    setSuccess('');
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!sessionId) {
      setError('Please select a session first.');
      return;
    }

    setError('');
    setSuccess('');
    setSaving(true);

    try {
      if (editingId) {
        await updateMilestone(editingId, form);
        setSuccess('Milestone updated.');
      } else {
        await createMilestone({ ...form, session: sessionId });
        setSuccess('Milestone created.');
      }
      setEditingId(null);
      setForm(emptyForm);
      await loadMilestones(sessionId);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save milestone.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete milestone "${item.name}"?`)) return;
    setError('');
    setSuccess('');
    try {
      await deleteMilestone(item._id);
      if (editingId === item._id) cancelEdit();
      setSuccess('Milestone deleted.');
      await loadMilestones(sessionId);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete milestone.');
    }
  }

  const columns = [
    { key: 'name', label: 'Milestone' },
    {
      key: 'description',
      label: 'Description',
      render: (row) => row.description || '—',
    },
    {
      key: 'deadline',
      label: 'Deadline',
      render: (row) => row.deadline?.slice(0, 10) || '—',
    },
    {
      key: 'fileRequired',
      label: 'File required',
      render: (row) => (row.fileRequired ? 'Yes' : 'No'),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="px-2.5 py-1 text-xs"
            onClick={() => startEdit(row)}
          >
            Edit
          </Button>
          <Button
            variant="danger"
            className="px-2.5 py-1 text-xs"
            onClick={() => handleDelete(row)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Milestones</h1>
          <p className="text-sm text-slate-500 mt-1">
            Define submission deadlines for each academic session.
          </p>
        </div>

        <select
          value={sessionId}
          onChange={(e) => {
            setSessionId(e.target.value);
            cancelEdit();
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {sessions.length === 0 && <option value="">No sessions available</option>}
          {sessions.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name} ({s.status})
            </option>
          ))}
        </select>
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
        <h2 className="text-base font-semibold text-slate-900">
          {editingId ? 'Edit milestone' : 'Add milestone'}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Milestone name"
            name="name"
            value={form.name}
            onChange={handleChange}
            placeholder="SRS Submission"
            required
          />
          <Input
            label="Deadline"
            type="date"
            name="deadline"
            value={form.deadline}
            onChange={handleChange}
            required
          />
          <Input
            label="Description"
            name="description"
            value={form.description}
            onChange={handleChange}
            placeholder="Short details for students"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            name="fileRequired"
            checked={form.fileRequired}
            onChange={handleChange}
            className="rounded border-slate-300"
          />
          File upload required for submission
        </label>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving || !sessionId}>
            {saving ? 'Saving...' : editingId ? 'Update milestone' : 'Add milestone'}
          </Button>
          {editingId && (
            <Button variant="secondary" onClick={cancelEdit}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      {loading ? (
        <Loading text="Loading milestones..." />
      ) : (
        <Table
          columns={columns}
          data={milestones}
          emptyText="No milestones for this session yet."
        />
      )}
    </div>
  );
}

export default Milestones;
