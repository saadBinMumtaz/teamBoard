import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getGroup } from '../../api/groups.js';
import { listProposals, submitProposal, reviewProposal, approveProposal } from '../../api/proposals.js';

const blank = { title: '', abstract: '', problem: '', tech: '', fileUrl: '' };

export default function Proposal() {
  const { id } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [form, setForm] = useState(blank);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      const [g, p] = await Promise.all([getGroup(id), listProposals(id)]);
      setGroup(g.data);
      setProposals(p.data);
    } catch (e) { setError(e.response?.data?.message || 'Could not load proposals'); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const latest = proposals[0];
  const isStudent = user?.role === 'student' && group?.members?.some(m => String(m._id || m) === String(user?._id));
  const isSupervisor = user?.role === 'supervisor' && String(group?.supervisor?._id || group?.supervisor) === String(user?._id);
  async function run(action) {
    setBusy(true); setError('');
    try { await action(); setFeedback(''); await load(); }
    catch (e) { setError(e.response?.data?.message || 'Could not update proposal'); }
    finally { setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault();
    await run(async () => {
      await submitProposal({ group: id, ...form });
      setForm(blank);
    });
  }
  const field = name => ({ value: form[name], onChange: e => setForm(f => ({ ...f, [name]: e.target.value })) });
  return <section className="space-y-5">
    <h2 className="text-xl font-bold">Project proposal</h2>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {isStudent &&
      group?.supervisor &&
      !['approved', 'completed'].includes(group.status) &&
      (!latest || ['changes', 'rejected'].includes(latest.status)) && <form onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-4">
      <h3 className="font-semibold">Submit a version</h3>
      <label className="block">Title<input required {...field('title')} className="block w-full rounded border p-2" /></label>
      <label className="block">Abstract<textarea required {...field('abstract')} className="block w-full rounded border p-2" /></label>
      <label className="block">Problem<textarea required {...field('problem')} className="block w-full rounded border p-2" /></label>
      <label className="block">Technology<textarea required {...field('tech')} className="block w-full rounded border p-2" /></label>
      <label className="block">File URL (optional)<input type="url" {...field('fileUrl')} className="block w-full rounded border p-2" /></label>
      <button disabled={busy} className="rounded bg-blue-600 px-4 py-2 text-white">Submit proposal</button>
    </form>}
    {isStudent && !group?.supervisor && <p>Choose a supervisor before submitting a proposal.</p>}
    {!proposals.length && <p>No proposal versions yet.</p>}
    {proposals.map(p => <article key={p._id} className="space-y-2 rounded-xl border bg-white p-4">
      <header className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">Version {p.version}: {p.title}</h3><span>{p.status}</span></header>
      <p><strong>Abstract</strong> {p.abstract}</p><p><strong>Problem</strong> {p.problem}</p><p><strong>Technology</strong> {p.tech}</p>
      {p.fileUrl && <a className="text-blue-700 underline" href={p.fileUrl} target="_blank" rel="noreferrer">Proposal file</a>}
      {p.feedback && <p className="rounded bg-amber-50 p-2">Feedback: {p.feedback}</p>}
    </article>)}
    {isSupervisor && latest?.status === 'submitted' && <div className="space-y-2 rounded-xl border bg-white p-4">
      <label className="block">Feedback<textarea value={feedback} onChange={e => setFeedback(e.target.value)} className="block w-full rounded border p-2" /></label>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => run(() => reviewProposal(latest._id, 'supervisorApproved', feedback))} className="rounded bg-green-700 px-3 py-2 text-white">Approve for coordinator</button>
        <button disabled={busy || !feedback.trim()} onClick={() => run(() => reviewProposal(latest._id, 'changes', feedback))} className="rounded border px-3 py-2">Ask for changes</button>
        <button disabled={busy || !feedback.trim()} onClick={() => run(() => reviewProposal(latest._id, 'rejected', feedback))} className="rounded bg-red-700 px-3 py-2 text-white">Reject</button>
      </div>
    </div>}
    {user?.role === 'coordinator' && latest?.status === 'supervisorApproved' && <button disabled={busy} onClick={() => run(() => approveProposal(latest._id))} className="rounded bg-green-700 px-4 py-2 text-white">Final approve</button>}
  </section>;
}