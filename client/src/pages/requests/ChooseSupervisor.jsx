import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getGroup } from '../../api/groups.js';
import { listSupervisors, sendRequest, myRequests } from '../../api/requests.js';

export default function ChooseSupervisor() {
  const { id } = useParams();
  const [supervisors, setSupervisors] = useState([]);
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    getGroup(id).then(r => listSupervisors(r.data.session?._id || r.data.session))
      .then(r => { if (active) setSupervisors(r.data); })
      .catch(e => { if (active) setError(e.response?.data?.message || 'Could not load supervisors'); });
    myRequests(id).then(r => {
      if (active) setSent(Object.fromEntries(r.data.filter(item => item.status === 'pending').map(item => [String(item.supervisor), true])));
    }).catch(e => { if (active) setError(e.response?.data?.message || 'Could not load request status'); });
    return () => { active = false; };
  }, [id]);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await sendRequest({ groupId: id, supervisorId: selected, message });
      const next = { ...sent, [selected]: true };
      setSent(next);
      setMessage(''); setSelected('');
    } catch (e) { setError(e.response?.data?.message || 'Could not send request'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4">
    <h2 className="text-xl font-bold">Choose supervisor</h2>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!supervisors.length && <p>No supervisors available.</p>}
    {supervisors.map(s => <article key={s._id} className="rounded border bg-white p-3">
      <h3 className="font-semibold">{s.name}</h3><p>{s.area || 'General'} · {s.freePlaces} free places</p>
      <button disabled={!s.freePlaces || sent[s._id]} onClick={() => setSelected(s._id)} className="text-blue-700 disabled:text-slate-400">
        {sent[s._id] ? 'Request pending' : 'Select'}
      </button>
    </article>)}
    {selected && <form onSubmit={submit} className="space-y-2">
      <label className="block">Message<textarea required value={message} onChange={e => setMessage(e.target.value)} className="block w-full rounded border p-2" /></label>
      <button disabled={busy} className="rounded bg-blue-600 px-4 py-2 text-white">Send request</button>
    </form>}
  </section>;
}