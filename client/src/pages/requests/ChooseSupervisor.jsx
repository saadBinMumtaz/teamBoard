import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getGroup } from '../../api/groups.js';
import { listSupervisors, sendRequest, myRequests } from '../../api/requests.js';
import { useAuth } from '../../context/AuthContext.jsx';

export default function ChooseSupervisor() {
  const { id } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [supervisors, setSupervisors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSelected('');

    async function load() {
      try {
        const gRes = await getGroup(id);
        if (!active) return;
        const g = gRes.data;
        setGroup(g);

        const supRes = await listSupervisors(g.session?._id || g.session);
        if (active) setSupervisors(supRes.data || []);

        const isLeader = String(g.leader?._id || g.leader) === String(user?._id);
        if (isLeader) {
          const rRes = await myRequests(id);
          if (active) setRequests(rRes.data || []);
        }
      } catch (e) {
        if (active) setError(e.response?.data?.message || 'Could not load supervisors');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, user?._id]);

  const isLeader = String(group?.leader?._id || group?.leader) === String(user?._id);
  const pendingBySup = new Set(
    requests.filter((r) => r.status === 'pending').map((r) => String(r.supervisor))
  );
  const selectedSup = supervisors.find((s) => String(s._id) === String(selected));
  const supNameById = Object.fromEntries(supervisors.map((s) => [String(s._id), s.name]));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await sendRequest({ groupId: id, supervisorId: selected, message });
      setRequests((prev) => [res.data, ...prev]);
      setMessage('');
      setSelected('');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not send request');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Loading supervisors...</p>;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Choose supervisor</h2>
      {error && (
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {group?.supervisor && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          This group already has a supervisor: <strong>{group.supervisor.name}</strong>.
        </p>
      )}

      {!group?.supervisor && !isLeader && (
        <p className="rounded-lg border bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Only the group leader can send supervisor requests.
        </p>
      )}

      {!supervisors.length && <p className="text-sm text-slate-500">No supervisors available.</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {supervisors.map((s) => {
          const isPending = pendingBySup.has(String(s._id));
          const isChosen = String(selected) === String(s._id);
          return (
            <article
              key={s._id}
              className={`rounded-xl border bg-white p-4 space-y-1 ${
                isChosen ? 'border-blue-500 ring-1 ring-blue-500' : ''
              }`}
            >
              <h3 className="font-semibold text-slate-900">{s.name}</h3>
              <p className="text-sm text-slate-600">
                {s.area || 'General'} · {s.freePlaces} free places
              </p>
              {isLeader && !group?.supervisor && group?.status !== 'completed' && (
                <button
                  type="button"
                  disabled={!s.freePlaces || isPending}
                  onClick={() => setSelected(s._id)}
                  className="text-sm font-medium text-blue-700 hover:underline disabled:text-slate-400"
                >
                  {isPending ? 'Request pending' : isChosen ? 'Selected' : 'Select'}
                </button>
              )}
            </article>
          );
        })}
      </div>

      {selected && isLeader && !group?.supervisor && (
        <form onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-4">
          <p className="text-sm font-medium text-slate-800">
            Sending request to: <strong>{selectedSup?.name}</strong>
          </p>
          <label className="block text-sm">
            Message
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Briefly describe your project idea..."
              className="mt-1 block w-full rounded border p-2"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send request'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected('');
                setMessage('');
              }}
              className="rounded-lg border px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isLeader && requests.length > 0 && (
        <div className="space-y-2 rounded-xl border bg-white p-4">
          <h3 className="font-semibold text-sm text-slate-800">Request history</h3>
          {requests.map((r) => (
            <div key={r._id} className="rounded bg-slate-50 px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">
                  {supNameById[String(r.supervisor)] || 'Supervisor'}
                </span>
                <span className="capitalize text-xs text-slate-600">{r.status}</span>
              </div>
              {r.reason && <p className="text-xs text-red-700 mt-1">Reason: {r.reason}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
