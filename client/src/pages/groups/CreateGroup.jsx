import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../api/axios.js';
import { createGroup } from '../../api/groups.js';

export default function CreateGroup() {
  const [sessions, setSessions] = useState([]);
  const [name, setName] = useState('');
  const [session, setSession] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    api.get('/api/sessions').then(r => setSessions(r.data.filter(s => s.status === 'open')))
      .catch(e => setError(e.response?.data?.message || 'Could not load sessions'));
  }, []);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await createGroup({ name: name.trim(), session });
      navigate('/groups/' + r.data._id + '/board');
    } catch (e) { setError(e.response?.data?.message || 'Could not create group'); }
    finally { setBusy(false); }
  }
  return <main className="p-4"><form onSubmit={submit} className="max-w-lg space-y-4 rounded-xl border bg-white p-5">
    <h1 className="text-xl font-bold">Create group</h1>
    <label className="block">Group name<input required value={name} onChange={e => setName(e.target.value)} className="block w-full rounded border p-2" /></label>
    <label className="block">Session<select required value={session} onChange={e => setSession(e.target.value)} className="block w-full rounded border p-2">
      <option value="">Choose an open session</option>{sessions.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
    </select></label>
    {!sessions.length && <p>No open sessions available.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button disabled={busy || !sessions.length} className="rounded bg-blue-600 px-4 py-2 text-white">Create</button> <Link to="/groups">Cancel</Link>
  </form></main>;
}