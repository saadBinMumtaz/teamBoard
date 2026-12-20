import { useCallback, useEffect, useState } from 'react';
import { getInbox, acceptRequest, declineRequest } from '../../api/requests.js';

export default function Inbox() {
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [declining, setDeclining] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setRequests((await getInbox()).data); }
    catch (e) { setError(e.response?.data?.message || 'Could not load requests'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function answer(id, decline = false) {
    setBusy(true); setError('');
    try {
      if (decline) await declineRequest(id, reason);
      else await acceptRequest(id);
      setDeclining(''); setReason(''); await load();
    } catch (e) { setError(e.response?.data?.message || 'Could not answer request'); }
    finally { setBusy(false); }
  }
  return <main className="space-y-4 p-4"><h1 className="text-2xl font-bold">Supervisor requests</h1>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!requests.length && <p>No pending requests.</p>}
    {requests.map(r => <article key={r._id} className="space-y-2 rounded-xl border bg-white p-4">
      <h2 className="font-semibold">{r.group?.name || 'Group'}</h2><p>{r.message}</p>
      <p>Members: {r.group?.members?.map(m => m.name).join(', ') || 'None'}</p>
      <div className="flex gap-3"><button disabled={busy} onClick={() => answer(r._id)} className="text-blue-700">Accept</button>
      <button disabled={busy} onClick={() => { setDeclining(r._id); setReason(''); }} className="text-red-700">Decline</button></div>
      {declining === r._id && <form onSubmit={e => { e.preventDefault(); answer(r._id, true); }} className="space-y-2">
        <label className="block">Reason<textarea required value={reason} onChange={e => setReason(e.target.value)} className="block w-full rounded border p-2" /></label>
        <button disabled={busy} className="rounded border px-3 py-1">Confirm decline</button>
        <button type="button" onClick={() => setDeclining('')} className="ml-3">Cancel</button>
      </form>}
    </article>)}
  </main>;
}