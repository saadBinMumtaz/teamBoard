import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { joinGroup } from '../../api/groups.js';

export default function JoinGroup() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await joinGroup(code.trim());
      navigate('/groups/' + r.data._id + '/board');
    } catch (e) { setError(e.response?.data?.message || 'Could not join group'); }
    finally { setBusy(false); }
  }
  return <main className="p-4"><form onSubmit={submit} className="max-w-lg space-y-4 rounded-xl border bg-white p-5">
    <h1 className="text-xl font-bold">Join group</h1>
    <label className="block">Invite code<input required value={code} onChange={e => setCode(e.target.value.toUpperCase())} className="block w-full rounded border p-2" /></label>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button disabled={busy} className="rounded bg-blue-600 px-4 py-2 text-white">Join</button> <Link to="/groups">Cancel</Link>
  </form></main>;
}