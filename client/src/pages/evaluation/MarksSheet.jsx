import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getSheet, unlockMarks } from '../../api/evaluations.js';
import { useAuth } from '../../context/AuthContext.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Loading from '../../components/common/Loading.jsx';
import Modal from '../../components/common/Modal.jsx';

export default function MarksSheet() {
  const { id } = useParams();
  const { user } = useAuth();
  const isCoordinator = user?.role === 'coordinator';

  const [sheet, setSheet] = useState(null);
  const [unlockingId, setUnlockingId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = () => {
    setError('');
    return getSheet(id)
      .then(setSheet)
      .catch((err) => setError(err.response?.data?.message || 'Something went wrong'));
  };

  useEffect(() => {
    setSheet(null);
    load();
  }, [id]);

  const confirmUnlock = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await unlockMarks(unlockingId, reason.trim());
      setUnlockingId('');
      setReason('');
      setSuccess('Marks unlocked.');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  if (error && !sheet) {
    return (
      <div className="p-4 max-w-5xl mx-auto">
        <ErrorMessage message={error} />
      </div>
    );
  }
  if (!sheet) return <Loading text="Loading marks sheet..." />;

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{sheet.evaluation.name} marks sheet</h1>
        <p className="text-sm text-slate-600">Maximum per evaluator: {sheet.maxPerEvaluator}</p>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-left">
              <th className="p-2.5">Group</th>
              <th className="p-2.5">Student</th>
              <th className="p-2.5">Evaluators</th>
              <th className="p-2.5">Total</th>
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row) => (
              <tr key={`${row.group._id}-${row.student._id}`} className="border-t align-top">
                <td className="p-2.5">{row.group.name}</td>
                <td className="p-2.5">
                  {row.student.name} {row.student.regNo}
                </td>
                <td className="p-2.5 space-y-1">
                  {row.evaluators.length === 0 && (
                    <span className="text-slate-500">No submitted marks</span>
                  )}
                  {row.evaluators.map((ev) => (
                    <div key={ev.markId}>
                      {ev.evaluator}: {ev.total}{' '}
                      {isCoordinator && (
                        <button
                          type="button"
                          className="text-blue-700 hover:underline ml-1"
                          onClick={() => {
                            setUnlockingId(ev.markId);
                            setReason('');
                          }}
                        >
                          Unlock
                        </button>
                      )}
                    </div>
                  ))}
                </td>
                <td className="p-2.5 font-medium">{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(unlockingId)}
        onClose={() => setUnlockingId('')}
        title="Unlock submitted marks"
      >
        <form onSubmit={confirmUnlock} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Reason to unlock
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why these marks are being unlocked..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              onClick={() => setUnlockingId('')}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !reason.trim()}
              className="bg-blue-600 text-white rounded-lg px-3 py-1.5 text-sm disabled:opacity-50"
            >
              {busy ? 'Unlocking...' : 'Unlock marks'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
