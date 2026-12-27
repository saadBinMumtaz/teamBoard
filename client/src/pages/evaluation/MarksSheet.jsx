import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getSheet, unlockMarks } from '../../api/evaluations.js';

export default function MarksSheet() {
  const { id } = useParams();
  const [sheet, setSheet] = useState(null);
  const [message, setMessage] = useState('');

  const load = () =>
    getSheet(id)
      .then(setSheet)
      .catch((err) => setMessage(err.response?.data?.message || 'Something went wrong'));

  useEffect(() => { load(); }, [id]);

  const unlock = async (markId) => {
    const reason = window.prompt('Reason to unlock these marks?');
    if (!reason) return;
    try {
      await unlockMarks(markId, reason);
      setMessage('Marks unlocked');
      load();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Something went wrong');
    }
  };

  if (!sheet) return <p className="p-4 text-sm">{message || 'Loading...'}</p>;

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-3">
      <h1 className="text-xl font-semibold">{sheet.evaluation.name} marks sheet</h1>
      <p className="text-sm text-gray-600">Maximum per evaluator: {sheet.maxPerEvaluator}</p>
      {message && <p className="text-sm text-blue-700">{message}</p>}
      <table className="w-full text-sm border">
        <thead>
          <tr className="bg-gray-100 text-left">
            <th className="p-2">Group</th>
            <th className="p-2">Student</th>
            <th className="p-2">Evaluators</th>
            <th className="p-2">Total</th>
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row) => (
            <tr key={`${row.group._id}-${row.student._id}`} className="border-t align-top">
              <td className="p-2">{row.group.name}</td>
              <td className="p-2">{row.student.name} {row.student.regNo}</td>
              <td className="p-2 space-y-1">
                {row.evaluators.length === 0 && <span className="text-gray-500">No submitted marks</span>}
                {row.evaluators.map((ev) => (
                  <div key={ev.markId}>
                    {ev.evaluator}: {ev.total}{' '}
                    <button className="text-blue-700 underline" onClick={() => unlock(ev.markId)}>Unlock</button>
                  </div>
                ))}
              </td>
              <td className="p-2 font-medium">{row.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
