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
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setGroup((await getGroup(id)).data);
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load members');
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const isLeader = String(group?.leader?._id || group?.leader) === String(user?._id);
  const isCoordinator = user?.role === 'coordinator';
  const canAdd =
    group &&
    group.status !== 'completed' &&
    (isCoordinator || (isLeader && group.status !== 'approved'));

  async function perform(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not update members');
    } finally {
      setBusy(false);
    }
  }

  function add(e) {
    e.preventDefault();
    return perform(async () => {
      await api.post('/api/groups/' + id + '/members', { email });
      setEmail('');
    });
  }

  async function copyInvite() {
    if (!group?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(group.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy invite code');
    }
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Group members</h2>
        {isLeader && (
          <Link className="text-blue-700 hover:underline text-sm" to={'/groups/' + id + '/board'}>
            Open board
          </Link>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {!group && !error && <p className="text-sm text-slate-500">Loading members…</p>}

      {group?.inviteCode && !['approved', 'completed'].includes(group.status) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm">
          <div>
            <span className="text-slate-600">Invite code: </span>
            <code className="font-mono font-semibold text-blue-900">{group.inviteCode}</code>
          </div>
          <button
            type="button"
            onClick={copyInvite}
            className="rounded border border-blue-300 bg-white px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
          >
            {copied ? 'Copied' : 'Copy code'}
          </button>
        </div>
      )}

      {group && (
        <div className="space-y-3">
          {group.members?.map((member) => {
            const leader = String(group.leader?._id || group.leader) === String(member._id);
            const supervisor =
              String(group.supervisor?._id || group.supervisor) === String(member._id);
            const canRemove =
              !leader &&
              group.status !== 'completed' &&
              (isCoordinator || (isLeader && group.status !== 'approved'));
            return (
              <article
                key={member._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border bg-white p-3"
              >
                <div>
                  <strong>{member.name}</strong>
                  <p className="text-sm text-slate-600">
                    {leader ? 'Leader' : supervisor ? 'Supervisor' : 'Member'} · {member.email}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  {isLeader &&
                    !leader &&
                    !supervisor &&
                    !['approved', 'completed'].includes(group.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          perform(() =>
                            api.put('/api/groups/' + id + '/leader', { userId: member._id })
                          )
                        }
                        className="text-blue-700 hover:underline disabled:opacity-50"
                      >
                        Make leader
                      </button>
                    )}
                  {canRemove && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        perform(() => api.delete('/api/groups/' + id + '/members/' + member._id))
                      }
                      className="text-red-700 hover:underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {canAdd && (
        <form onSubmit={add} className="flex gap-2 rounded border bg-white p-3">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Student email"
            className="min-w-0 flex-1 rounded border p-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            Add member
          </button>
        </form>
      )}
    </section>
  );
}
