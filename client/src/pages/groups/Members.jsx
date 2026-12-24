import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getGroup } from '../../api/groups.js';
import api from '../../api/axios.js';

export default function Members() {
  const { id } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setGroup((await getGroup(id)).data); }
    catch (e) { setError(e.response?.data?.message || 'Could not load members'); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const isLeader = String(group?.leader?._id || group?.leader) === String(user?._id);
  const isCoordinator = user?.role === 'coordinator';
  async function perform(action) {
    setBusy(true); setError('');
    try { await action(); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Could not update members'); }
    finally { setBusy(false); }
  }
  function add(e) {
    e.preventDefault();
    return perform(async () => { await api.post('/api/groups/' + id + '/members', { email }); setEmail(''); });
  }
  return <section className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Group members</h2>
      {isLeader && <Link className="text-blue-700" to={'/groups/' + id + '/board'}>Open board</Link>}</header>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!group && !error && <p>Loading members…</p>}
    {group && <div className="space-y-3">{group.members?.map(member => {
      const leader = String(group.leader?._id || group.leader) === String(member._id);
      const supervisor = String(group.supervisor?._id || group.supervisor) === String(member._id);
      return <article key={member._id} className="flex flex-wrap items-center justify-between gap-3 rounded border bg-white p-3">
        <div><strong>{member.name}</strong><p className="text-sm text-slate-600">{leader ? 'Leader' : supervisor ? 'Supervisor' : 'Member'} · {member.email}</p></div>
        {isLeader && !leader && !supervisor && group.status !== 'approved' && <button disabled={busy} onClick={() => perform(() => api.put('/api/groups/' + id + '/leader', { userId: member._id }))} className="text-blue-700">Make leader</button>}
        {isCoordinator && !leader && <button disabled={busy} onClick={() => perform(() => api.delete('/api/groups/' + id + '/members/' + member._id))} className="text-red-700">Remove</button>}
      </article>;
    })}</div>}
    {isLeader && group?.status !== 'approved' && <form onSubmit={add} className="flex gap-2 rounded border bg-white p-3">
      <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Student email" className="min-w-0 flex-1 rounded border p-2" />
      <button disabled={busy} className="rounded bg-blue-600 px-3 text-white">Add member</button>
    </form>}
  </section>;
}