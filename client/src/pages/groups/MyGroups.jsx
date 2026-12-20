import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { listGroups } from '../../api/groups.js';

export default function MyGroups() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    listGroups(user?.role === 'student').then(r => { if (active) setGroups(r.data); })
      .catch(e => { if (active) setError(e.response?.data?.message || 'Could not load groups'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.role]);
  return <main className="space-y-4 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{user?.role === 'student' ? 'My groups' : 'Groups'}</h1>
      {user?.role === 'student' && <div className="flex gap-3 text-blue-700">
        <Link to="/groups/new">Create group</Link><Link to="/groups/join">Join group</Link>
      </div>}
    </div>
    {loading && <p>Loading groups…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!loading && !error && !groups.length && <p>No groups found.</p>}
    <div className="grid gap-4 md:grid-cols-2">
      {groups.map(g => {
        const role = String(g.leader?._id || g.leader) === String(user?._id) ? 'Leader'
          : String(g.supervisor?._id || g.supervisor) === String(user?._id) ? 'Supervisor'
          : user?.role === 'student' ? 'Member' : user?.role;
        const progress = g.taskTotal ? Math.round(100 * g.taskDone / g.taskTotal) : 0;
        return <article key={g._id} className="rounded-xl border bg-white p-4 space-y-2">
          <h2 className="text-lg font-semibold">{g.name}</h2>
          <p>{role} · {g.status}</p><p>Supervisor: {g.supervisor?.name || 'Not assigned'}</p>
          <p>Tasks: {g.taskDone || 0}/{g.taskTotal || 0} ({progress}%)</p>
          <div className="h-2 rounded bg-slate-200"><div className="h-2 rounded bg-blue-600" style={{ width: progress + '%' }} /></div>
          <Link className="text-blue-700" to={'/groups/' + g._id + '/board'}>Open board</Link>
        </article>;
      })}
    </div>
  </main>;
}