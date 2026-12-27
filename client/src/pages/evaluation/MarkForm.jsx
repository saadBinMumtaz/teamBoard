import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getGroupRecord, saveMarks } from '../../api/evaluations.js';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Loading from '../../components/common/Loading.jsx';
import Modal from '../../components/common/Modal.jsx';

export default function MarkForm() {
  const { id, groupId } = useParams();
  const [record, setRecord] = useState(null);
  const [scores, setScores] = useState({});
  const [comments, setComments] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = () => {
    setError('');
    return getGroupRecord(id, groupId)
      .then((data) => {
        const s = {};
        const c = {};
        data.marks.forEach((m) => {
          s[m.student] = {};
          m.scores.forEach((x) => {
            s[m.student][x.criterion] = x.marks;
          });
          c[m.student] = m.comment || '';
        });
        setRecord(data);
        setScores(s);
        setComments(c);
      })
      .catch((err) => setError(err.response?.data?.message || 'Something went wrong'));
  };

  useEffect(() => {
    setRecord(null);
    setSuccess('');
    load();
  }, [id, groupId]);

  if (error && !record) {
    return (
      <div className="p-4 max-w-5xl mx-auto">
        <ErrorMessage message={error} />
      </div>
    );
  }
  if (!record) return <Loading text="Loading evaluation record..." />;

  const markByStudent = Object.fromEntries(record.marks.map((m) => [String(m.student), m]));
  const isRowLocked = (studentId) => Boolean(markByStudent[String(studentId)]?.submitted);
  const unlockedStudents = record.students.filter((st) => !isRowLocked(st._id));
  const allLocked = record.students.length > 0 && unlockedStudents.length === 0;

  const setScore = (student, criterion, value) =>
    setScores({ ...scores, [student]: { ...scores[student], [criterion]: value } });

  const send = async (submit) => {
    setError('');
    setSuccess('');
    setConfirmOpen(false);
    const entries = unlockedStudents.map((st) => ({
      student: st._id,
      scores: record.rubric
        .filter((r) => scores[st._id]?.[r.criterion] !== undefined && scores[st._id][r.criterion] !== '')
        .map((r) => ({ criterion: r.criterion, marks: Number(scores[st._id][r.criterion]) })),
      comment: comments[st._id] || '',
    }));
    setBusy(true);
    try {
      await saveMarks(id, { group: groupId, submit, entries });
      setSuccess(submit ? 'Marks submitted and locked.' : 'Draft saved.');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const n = record.numbers;
  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      <h1 className="text-xl font-semibold">{record.group.name}</h1>
      <div className="border rounded-xl bg-white p-4 text-sm space-y-1">
        <p>Supervisor: {record.group.supervisor || 'none'}</p>
        <p>
          Proposal: {record.proposal ? `${record.proposal.title} (${record.proposal.status})` : 'none'}
        </p>
        <p>
          Tasks: {n.tasksDone}/{n.tasksTotal} done, commits: {n.commits}, meetings: {n.meetings}
        </p>
        <p>
          Milestones:{' '}
          {record.milestones
            .map((m) => `${m.name}: ${m.status}${m.isLate ? ' (late)' : ''}`)
            .join(', ') || 'none'}
        </p>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}
      {allLocked && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          All marks are submitted and locked. Ask the coordinator to unlock them if changes are needed.
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-left">
              <th className="p-2.5">Student</th>
              {record.rubric.map((r) => (
                <th key={r.criterion} className="p-2.5">
                  {r.criterion} (/{r.maxMarks})
                </th>
              ))}
              <th className="p-2.5">Comment</th>
            </tr>
          </thead>
          <tbody>
            {record.students.map((st) => {
              const rowLocked = isRowLocked(st._id);
              return (
                <tr key={st._id} className="border-t">
                  <td className="p-2.5">
                    <div className="font-medium">{st.name}</div>
                    {rowLocked && <span className="text-xs text-amber-700">Locked</span>}
                  </td>
                  {record.rubric.map((r) => (
                    <td key={r.criterion} className="p-2.5">
                      <input
                        type="number"
                        min="0"
                        max={r.maxMarks}
                        disabled={rowLocked || busy}
                        className="border border-slate-300 rounded px-2 py-1 w-20 disabled:bg-slate-100"
                        value={scores[st._id]?.[r.criterion] ?? ''}
                        onChange={(e) => setScore(st._id, r.criterion, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className="p-2.5">
                    <input
                      disabled={rowLocked || busy}
                      className="border border-slate-300 rounded px-2 py-1 w-full disabled:bg-slate-100"
                      value={comments[st._id] || ''}
                      onChange={(e) => setComments({ ...comments, [st._id]: e.target.value })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!allLocked && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            className="border border-slate-300 bg-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            onClick={() => send(false)}
          >
            {busy ? 'Saving...' : 'Save draft'}
          </button>
          <button
            type="button"
            disabled={busy}
            className="bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            onClick={() => setConfirmOpen(true)}
          >
            Submit & lock
          </button>
        </div>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm final submission"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Submitting locks these marks permanently. Only the coordinator can unlock them later.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              className="bg-blue-600 text-white rounded-lg px-3 py-1.5 text-sm disabled:opacity-50"
              onClick={() => send(true)}
            >
              Confirm submit
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
