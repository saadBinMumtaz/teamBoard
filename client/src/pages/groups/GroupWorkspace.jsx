import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getGroup } from '../../api/groups.js';

const tabs = [['board', 'Board'], ['proposal', 'Proposal'], ['chat', 'Chat'], ['files', 'Files'],
  ['meetings', 'Meetings'], ['milestones', 'Milestones'], ['dashboard', 'Dashboard'],
  ['reports', 'Reports'], ['members', 'Members'], ['repo', 'Repo']];

export default function GroupWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setGroup(null); setError('');
    getGroup(id).then(r => { if (active) setGroup(r.data); })
      .catch(e => { if (active) setError(e.response?.data?.message || 'Could not load group'); });
    return () => { active = false; };
  }, [id, location.pathname.includes('/request-supervisor')]);
  if (error) return <p role="alert" className="p-4 text-red-700">{error}</p>;
  if (!group) return <p className="p-4">Loading group…</p>;
  const base = '/groups/' + id;
  const visible = tabs.filter(([key]) => user?.role !== 'supervisor' || !['members', 'repo'].includes(key));
  const leader = String(group.leader?._id || group.leader) === String(user?._id);
  return <main className="space-y-4 p-4">
    {location.pathname.replace(/\/$/, '') === base && <Navigate to={base + '/board'} replace />}
    <header className="rounded-xl border bg-white p-4">
      <h1 className="text-2xl font-bold">{group.name}</h1>
      <p>{group.status} · Supervisor: {group.supervisor?.name || 'Not assigned'}</p>
      {leader && !group.supervisor && <NavLink className="text-blue-700" to={base + '/request-supervisor'}>Choose supervisor</NavLink>}
    </header>
    <nav className="flex flex-wrap gap-2 border-b pb-3">
      {visible.map(([key, label]) => <NavLink key={key} to={base + '/' + key}
        className={({ isActive }) => 'rounded px-3 py-1 text-sm ' + (isActive ? 'bg-blue-600 text-white' : 'bg-slate-100')}>{label}</NavLink>)}
    </nav>
    <Outlet />
  </main>;
}