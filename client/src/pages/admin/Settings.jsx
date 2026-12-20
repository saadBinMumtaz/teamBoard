import { useEffect, useState } from 'react';
import { getSettings, updateSettings } from '../../api/sessions.js';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';

function Settings() {
  const [form, setForm] = useState({
    imbalancePercent: 50,
    inactiveDays: 10,
    meetingGapDays: 21,
    githubKeywords: 'fixes,closes,resolves',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await getSettings();
        setForm({
          imbalancePercent: res.data.imbalancePercent ?? 50,
          inactiveDays: res.data.inactiveDays ?? 10,
          meetingGapDays: res.data.meetingGapDays ?? 21,
          githubKeywords: res.data.githubKeywords ?? 'fixes,closes,resolves',
        });
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load settings.');
      } finally {
        setLoading(false);
      }
    }
    load();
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
      const res = await updateSettings({
        imbalancePercent: Number(form.imbalancePercent),
        inactiveDays: Number(form.inactiveDays),
        meetingGapDays: Number(form.meetingGapDays),
        githubKeywords: form.githubKeywords.trim(),
      });
      setForm(res.data);
      setSuccess('Settings saved successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <Loading text="Loading settings..." />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Department Settings</h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure risk thresholds and GitHub commit keywords.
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
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <Input
          label="Workload imbalance threshold (%)"
          type="number"
          min="1"
          max="100"
          name="imbalancePercent"
          value={form.imbalancePercent}
          onChange={handleChange}
          required
        />

        <Input
          label="Inactive group alert (days)"
          type="number"
          min="1"
          name="inactiveDays"
          value={form.inactiveDays}
          onChange={handleChange}
          required
        />

        <Input
          label="Maximum meeting gap (days)"
          type="number"
          min="1"
          name="meetingGapDays"
          value={form.meetingGapDays}
          onChange={handleChange}
          required
        />

        <Input
          label="GitHub review keywords (comma-separated)"
          type="text"
          name="githubKeywords"
          value={form.githubKeywords}
          onChange={handleChange}
          placeholder="fixes,closes,resolves"
          required
        />

        <div className="pt-2">
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save settings'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default Settings;
