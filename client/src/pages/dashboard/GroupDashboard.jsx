import ExportButtons from './ExportButtons.jsx';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts';
import { getGroupDashboard } from '../../api/dashboard.js';
import { useAuth } from '../../context/AuthContext.jsx';

function Card({ title, value, note }) {
  return (
    <div className="rounded border border-gray-200 bg-white p-4">
      <p className="text-xs uppercase text-gray-500">{title}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {note && <p className="text-xs text-gray-500">{note}</p>}
    </div>
  );
}

export default function GroupDashboard() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    async function load() {
      try {
        const res = await getGroupDashboard(id);
        if (active) setData(res.data);
      } catch (err) {
        if (active) setError(err?.response?.data?.message || 'Could not load the dashboard');
      }
    }
    load();
    return () => { active = false; };
  }, [id]);

  if (error) return <p className="m-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>;
  if (!data) return <p className="m-4 text-sm text-gray-500">Loading...</p>;

  const chartData = data.students.map((student) => ({
    name: student.name,
    'Tasks done': student.tasksDone,
    Commits: student.commits,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{data.group.name}: dashboard</h1>
        <div className="flex flex-wrap items-center gap-3">
          {['supervisor', 'coordinator', 'admin'].includes(user?.role) && (
            <ExportButtons groupId={id} />
          )}
          {['student', 'supervisor'].includes(user?.role) && (
            <Link to={`/groups/${id}/dashboard/me`} className="text-sm text-blue-600 hover:underline">
              {user?.role === 'supervisor' ? 'Student view' : 'My numbers'}
            </Link>
          )}
        </div>
      </div>

      {data.imbalance && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          Work is not balanced: one student finished more than {data.imbalancePercent}% of the done tasks.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card title="Tasks done" value={`${data.tasks.done} of ${data.tasks.total}`} />
        <Card title="Overdue tasks" value={data.tasks.overdue} />
        <Card title="Commits" value={data.commits} />
        <Card title="Meetings" value={data.meetings} />
      </div>

      <div className="rounded border border-gray-200 bg-white p-4">
        <p className="mb-2 text-sm">
          Milestones: {data.milestones.accepted} of {data.milestones.total} accepted ({data.milestones.percent}%)
        </p>
        <div className="h-3 w-full rounded bg-gray-200">
          <div className="h-3 rounded bg-green-500" style={{ width: `${data.milestones.percent}%` }} />
        </div>
      </div>

      <div className="h-72 rounded border border-gray-200 bg-white p-4">
        <p className="mb-2 text-sm">Work of each student</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="Tasks done" fill="#2563eb" />
            <Bar dataKey="Commits" fill="#16a34a" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}