import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSupervisorDashboard } from '../../api/dashboard.js';

const badge = {
  'On track': 'bg-green-100 text-green-700',
  'At risk': 'bg-yellow-100 text-yellow-800',
  Behind: 'bg-red-100 text-red-700',
};

function dateText(value) {
  return value ? new Date(value).toLocaleDateString() : 'None';
}

export default function SupervisorDashboard() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await getSupervisorDashboard();
        setRows(res.data);
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not load the dashboard');
      }
    }
    load();
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <h1 className="text-2xl font-semibold">My groups</h1>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-xs uppercase text-gray-600">
            <tr>
              <th className="px-3 py-2">Group</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Tasks done</th>
              <th className="px-3 py-2">Last activity</th>
              <th className="px-3 py-2">Last meeting</th>
              <th className="px-3 py-2">Next milestone</th>
              <th className="px-3 py-2">To review</th>
              <th className="px-3 py-2">Reasons</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan="8" className="px-3 py-4 text-gray-500">No groups yet.</td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.group._id} className="border-t border-gray-100 align-top">
                <td className="px-3 py-2">
                  <Link to={`/groups/${row.group._id}/dashboard`} className="text-blue-600">{row.group.name}</Link>
                </td>
                <td className="px-3 py-2">
                  <span className={`rounded px-2 py-1 text-xs font-medium ${badge[row.status]}`}>{row.status}</span>
                </td>
                <td className="px-3 py-2">{row.progress}%</td>
                <td className="px-3 py-2">{dateText(row.lastActivity)}</td>
                <td className="px-3 py-2">{dateText(row.lastMeeting)}</td>
                <td className="px-3 py-2">
                  {row.nextMilestone ? `${row.nextMilestone.name} (${dateText(row.nextMilestone.deadline)})` : 'None'}
                </td>
                <td className="px-3 py-2">{row.waitingReview}</td>
                <td className="px-3 py-2">
                  {row.flags.length === 0 ? '-' : row.flags.map((flag) => <p key={flag}>{flag}</p>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}