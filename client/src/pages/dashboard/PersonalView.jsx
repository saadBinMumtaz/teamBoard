import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getMe, getGroupDashboard, getPersonalDashboard } from '../../api/dashboard.js';

export default function PersonalView() {
  const { id } = useParams();
  const [ready, setReady] = useState(false);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [students, setStudents] = useState([]);
  const [student, setStudent] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function start() {
      try {
        const me = await getMe();
        const user = me.data.user || me.data;
        if (user.role === 'supervisor') {
          setIsSupervisor(true);
          const group = await getGroupDashboard(id);
          setStudents(group.data.students);
          if (group.data.students.length > 0) setStudent(group.data.students[0]._id);
        }
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not load your numbers');
      }
      setReady(true);
    }
    start();
  }, [id]);

  useEffect(() => {
    if (!ready) return;
    if (isSupervisor && !student) return;
    async function load() {
      try {
        setError('');
        const res = await getPersonalDashboard(id, isSupervisor ? student : '');
        setData(res.data);
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not load the numbers');
      }
    }
    load();
  }, [id, student, ready, isSupervisor]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <h1 className="text-2xl font-semibold">{isSupervisor ? 'Student view' : 'My numbers'}</h1>

      {isSupervisor && (
        <select className="rounded border border-gray-300 px-3 py-2 text-sm" value={student} onChange={(e) => setStudent(e.target.value)}>
          {students.map((item) => (
            <option key={item._id} value={item._id}>{item.name}</option>
          ))}
        </select>
      )}

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {data && (
        <>
          <p className="text-lg">{data.student.name}</p>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded border border-gray-200 bg-white p-4">
              <p className="text-xs uppercase text-gray-500">Tasks done</p>
              <p className="text-2xl font-semibold">{data.tasksDone} of {data.tasksTotal}</p>
            </div>
            <div className="rounded border border-gray-200 bg-white p-4">
              <p className="text-xs uppercase text-gray-500">Commits</p>
              <p className="text-2xl font-semibold">{data.commits}</p>
            </div>
            <div className="rounded border border-gray-200 bg-white p-4">
              <p className="text-xs uppercase text-gray-500">Meetings attended</p>
              <p className="text-2xl font-semibold">{data.meetingsAttended}</p>
            </div>
          </div>

          <div className="rounded border border-gray-200 bg-white p-4">
            <h2 className="mb-2 font-medium">Review results</h2>
            {data.reviewResults.length === 0 && <p className="text-sm text-gray-500">No reviews yet.</p>}
            <ul className="space-y-2 text-sm">
              {data.reviewResults.map((item) => (
                <li key={item.taskId} className="rounded bg-gray-50 p-2">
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