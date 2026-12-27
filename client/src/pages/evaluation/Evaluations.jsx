import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSessions } from '../../api/dashboard.js';
import { createEvaluation, getEvaluations, setPanels } from '../../api/evaluations.js';

const split = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);
const errorText = (err) => err.response?.data?.message || 'Something went wrong';
const input = 'border rounded px-2 py-1 text-sm';

export default function Evaluations() {
  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState('');
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: '', type: 'mid' });
  const [rubric, setRubric] = useState([{ criterion: '', maxMarks: '' }]);
  const [panelFor, setPanelFor] = useState('');
  const [panel, setPanel] = useState({ evaluators: '', groups: '', date: '', time: '', room: '' });
  const [message, setMessage] = useState('');

  useEffect(() => {
    getSessions()
      .then((res) => {
        const rows = Array.isArray(res) ? res : res?.data || [];
        setSessions(rows);
        if (rows[0]) setSession(rows[0]._id);
      })
      .catch((err) => setMessage(errorText(err)));
  }, []);

  const load = () => getEvaluations(session).then(setList).catch((err) => setMessage(errorText(err)));
  useEffect(() => {
    if (session) load();
  }, [session]);

  const changeRow = (index, key, value) =>
    setRubric(rubric.map((row, i) => (i === index ? { ...row, [key]: value } : row)));

  const create = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      const clean = rubric.map((r) => ({ criterion: r.criterion, maxMarks: Number(r.maxMarks) }));
      await createEvaluation({ session, name: form.name, type: form.type, rubric: clean });
      setForm({ name: '', type: 'mid' });
      setRubric([{ criterion: '', maxMarks: '' }]);
      setMessage('Evaluation created');
      load();
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  const addPanel = async (evaluation) => {
    setMessage('');
    try {
      const old = evaluation.panels.map((p) => ({
        evaluators: p.evaluators, groups: p.groups, date: p.date, time: p.time, room: p.room,
      }));
      const fresh = { evaluators: split(panel.evaluators), groups: split(panel.groups), date: panel.date, time: panel.time, room: panel.room };
      await setPanels(evaluation._id, [...old, fresh]);
      setPanel({ evaluators: '', groups: '', date: '', time: '', room: '' });
      setPanelFor('');
      setMessage('Panel saved and evaluators notified');
      load();
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-6">
      <h1 className="text-xl font-semibold">Evaluations</h1>
      {message && <p className="text-sm text-blue-700">{message}</p>}

      <select className={input} value={session} onChange={(e) => setSession(e.target.value)}>
        {sessions.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
      </select>

      <form onSubmit={create} className="border rounded p-3 space-y-2">
        <h2 className="font-medium">New evaluation</h2>
        <div className="flex gap-2">
          <input className={input} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className={input} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="mid">Mid</option>
            <option value="final">Final</option>
          </select>
        </div>
        {rubric.map((row, i) => (
          <div key={i} className="flex gap-2">
            <input className={input} placeholder="Criterion" value={row.criterion} onChange={(e) => changeRow(i, 'criterion', e.target.value)} />
            <input className={`${input} w-24`} type="number" placeholder="Max" value={row.maxMarks} onChange={(e) => changeRow(i, 'maxMarks', e.target.value)} />
          </div>
        ))}
        <div className="flex gap-2">
          <button type="button" className="text-sm underline" onClick={() => setRubric([...rubric, { criterion: '', maxMarks: '' }])}>+ Add row</button>
          <button type="submit" className="bg-blue-600 text-white rounded px-3 py-1 text-sm">Create</button>
        </div>
      </form>

      {list.map((evaluation) => (
        <div key={evaluation._id} className="border rounded p-3 space-y-2">
          <div className="flex justify-between">
            <p className="font-medium">{evaluation.name} ({evaluation.type})</p>
            <Link className="text-sm text-blue-700 underline" to={`/evaluations/${evaluation._id}/sheet`}>Marks sheet</Link>
          </div>
          <p className="text-sm text-gray-600">
            Rubric: {evaluation.rubric.map((r) => `${r.criterion} (${r.maxMarks})`).join(', ')}
          </p>
          {evaluation.panels.map((p, i) => (
            <p key={i} className="text-sm">
              Panel {i + 1}: {p.evaluators.length} evaluators, {p.groups.length} groups, {p.date ? new Date(p.date).toLocaleDateString() : 'no date'} {p.time} {p.room}
            </p>
          ))}
          {panelFor === evaluation._id ? (
            <div className="space-y-2">
              <input className={`${input} w-full`} placeholder="Evaluator user ids, comma separated" value={panel.evaluators} onChange={(e) => setPanel({ ...panel, evaluators: e.target.value })} />
              <input className={`${input} w-full`} placeholder="Group ids, comma separated" value={panel.groups} onChange={(e) => setPanel({ ...panel, groups: e.target.value })} />
              <div className="flex gap-2">
                <input className={input} type="date" value={panel.date} onChange={(e) => setPanel({ ...panel, date: e.target.value })} />
                <input className={input} type="time" value={panel.time} onChange={(e) => setPanel({ ...panel, time: e.target.value })} />
                <input className={input} placeholder="Room" value={panel.room} onChange={(e) => setPanel({ ...panel, room: e.target.value })} />
              </div>
              <button className="bg-blue-600 text-white rounded px-3 py-1 text-sm" onClick={() => addPanel(evaluation)}>Save panel</button>
            </div>
          ) : (
            <button className="text-sm underline" onClick={() => setPanelFor(evaluation._id)}>+ Add panel</button>
          )}
        </div>
      ))}
    </div>
  );
}