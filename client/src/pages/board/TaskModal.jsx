import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { getTask, updateTask, reviewTask } from '../../api/tasks.js';
import { listComments, addComment, listActivity } from '../../api/comments.js';
import Modal from '../../components/common/Modal.jsx';

const statuses = [
  ['todo', 'To do'],
  ['inprogress', 'In progress'],
  ['review', 'Review'],
  ['done', 'Done'],
];

export default function TaskModal({ groupId, taskId, group, milestones = [], onClose, onChanged }) {
  const { user } = useAuth();
  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [form, setForm] = useState({});
  const [comment, setComment] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [t, c, a] = await Promise.all([
        getTask(taskId),
        listComments(taskId),
        listActivity(groupId),
      ]);
      setTask(t.data);
      setForm({
        title: t.data.title || '',
        description: t.data.description || '',
        status: t.data.status || 'todo',
        priority: t.data.priority || 'medium',
        dueDate: t.data.dueDate ? t.data.dueDate.slice(0, 10) : '',
        assignee: t.data.assignee?._id || '',
        milestone: t.data.milestone?._id || '',
        needsApproval: Boolean(t.data.needsApproval),
      });
      setComments(c.data);
      setActivity(a.data.slice(0, 10));
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load task details');
    }
  }, [groupId, taskId]);

  useEffect(() => {
    load();
  }, [load]);

  const isOpen = group?.status !== 'completed';
  const isStudent =
    user?.role === 'student' &&
    group?.members?.some((m) => String(m._id || m) === String(user?._id));
  const isSupervisor =
    user?.role === 'supervisor' &&
    String(group?.supervisor?._id || group?.supervisor) === String(user?._id);
  const canComment =
    isOpen && (isStudent || isSupervisor || ['admin', 'coordinator'].includes(user?.role));
  const canReview = isOpen && isSupervisor && task?.status === 'review' && task?.needsApproval;
  const canEdit =
    isOpen &&
    (isStudent ||
      (isSupervisor && String(task?.createdBy?._id || task?.createdBy) === String(user?._id)));

  const field = (name) => ({
    value: form[name] ?? '',
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
  });

  async function perform(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
      await onChanged();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not update task');
    } finally {
      setBusy(false);
    }
  }

  function save(e) {
    e.preventDefault();
    const payload = {
      title: form.title,
      description: form.description,
      priority: form.priority,
      dueDate: form.dueDate || null,
      assignee: form.assignee || null,
      milestone: form.milestone || null,
      needsApproval: form.needsApproval,
    };
    if (isStudent && form.status !== task?.status) {
      payload.status = form.status;
    }
    return perform(() => updateTask(taskId, payload));
  }

  function sendComment(e) {
    e.preventDefault();
    return perform(async () => {
      await addComment(taskId, comment);
      setComment('');
    });
  }

  return (
    <Modal open onClose={onClose} title={task ? `${task.taskId} · ${task.title}` : 'Task details'}>
      {error && (
        <p role="alert" className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {!task ? (
        <p className="text-sm text-slate-500">Loading task…</p>
      ) : (
        <div className="space-y-5 text-sm">
          {task.reviewNote && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
              <strong>Supervisor review note:</strong> {task.reviewNote}
            </div>
          )}

          <form onSubmit={save} className="space-y-3">
            <label className="block">
              Title
              <input
                disabled={!canEdit}
                required
                {...field('title')}
                className="mt-1 block w-full rounded border p-2 disabled:bg-slate-100"
              />
            </label>
            <label className="block">
              Description
              <textarea
                disabled={!canEdit}
                {...field('description')}
                className="mt-1 block w-full rounded border p-2 disabled:bg-slate-100"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                Status
                <select
                  disabled={!isStudent || !isOpen}
                  {...field('status')}
                  className="mt-1 block w-full rounded border p-2 bg-white disabled:bg-slate-100"
                >
                  {statuses.map(([val, label]) => (
                    <option
                      key={val}
                      value={val}
                      disabled={val === 'done' && (task.needsApproval || form.needsApproval)}
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Priority
                <select
                  disabled={!canEdit}
                  {...field('priority')}
                  className="mt-1 block w-full rounded border p-2 bg-white disabled:bg-slate-100"
                >
                  {['low', 'medium', 'high'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                Due date
                <input
                  type="date"
                  disabled={!canEdit}
                  {...field('dueDate')}
                  className="mt-1 block w-full rounded border p-2 disabled:bg-slate-100"
                />
              </label>
              <label className="block">
                Assignee
                <select
                  disabled={!canEdit}
                  {...field('assignee')}
                  className="mt-1 block w-full rounded border p-2 bg-white disabled:bg-slate-100"
                >
                  <option value="">Unassigned</option>
                  {group?.members?.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              Milestone
              <select
                disabled={!canEdit}
                {...field('milestone')}
                className="mt-1 block w-full rounded border p-2 bg-white disabled:bg-slate-100"
              >
                <option value="">None</option>
                {milestones.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!canEdit || (task.needsApproval && !isSupervisor)}
                checked={Boolean(form.needsApproval)}
                onChange={(e) => setForm((f) => ({ ...f, needsApproval: e.target.checked }))}
              />
              Needs supervisor approval
            </label>
            {canEdit && (
              <button
                type="submit"
                disabled={busy}
                className="rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
              >
                {busy ? 'Saving...' : 'Save changes'}
              </button>
            )}
          </form>

          {canReview && (
            <div className="space-y-2 rounded border p-3 bg-slate-50">
              <label className="block">
                Review note
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 block w-full rounded border bg-white p-2"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => perform(() => reviewTask(taskId, 'approve'))}
                  className="rounded bg-green-700 px-3 py-2 text-white disabled:opacity-50"
                >
                  Approve task
                </button>
                <button
                  type="button"
                  disabled={busy || !note.trim()}
                  onClick={() => perform(() => reviewTask(taskId, 'return', note))}
                  className="rounded border bg-white px-3 py-2 disabled:opacity-50"
                >
                  Return with note
                </button>
              </div>
            </div>
          )}

          <section className="space-y-2">
            <h3 className="font-semibold">Comments</h3>
            {comments.map((c) => (
              <p key={c._id} className="rounded bg-slate-50 p-2">
                <strong>{c.user?.name || 'User'}:</strong> {c.text}
              </p>
            ))}
            {canComment && (
              <form onSubmit={sendComment} className="flex gap-2">
                <input
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a comment"
                  className="min-w-0 flex-1 rounded border p-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-blue-600 px-3 text-white disabled:opacity-50"
                >
                  Send
                </button>
              </form>
            )}
          </section>

          <section>
            <h3 className="font-semibold">Recent activity</h3>
            {!activity.length && <p className="text-slate-500">No recent activity.</p>}
            <ul className="list-disc pl-5">
              {activity.map((a) => (
                <li key={a._id}>
                  {a.text} · {a.user?.name || 'User'}
                </li>
              ))}
            </ul>
          </section>

          {task.commits?.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="font-semibold">Linked commits</h3>
              {task.commits.map((c) => (
                <div
                  key={c._id}
                  className="rounded bg-slate-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2"
                >
                  <a
                    href={c.url || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-700 hover:underline"
                  >
                    <code className="font-mono text-xs mr-1.5">{c.sha?.slice(0, 7)}</code>
                    {c.message}
                  </a>
                  <span className="text-xs text-slate-500">{c.author}</span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
