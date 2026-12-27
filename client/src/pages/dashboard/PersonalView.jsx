import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getGroupDashboard, getPersonalDashboard } from '../../api/dashboard.js';
import { useAuth } from '../../context/AuthContext.jsx';

export default function PersonalView() {
  const { id } = useParams();
  const { user } = useAuth();
  const isSupervisor = user?.role === 'supervisor';

  const [ready, setReady] = useState(false);
  const [students, setStudents] = useState([]);
  const [student, setStudent] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setReady(false);
    setData(null);
    setStudents([]);
    setStudent('');
    setError('');

    async function start() {
      try {
        if (isSupervisor) {
          const group = await getGroupDashboard(id);
          if (!active) return;
          const list = group.data.students || [];
          setStudents(list);
          if (list.length > 0) setStudent(list[0]._id);
        }
      } catch (err) {
        if (active) setError(err?.response?.data?.message || 'Could not load your numbers');
      } finally {
        if (active) setReady(true);
      }
    }
    start();
    return () => {
      active = false;
    };
  }, [id, isSupervisor]);

  useEffect(() => {
    if (!ready) return;
    if (isSupervisor && !student) return;
    let active = true;

    async function load() {
      try {
        setError('');
        const res = await getPersonalDashboard(id, isSupervisor ? student : '');
        if (active) setData(res.data);
      } catch (err) {
        if (active) setError(err?.response?.data?.message || 'Could not load the numbers');
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, student, ready, isSupervisor]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h2 className="text-2xl font-semibold">{isSupervisor ? 'Student view' : 'My numbers'}</h2>

      {isSupervisor && (
        <select
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          value={student}
          onChange={(e) => setStudent(e.target.value)}
        >
          {students.map((item) => (
            <option key={item._id} value={item._id}>
              {item.name}
            </option>
          ))}
        </select>
      )}

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="text-sm text-slate-500">Loading numbers...</p>}

      {data && (
        <>
          <p className="text-lg font-medium">{data.student.name}</p>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <div className="rounded-xl border bg-white p-4">
              <p className="text-xs uppercase text-slate-500">Tasks done</p>
              <p className="text-2xl font-semibold">
                {data.tasksDone} of {data.tasksTotal}
              </p>
            </div>
            <div className="rounded-xl border bg-white p-4">
              <p className="text-xs uppercase text-slate-500">Commits</p>
              <p className="text-2xl font-semibold">{data.commits}</p>
            </div>
            <div className="rounded-xl border bg-white p-4">
              <p className="text-xs uppercase text-slate-500">Meetings attended</p>
              <p className="text-2xl font-semibold">{data.meetingsAttended}</p>
            </div>
          </div>

          <div className="rounded-xl border bg-white p-4">
            <h3 className="mb-2 font-medium">Review results</h3>
            {data.reviewResults.length === 0 && (
              <p className="text-sm text-slate-500">No reviews yet.</p>
            )}
            <ul className="space-y-2 text-sm">
              {data.reviewResults.map((item) => (
                <li key={item.taskId} className="rounded bg-slate-50 p-2">
                  <b>{item.taskId}</b> {item.title} ({item.status}): {item.reviewNote}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
