import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getGroupRecord, saveMarks } from '../../api/evaluations.js';

export default function MarkForm() {
  const { id, groupId } = useParams();
  const [record, setRecord] = useState(null);
  const [scores, setScores] = useState({});
  const [comments, setComments] = useState({});
  const [message, setMessage] = useState('');

  const load = () =>
    getGroupRecord(id, groupId)
      .then((data) => {
        const s = {};
        const c = {};
        data.marks.forEach((m) => {
          s[m.student] = {};
          m.scores.forEach((x) => { s[m.student][x.criterion] = x.marks; });
          c[m.student] = m.comment || '';
        });
        setRecord(data);
        setScores(s);
        setComments(c);
      })
      .catch((err) => setMessage(err.response?.data?.message || 'Something went wrong'));

  useEffect(() => { load(); }, [id, groupId]);

  if (!record) return <p className="p-4 text-sm">{message || 'Loading...'}</p>;

  const locked = record.marks.length > 0 && record.marks.every((m) => m.submitted);
  const setScore = (student, criterion, value) =>
    setScores({ ...scores, [student]: { ...scores[student], [criterion]: value } });

  const send = async (submit) => {
    setMessage('');
    const entries = record.students.map((st) => ({
      student: st._id,
      scores: record.rubric
        .filter((r) => scores[st._id]?.[r.criterion] !== undefined && scores[st._id][r.criterion] !== '')
        .map((r) => ({ criterion: r.criterion, marks: Number(scores[st._id][r.criterion]) })),
      comment: comments[st._id] || '',
    }));
    try {
      await saveMarks(id, { group: groupId, submit, entries });
      setMessage(submit ? 'Marks submitted and locked' : 'Draft saved');
      load();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Something went wrong');
    }
  };

  const n = record.numbers;
  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      <h1 className="text-xl font-semibold">{record.group.name}</h1>
      <div className="border rounded p-3 text-sm space-y-1">
        <p>Supervisor: {record.group.supervisor || 'none'}</p>
        <p>Proposal: {record.proposal ? `${record.proposal.title} (${record.proposal.status})` : 'none'}</p>
        <p>Tasks: {n.tasksDone}/{n.tasksTotal} done, commits: {n.commits}, meetings: {n.meetings}</p>
        <p>
          Milestones:{' '}
          {record.milestones.map((m) => `${m.name}: ${m.status}${m.isLate ? ' (late)' : ''}`).join(', ') || 'none'}
        </p>
      </div>

      {message && <p className="text-sm text-blue-700">{message}</p>}
      {locked && <p className="text-sm text-orange-600">Marks are submitted and locked. Ask the coordinator to unlock them.</p>}

      <table className="w-full text-sm border">
        <thead>
          <tr className="bg-gray-100 text-left">
            <th className="p-2">Student</th>
            {record.rubric.map((r) => (
              <th key={r.criterion} className="p-2">{r.criterion} (/{r.maxMarks})</th>
            ))}
            <th className="p-2">Comment</th>
          </tr>
        </thead>
        <tbody>
          {record.students.map((st) => (
            <tr key={st._id} className="border-t">
              <td className="p-2">{st.name}</td>
              {record.rubric.map((r) => (
                <td key={r.criterion} className="p-2">
                  <input
                    type="number"
                    min="0"
                    max={r.maxMarks}
                    disabled={locked}
                    className="border rounded px-2 py-1 w-20"
                    value={scores[st._id]?.[r.criterion] ?? ''}
                    onChange={(e) => setScore(st._id, r.criterion, e.target.value)}
                  />
                </td>
              ))}
              <td className="p-2">
                <input
                  disabled={locked}
                  className="border rounded px-2 py-1 w-full"
                  value={comments[st._id] || ''}
                  onChange={(e) => setComments({ ...comments, [st._id]: e.target.value })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!locked && (
        <div className="flex gap-2">
          <button className="border rounded px-3 py-1 text-sm" onClick={() => send(false)}>Save draft</button>
          <button className="bg-blue-600 text-white rounded px-3 py-1 text-sm" onClick={() => send(true)}>Submit</button>
        </div>
      )}
    </div>
  );
}
