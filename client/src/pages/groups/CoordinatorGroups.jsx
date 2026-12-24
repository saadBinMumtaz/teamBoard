import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios.js';

export default function CoordinatorGroups() {
  const [groups, setGroups] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [selection, setSelection] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try {
      const [g, s] = await Promise.all([api.get('/api/groups'), api.get('/api/users', { params: { role: 'supervisor' } })]);
      const withProposalStatus = await Promise.all(g.data.map(async group => {
        try {
          const response = await api.get('/api/proposals', { params: { group: group._id } });
          return { ...group, proposalStatus: response.data[0]?.status || 'No proposal' };
        } catch { return { ...group, proposalStatus: 'Unavailable' }; }
      }));
      setGroups(withProposalStatus); setSupervisors(s.data);
    } catch (e) { setError(e.response?.data?.message || 'Could not load groups'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function assign(groupId) {
    const supervisorId = selection[groupId];
    if (!supervisorId) return;
    setBusy(groupId); setError('');
    try { await api.put('/api/groups/' + groupId + '/supervisor', { supervisorId }); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Could not assign supervisor'); }
    finally { setBusy(''); }
  }
  return <main className="space-y-4 p-4">
    <h1 className="text-2xl font-bold">Coordinator groups</h1>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm">
      <thead className="bg-slate-100"><tr><th className="p-3">Group</th><th className="p-3">Session</th><th className="p-3">Status</th><th className="p-3">Supervisor</th><th className="p-3">Proposal</th><th className="p-3">Actions</th></tr></thead>
      <tbody>{groups.map(g => <tr key={g._id} className="border-t">
        <td className="p-3">{g.name}</td><td className="p-3">{g.session?.name || '—'}</td><td className="p-3">{g.status}</td>
        <td className="p-3">{g.supervisor?.name || 'Unassigned'}</td><td className="p-3">{g.proposalStatus}</td>
        <td className="p-3"><div className="flex flex-wrap gap-2">
          <select aria-label={'Supervisor for ' + g.name} value={selection[g._id] || ''} onChange={e => setSelection(s => ({ ...s, [g._id]: e.target.value }))} className="rounded border p-1">
            <option value="">Assign supervisor</option>{supervisors.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
          <button disabled={busy === g._id || !selection[g._id]} onClick={() => assign(g._id)} className="rounded bg-blue-600 px-2 text-white">Assign</button>
          <Link className="text-blue-700" to={'/groups/' + g._id + '/proposal'}>Open</Link>
        </div></td>
      </tr>)}</tbody>
    </table></div>
    {!groups.length && <p>No groups found.</p>}
  </main>;
}