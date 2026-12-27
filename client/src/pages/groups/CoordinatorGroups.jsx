import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios.js';

export default function CoordinatorGroups() {
  const [groups, setGroups] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [selection, setSelection] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [g, s] = await Promise.all([
        api.get('/api/groups'),
        api.get('/api/users', { params: { role: 'supervisor' } }),
      ]);
      const withProposalStatus = await Promise.all(
        g.data.map(async (group) => {
          try {
            const response = await api.get('/api/proposals', { params: { group: group._id } });
            return { ...group, proposalStatus: response.data[0]?.status || 'No proposal' };
          } catch {
            return { ...group, proposalStatus: 'Unavailable' };
          }
        })
      );
      setGroups(withProposalStatus);
      setSupervisors((s.data || []).filter((u) => u.isActive));
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load groups');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function assign(groupId) {
    const supervisorId = selection[groupId];
    if (!supervisorId) return;
    setBusy(groupId);
    setError('');
    try {
      await api.put('/api/groups/' + groupId + '/supervisor', { supervisorId });
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not assign supervisor');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Coordinator groups</h1>
      {error && (
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-slate-500">Loading groups...</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-3">Group</th>
                  <th className="p-3">Session</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Supervisor</th>
                  <th className="p-3">Proposal</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g._id} className="border-t">
                    <td className="p-3 font-medium">{g.name}</td>
                    <td className="p-3">{g.session?.name || '—'}</td>
                    <td className="p-3 capitalize">{g.status}</td>
                    <td className="p-3">{g.supervisor?.name || 'Unassigned'}</td>
                    <td className="p-3">{g.proposalStatus}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {g.status !== 'completed' && (
                          <>
                            <select
                              aria-label={'Supervisor for ' + g.name}
                              value={selection[g._id] || ''}
                              onChange={(e) =>
                                setSelection((s) => ({ ...s, [g._id]: e.target.value }))
                              }
                              className="rounded border bg-white p-1"
                            >
                              <option value="">Assign supervisor</option>
                              {supervisors.map((s) => (
                                <option key={s._id} value={s._id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busy === g._id || !selection[g._id]}
                              onClick={() => assign(g._id)}
                              className="rounded bg-blue-600 px-2.5 py-1 text-white disabled:opacity-50"
                            >
                              Assign
                            </button>
                          </>
                        )}
                        <Link
                          className="text-blue-700 hover:underline"
                          to={'/groups/' + g._id + '/proposal'}
                        >
                          Open
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!groups.length && <p className="text-sm text-slate-500">No groups found.</p>}
        </>
      )}
    </section>
  );
}
