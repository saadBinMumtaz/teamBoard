import { useEffect, useState } from 'react';
import {
  createAnnouncement,
  getAllGroups,
  getAnnouncements,
} from '../../api/announcements.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';

const emptyForm = {
  title: '',
  text: '',
  audience: 'all',
  group: '',
};

function Announcements() {
  const { user } = useAuth();
  const isStaff = user?.role === 'admin' || user?.role === 'coordinator';

  const [announcements, setAnnouncements] = useState([]);
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadAnnouncements() {
    setLoading(true);
    setError('');
    try {
      const res = await getAnnouncements();
      setAnnouncements(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load announcements.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnnouncements();
    if (isStaff) {
      getAllGroups()
        .then((res) => setGroups(Array.isArray(res.data) ? res.data : []))
        .catch(() => setGroups([]));
    }
  }, [isStaff]);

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
      await createAnnouncement({
        title: form.title.trim(),
        text: form.text.trim(),
        audience: form.audience,
        group: form.audience === 'group' ? form.group : undefined,
      });
      setForm(emptyForm);
      setSuccess('Announcement posted.');
      await loadAnnouncements();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not post announcement.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Announcements</h1>
        <p className="text-sm text-slate-500 mt-1">
          Department updates and important notices.
        </p>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {isStaff && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Post announcement</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Title"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Proposal Defense Schedule"
              required
            />

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Audience</label>
              <select
                name="audience"
                value={form.audience}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Everyone</option>
                <option value="students">Students</option>
                <option value="supervisors">Supervisors</option>
                <option value="group">Specific group</option>
              </select>
            </div>
          </div>

          {form.audience === 'group' && (
            <div className="max-w-sm">
              <label className="block text-sm font-medium text-slate-700 mb-1">Group</label>
              <select
                name="group"
                value={form.group}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                <option value="">Choose a group</option>
                {groups.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Message</label>
            <textarea
              name="text"
              rows={3}
              value={form.text}
              onChange={handleChange}
              placeholder="Write the announcement details..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Posting...' : 'Post announcement'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <Loading text="Loading announcements..." />
      ) : announcements.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No announcements yet.
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((item) => (
            <div
              key={item._id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-xs font-medium capitalize">
                  {item.audience === 'group' && item.group?.name
                    ? `Group: ${item.group.name}`
                    : item.audience}
                </span>
              </div>
              <p className="text-sm text-slate-700 whitespace-pre-line">{item.text}</p>
              <div className="text-xs text-slate-400">
                Posted by {item.createdBy?.name || 'Staff'} •{' '}
                {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Announcements;
