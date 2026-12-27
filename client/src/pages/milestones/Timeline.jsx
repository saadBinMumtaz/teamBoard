import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  downloadSubmissionFile,
  getTimeline,
  reviewSubmission,
  submitMilestone,
} from '../../api/submissions.js';
import { useAuth } from '../../context/AuthContext.jsx';

const badge = {
  'Not started': 'bg-gray-100 text-gray-700',
  'In progress': 'bg-blue-100 text-blue-700',
  Submitted: 'bg-yellow-100 text-yellow-800',
  Accepted: 'bg-green-100 text-green-700',
  'Changes requested': 'bg-orange-100 text-orange-700',
  Overdue: 'bg-red-100 text-red-700',
};

function errorText(err, fallback) {
  return err?.response?.data?.message || fallback;
}

function MilestoneCard({ item, groupId, role, reload }) {
  const { milestone, status, submissions } = item;
  const latest = submissions[0];
  const [note, setNote] = useState('');
  const [files, setFiles] = useState([]);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    setError('');
    const data = new FormData();
    data.append('milestone', milestone._id);
    data.append('group', groupId);
    data.append('note', note);
    files.forEach((file) => data.append('files', file));
    setBusy(true);
    try {
      await submitMilestone(data);
      setNote('');
      setFiles([]);
      form.reset();
      await reload();
    } catch (err) {
      setError(errorText(err, 'Could not submit'));
    }
    setBusy(false);
  }

  async function review(decision) {
    setError('');
    setBusy(true);
    try {
      await reviewSubmission(latest._id, { status: decision, feedback });
      setFeedback('');
      await reload();
    } catch (err) {
      setError(errorText(err, 'Could not save the review'));
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(subId, index, filename) {
    setError('');
    try {
      const res = await downloadSubmissionFile(subId, index);
      const url = window.URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || 'submission-file';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorText(err, 'Could not download file'));
    }
  }

  const box = 'w-full rounded border border-gray-300 px-3 py-2 text-sm';

  return (
    <div className="space-y-3 rounded border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-medium">{milestone.name}</h2>
          <p className="text-sm text-gray-500">
            Deadline: {new Date(milestone.deadline).toLocaleDateString()}
            {milestone.fileRequired && ' (a file is required)'}
          </p>
        </div>
        <span className={`rounded px-3 py-1 text-xs font-medium ${badge[status] || badge['Not started']}`}>{status}</span>
      </div>
      {milestone.description && <p className="text-sm">{milestone.description}</p>}
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      {submissions.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Versions</p>
          {submissions.map((sub) => (
            <div key={sub._id} className="rounded bg-gray-50 p-3 text-sm">
              <p>
                <b>Version {sub.version}</b> by {sub.submittedBy?.name || 'a student'} on{' '}
                {new Date(sub.createdAt).toLocaleDateString()}
                {sub.isLate && <span className="ml-2 rounded bg-red-100 px-2 text-xs text-red-700">Late</span>}
                <span className="ml-2 text-xs text-gray-500">({sub.status})</span>
              </p>
              {sub.note && <p className="text-gray-700">Note: {sub.note}</p>}
              {sub.files.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-gray-600">
                  <span>Files:</span>
                  {sub.files.map((f, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleDownload(sub._id, idx, f.name)}
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-blue-700 hover:bg-blue-50"
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              )}
              {sub.feedback && <p className="mt-1 text-blue-700">Supervisor: {sub.feedback}</p>}
            </div>
          ))}
        </div>
      )}

      {role === 'supervisor' && latest && latest.status === 'submitted' && (
        <div className="space-y-2">
          <textarea className={box} rows="2" placeholder="Feedback (needed when you request changes)" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => review('accepted')} className="rounded bg-green-600 px-4 py-2 text-sm text-white disabled:opacity-50">Accept</button>
            <button type="button" disabled={busy || !feedback.trim()} onClick={() => review('changes')} className="rounded bg-orange-500 px-4 py-2 text-sm text-white disabled:opacity-50">Request changes</button>
          </div>
        </div>
      )}

      {role === 'student' && status !== 'Accepted' && (
        <form onSubmit={submit} className="space-y-2 border-t border-gray-200 pt-3">
          <p className="text-sm font-medium">{latest ? 'Submit a new version' : 'Submit'}</p>
          <textarea className={box} rows="2" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <input type="file" multiple accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.zip" className="text-sm" onChange={(e) => setFiles(Array.from(e.target.files))} />
          <p className="text-xs text-gray-500">Up to 5 files, 20 MB each.</p>
          <button type="submit" disabled={busy} className="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:bg-gray-400">
            {busy ? 'Sending...' : 'Submit'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function Timeline() {
  const { id } = useParams();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const res = await getTimeline(id);
      setItems(res.data);
    } catch (err) {
      setError(errorText(err, 'Could not load the milestones'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    load();
  }, [id]);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <h1 className="text-2xl font-semibold">Milestones</h1>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading && <p className="text-sm text-gray-500">Loading milestones...</p>}
      {!loading && items.length === 0 && !error && <p className="text-sm text-gray-500">No milestones yet.</p>}
      {items.map((item) => (
        <MilestoneCard key={item.milestone._id} item={item} groupId={id} role={user?.role || ''} reload={load} />
      ))}
    </div>
  );
}