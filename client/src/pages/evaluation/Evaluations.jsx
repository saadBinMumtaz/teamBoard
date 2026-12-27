import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSessions } from '../../api/dashboard.js';
import { createEvaluation, getEvaluations, setPanels } from '../../api/evaluations.js';
import { listGroups } from '../../api/groups.js';
import { getUsers } from '../../api/users.js';
import { useAuth } from '../../context/AuthContext.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Loading from '../../components/common/Loading.jsx';

const errorText = (err) => err.response?.data?.message || 'Something went wrong';
const input = 'border border-slate-300 rounded px-2 py-1.5 text-sm bg-white';
const emptyPanel = { evaluators: [], groups: [], date: '', time: '', room: '' };

export default function Evaluations() {
  const { user } = useAuth();
  const isCoordinator = user?.role === 'coordinator';

  const [sessions, setSessions] = useState([]);
  const [session, setSession] = useState('');
  const [list, setList] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);
  const [allGroups, setAllGroups] = useState([]);
  const [form, setForm] = useState({ name: '', type: 'mid' });
  const [rubric, setRubric] = useState([{ criterion: '', maxMarks: '' }]);
  const [panelFor, setPanelFor] = useState('');
  const [panel, setPanel] = useState(emptyPanel);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    Promise.all([
      getSessions(),
      getUsers().catch(() => ({ data: [] })),
      listGroups(false).catch(() => ({ data: [] })),
    ])
      .then(([sRes, uRes, gRes]) => {
        const rows = Array.isArray(sRes) ? sRes : sRes?.data || [];
        setSessions(rows);
        if (rows[0]) setSession(rows[0]._id);
        else setLoading(false);

        const users = Array.isArray(uRes?.data) ? uRes.data : [];
        setStaffUsers(
          users.filter(
            (u) => u.isActive && ['supervisor', 'coordinator', 'admin'].includes(u.role)
          )
        );
        setAllGroups(Array.isArray(gRes?.data) ? gRes.data : []);
      })
      .catch((err) => {
        setError(errorText(err));
        setLoading(false);
      });
  }, []);

  const load = () => {
    setLoading(true);
    setError('');
    return getEvaluations(session)
      .then(setList)
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (session) load();
  }, [session]);

  const sessionGroups = allGroups.filter(
    (g) => String(g.session?._id || g.session) === String(session)
  );
  const userNameById = Object.fromEntries(staffUsers.map((u) => [String(u._id), u.name]));
  const groupNameById = Object.fromEntries(allGroups.map((g) => [String(g._id), g.name]));

  const changeRow = (index, key, value) =>
    setRubric(rubric.map((row, i) => (i === index ? { ...row, [key]: value } : row)));

  const removeRow = (index) => {
    if (rubric.length <= 1) return;
    setRubric(rubric.filter((_, i) => i !== index));
  };

  const toggleItem = (key, id) => {
    setPanel((prev) => ({
      ...prev,
      [key]: prev[key].includes(id)
        ? prev[key].filter((x) => x !== id)
        : [...prev[key], id],
    }));
  };

  const create = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const clean = rubric.map((r) => ({
        criterion: r.criterion,
        maxMarks: Number(r.maxMarks),
      }));
      await createEvaluation({ session, name: form.name, type: form.type, rubric: clean });
      setForm({ name: '', type: 'mid' });
      setRubric([{ criterion: '', maxMarks: '' }]);
      setSuccess('Evaluation created.');
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const addPanel = async (evaluation) => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const old = evaluation.panels.map((p) => ({
        evaluators: p.evaluators,
        groups: p.groups,
        date: p.date,
        time: p.time,
        room: p.room,
      }));
      const fresh = {
        evaluators: panel.evaluators,
        groups: panel.groups,
        date: panel.date,
        time: panel.time,
        room: panel.room,
      };
      await setPanels(evaluation._id, [...old, fresh]);
      setPanel(emptyPanel);
      setPanelFor('');
      setSuccess('Panel saved and evaluators notified.');
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Evaluations</h1>
        <select
          className={input}
          value={session}
          onChange={(e) => {
            setSession(e.target.value);
            setPanelFor('');
            setPanel(emptyPanel);
          }}
        >
          {sessions.length === 0 && <option value="">No sessions</option>}
          {sessions.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {isCoordinator && (
        <form onSubmit={create} className="border rounded-xl bg-white p-4 space-y-3">
          <h2 className="font-medium">New evaluation</h2>
          <div className="flex flex-wrap gap-2">
            <input
              required
              className={`${input} flex-1 min-w-48`}
              placeholder="Evaluation name (e.g. Mid Defense)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <select
              className={input}
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              <option value="mid">Mid</option>
              <option value="final">Final</option>
            </select>
          </div>

          <div className="space-y-2">
            {rubric.map((row, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  required
                  className={`${input} flex-1`}
                  placeholder="Criterion"
                  value={row.criterion}
                  onChange={(e) => changeRow(i, 'criterion', e.target.value)}
                />
                <input
                  required
                  className={`${input} w-24`}
                  type="number"
                  min="1"
                  placeholder="Max"
                  value={row.maxMarks}
                  onChange={(e) => changeRow(i, 'maxMarks', e.target.value)}
                />
                {rubric.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(i)}
                    className="text-xs text-red-600 hover:underline px-1"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-3 items-center">
            <button
              type="button"
              className="text-sm text-blue-700 hover:underline"
              onClick={() => setRubric([...rubric, { criterion: '', maxMarks: '' }])}
            >
              + Add row
            </button>
            <button
              type="submit"
              disabled={busy || !session}
              className="bg-blue-600 text-white rounded-lg px-4 py-1.5 text-sm font-medium disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <Loading text="Loading evaluations..." />
      ) : list.length === 0 ? (
        <p className="text-sm text-slate-500">No evaluations for this session yet.</p>
      ) : (
        list.map((evaluation) => (
          <div key={evaluation._id} className="border rounded-xl bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                {evaluation.name} <span className="text-xs uppercase text-slate-500">({evaluation.type})</span>
              </p>
              <Link
                className="text-sm text-blue-700 hover:underline"
                to={`/evaluations/${evaluation._id}/sheet`}
              >
                Marks sheet
              </Link>
            </div>
            <p className="text-sm text-slate-600">
              Rubric: {evaluation.rubric.map((r) => `${r.criterion} (${r.maxMarks})`).join(', ')}
            </p>
            {evaluation.panels.map((p, i) => (
              <div key={i} className="rounded bg-slate-50 p-2.5 text-sm space-y-0.5">
                <p className="font-medium">
                  Panel {i + 1}: {p.date ? new Date(p.date).toLocaleDateString() : 'No date'}{' '}
                  {p.time} {p.room && `· Room ${p.room}`}
                </p>
                <p className="text-xs text-slate-600">
                  Evaluators:{' '}
                  {p.evaluators.map((id) => userNameById[String(id)] || id).join(', ')}
                </p>
                <p className="text-xs text-slate-600">
                  Groups: {p.groups.map((id) => groupNameById[String(id)] || id).join(', ')}
                </p>
              </div>
            ))}

            {isCoordinator &&
              (panelFor === evaluation._id ? (
                <div className="space-y-3 border-t pt-3">
                  <div>
                    <p className="text-xs font-medium text-slate-700 mb-1">Select evaluators</p>
                    <div className="flex flex-wrap gap-3">
                      {staffUsers.map((u) => (
                        <label key={u._id} className="flex items-center gap-1.5 text-sm">
                          <input
                            type="checkbox"
                            checked={panel.evaluators.includes(u._id)}
                            onChange={() => toggleItem('evaluators', u._id)}
                          />
                          <span>
                            {u.name} <span className="text-xs text-slate-400">({u.role})</span>
                          </span>
                        </label>
                      ))}
                      {staffUsers.length === 0 && (
                        <span className="text-xs text-slate-500">No active staff found.</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-slate-700 mb-1">Select groups</p>
                    <div className="flex flex-wrap gap-3">
                      {sessionGroups.map((g) => (
                        <label key={g._id} className="flex items-center gap-1.5 text-sm">
                          <input
                            type="checkbox"
                            checked={panel.groups.includes(g._id)}
                            onChange={() => toggleItem('groups', g._id)}
                          />
                          <span>{g.name}</span>
                        </label>
                      ))}
                      {sessionGroups.length === 0 && (
                        <span className="text-xs text-slate-500">
                          No groups in this session yet.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      className={input}
                      type="date"
                      value={panel.date}
                      onChange={(e) => setPanel({ ...panel, date: e.target.value })}
                    />
                    <input
                      className={input}
                      type="time"
                      value={panel.time}
                      onChange={(e) => setPanel({ ...panel, time: e.target.value })}
                    />
                    <input
                      className={input}
                      placeholder="Room"
                      value={panel.room}
                      onChange={(e) => setPanel({ ...panel, room: e.target.value })}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className="bg-blue-600 text-white rounded px-3 py-1.5 text-sm disabled:opacity-50"
                      onClick={() => addPanel(evaluation)}
                    >
                      {busy ? 'Saving...' : 'Save panel'}
                    </button>
                    <button
                      type="button"
                      className="border border-slate-300 rounded px-3 py-1.5 text-sm"
                      onClick={() => {
                        setPanelFor('');
                        setPanel(emptyPanel);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="text-sm text-blue-700 hover:underline"
                  onClick={() => {
                    setPanelFor(evaluation._id);
                    setPanel(emptyPanel);
                  }}
                >
                  + Add panel
                </button>
              ))}
          </div>
        ))
      )}
    </div>
  );
}
