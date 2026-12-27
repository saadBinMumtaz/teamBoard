import ExportButtons from './ExportButtons.jsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSessions, getDepartmentDashboard } from '../../api/dashboard.js';

const badge = {
  'At risk': 'bg-yellow-100 text-yellow-800',
  Behind: 'bg-red-100 text-red-700',
};

function Card({ title, value }) {
  return (
    <div className="rounded border border-gray-200 bg-white p-4">
      <p className="text-xs uppercase text-gray-500">{title}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

export default function DepartmentDashboard() {
  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState('');
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('All');
  const [error, setError] = useState('');

  useEffect(() => {
    async function start() {
      try {
        const res = await getSessions();
        const list = Array.isArray(res.data) ? res.data : res.data.sessions || [];
        setSessions(list);
        if (list.length > 0) setSession(list[0]._id);
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not load the sessions');
      }
    }
    start();
  }, []);

  useEffect(() => {
    if (!session) return;
    async function load() {
      try {
        setError('');
        const res = await getDepartmentDashboard(session);
        setData(res.data);
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not load the dashboard');
      }
    }
    load();
  }, [session]);

  const flagged = data ? data.flagged.filter((row) => filter === 'All' || row.status === filter) : [];
  const cell = 'px-3 py-2';
  const head = 'bg-gray-100 text-xs uppercase text-gray-600';

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Department dashboard</h1>
        <div className="flex flex-wrap items-center gap-3">
          <select className="rounded border border-gray-300 bg-white px-3 py-2 text-sm" value={session} onChange={(e) => setSession(e.target.value)}>
            {sessions.map((item) => (
              <option key={item._id} value={item._id}>{item.name}</option>
            ))}
          </select>
          {session && <ExportButtons session={session} />}
        </div>
      </div>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <Card title="All groups" value={data.groups.total} />
            <Card title="Forming" value={data.groups.byStatus.forming} />
            <Card title="Pending" value={data.groups.byStatus.pending} />
            <Card title="Approved" value={data.groups.byStatus.approved} />
            <Card title="Completed" value={data.groups.byStatus.completed} />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="overflow-x-auto rounded border border-gray-200 bg-white">
              <p className="p-3 font-medium">Supervisor load</p>
              <table className="w-full text-left text-sm">
                <thead className={head}><tr><th className={cell}>Supervisor</th><th className={cell}>Groups</th></tr></thead>
                <tbody>
                  {data.supervisorLoad.map((row) => (
                    <tr key={row._id} className="border-t border-gray-100">
                      <td className={cell}>{row.name}</td>
                      <td className={`${cell} ${row.groups > row.limit ? 'font-medium text-red-600' : ''}`}>{row.groups} of {row.limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded border border-gray-200 bg-white">
              <p className="p-3 font-medium">Milestones</p>
              <table className="w-full text-left text-sm">
                <thead className={head}><tr><th className={cell}>Milestone</th><th className={cell}>Deadline</th><th className={cell}>Accepted</th></tr></thead>
                <tbody>
                  {data.milestones.map((row) => (
                    <tr key={row._id} className="border-t border-gray-100">
                      <td className={cell}>{row.name}{row.overdue && <span className="ml-2 rounded bg-red-100 px-2 text-xs text-red-700">Overdue</span>}</td>
                      <td className={cell}>{new Date(row.deadline).toLocaleDateString()}</td>
                      <td className={cell}>{row.accepted} of {row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-x-auto rounded border border-gray-200 bg-white">
            <div className="flex items-center justify-between p-3">
              <p className="font-medium">Flagged groups</p>
              <select className="rounded border border-gray-300 px-2 py-1 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option>All</option>
                <option>At risk</option>
                <option>Behind</option>
              </select>
            </div>
            <table className="w-full text-left text-sm">
              <thead className={head}><tr><th className={cell}>Group</th><th className={cell}>Supervisor</th><th className={cell}>Status</th><th className={cell}>Reasons</th></tr></thead>
              <tbody>
                {flagged.length === 0 && <tr><td colSpan="4" className={`${cell} text-gray-500`}>No flagged groups.</td></tr>}
                {flagged.map((row) => (
                  <tr key={row.group._id} className="border-t border-gray-100 align-top">
                    <td className={cell}><Link to={`/groups/${row.group._id}/dashboard`} className="text-blue-600">{row.group.name}</Link></td>
                    <td className={cell}>{row.supervisor}</td>
                    <td className={cell}><span className={`rounded px-2 py-1 text-xs font-medium ${badge[row.status]}`}>{row.status}</span></td>
                    <td className={cell}>{row.flags.map((flag) => <p key={flag}>{flag}</p>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}