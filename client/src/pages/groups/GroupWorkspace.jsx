import { useEffect, useState } from 'react';
import { NavLink, Outlet, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getGroup } from '../../api/groups.js';

const tabs = [
  ['board', 'Board'],
  ['proposal', 'Proposal'],
  ['chat', 'Chat'],
  ['files', 'Files'],
  ['meetings', 'Meetings'],
  ['milestones', 'Milestones'],
  ['dashboard', 'Dashboard'],
  ['reports', 'Reports'],
  ['members', 'Members'],
  ['repo', 'Repo'],
];

export default function GroupWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setGroup((prev) => (prev && String(prev._id) === String(id) ? prev : null));
    getGroup(id)
      .then((r) => {
        if (active) setGroup(r.data);
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || 'Could not load group');
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (error) return <p role="alert" className="p-4 text-red-700">{error}</p>;
  if (!group) return <p className="p-4 text-sm text-slate-500">Loading group…</p>;

  const base = '/groups/' + id;
  const visible = tabs.filter(
    ([key]) => user?.role !== 'supervisor' || !['members', 'repo'].includes(key)
  );
  const leader = String(group.leader?._id || group.leader) === String(user?._id);

  return (
    <div className="space-y-4">
      <header className="rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{group.name}</h1>
            <p className="text-sm text-slate-600 capitalize">
              {group.status} · Supervisor: {group.supervisor?.name || 'Not assigned'}
            </p>
          </div>
          {leader && !group.supervisor && group.status !== 'completed' && (
            <NavLink
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
              to={base + '/request-supervisor'}
            >
              Choose supervisor
            </NavLink>
          )}
        </div>
      </header>
      <nav className="flex flex-wrap gap-2 border-b pb-3">
        {visible.map(([key, label]) => (
          <NavLink
            key={key}
            to={base + '/' + key}
            className={({ isActive }) =>
              'rounded-lg px-3 py-1.5 text-sm font-medium transition ' +
              (isActive ? 'bg-blue-600 text-white' : 'bg-white border text-slate-700 hover:bg-slate-100')
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
