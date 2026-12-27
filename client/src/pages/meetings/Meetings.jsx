import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getMeetings, createMeeting, makeTask, getGroup, getMe } from '../../api/meetings.js';

const emptyForm = { date: '', mode: 'inperson', attendees: [], agenda: '', notes: '', actionItems: [] };
const emptyItem = { text: '', assignee: '', dueDate: '' };

function errorText(err, fallback) {
  return err?.response?.data?.message || fallback;
}

export default function Meetings() {
  const { id } = useParams();
  const [meetings, setMeetings] = useState([]);
  const [members, setMembers] = useState([]);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [madeTasks, setMadeTasks] = useState({});

  async function loadMeetings() {
    try {
      const res = await getMeetings(id);
      setMeetings(res.data);
    } catch (err) {
      setError(errorText(err, 'Could not load meetings'));
    }
  }

  useEffect(() => {
    async function start() {
      await loadMeetings();
      try {
        const me = await getMe();
        const user = me.data.user || me.data;
        setIsSupervisor(user.role === 'supervisor');
        const group = await getGroup(id);
        const data = group.data.group || group.data;
        const list = (data.members || []).filter((m) => String(m._id || m) !== String(data.supervisor?._id || data.supervisor));
        setMembers(list.map((m) => ({ _id: m._id || m, name: m.name || 'Student' })));
      } catch (err) {
        setError(errorText(err, 'Could not load the group'));
      }
    }
    start();
  }, [id]);

  function setField(name, value) {
    setForm((old) => ({ ...old, [name]: value }));
  }

  function toggleAttendee(userId) {
    const has = form.attendees.includes(userId);
    setField('attendees', has ? form.attendees.filter((a) => a !== userId) : [...form.attendees, userId]);
  }

  function setItem(index, name, value) {
    setField('actionItems', form.actionItems.map((item, i) => (i === index ? { ...item, [name]: value } : item)));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const items = form.actionItems
        .filter((item) => item.text.trim())
        .map((item) => ({ text: item.text, assignee: item.assignee || undefined, dueDate: item.dueDate || undefined }));
      await createMeeting({ ...form, group: id, actionItems: items });
      setForm(emptyForm);
      setInfo('Meeting logged');
      loadMeetings();
    } catch (err) {
      setError(errorText(err, 'Could not log the meeting'));
    } finally {
      setBusy(false);
    }
  }

  async function turnIntoTask(meeting, item, index) {
    setError('');
    const key = `${meeting._id}-${index}`;
    setMadeTasks((old) => ({ ...old, [key]: 'busy' }));
    try {
      await makeTask({ groupId: id, title: item.text, assignee: item.assignee?._id || item.assignee || undefined, dueDate: item.dueDate || undefined });
      setMadeTasks((old) => ({ ...old, [key]: true }));
    } catch (err) {
      setMadeTasks((old) => ({ ...old, [key]: false }));
      setError(errorText(err, 'Could not make the task'));
    }
  }

  const input = 'w-full rounded border border-gray-300 px-3 py-2 text-sm';

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <h1 className="text-2xl font-semibold">Meetings</h1>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {info && <p className="rounded bg-green-50 p-3 text-sm text-green-700">{info}</p>}

      {isSupervisor && (
        <form onSubmit={submit} className="space-y-3 rounded border border-gray-200 bg-white p-4">
          <h2 className="font-medium">Log meeting</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input type="date" required className={input} value={form.date} onChange={(e) => setField('date', e.target.value)} />
            <select className={input} value={form.mode} onChange={(e) => setField('mode', e.target.value)}>
              <option value="inperson">In person</option>
              <option value="online">Online</option>
            </select>
          </div>
          <div>
            <p className="mb-1 text-sm text-gray-600">Attendees</p>
            <div className="flex flex-wrap gap-4">
              {members.map((m) => (
                <label key={m._id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.attendees.includes(m._id)} onChange={() => toggleAttendee(m._id)} />
                  {m.name}
                </label>
              ))}
            </div>
          </div>
          <textarea className={input} rows="2" placeholder="Agenda" value={form.agenda} onChange={(e) => setField('agenda', e.target.value)} />
          <textarea className={input} rows="3" placeholder="Notes" value={form.notes} onChange={(e) => setField('notes', e.target.value)} />

          <div className="space-y-2">
            <p className="text-sm text-gray-600">Action items</p>
            {form.actionItems.map((item, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-3">
                <input className={input} placeholder="What to do" value={item.text} onChange={(e) => setItem(index, 'text', e.target.value)} />
                <select className={input} value={item.assignee} onChange={(e) => setItem(index, 'assignee', e.target.value)}>
                  <option value="">No assignee</option>
                  {members.map((m) => (
                    <option key={m._id} value={m._id}>{m.name}</option>
                  ))}
                </select>
                <input type="date" className={input} value={item.dueDate} onChange={(e) => setItem(index, 'dueDate', e.target.value)} />
              </div>
            ))}
            <button type="button" className="text-sm text-blue-600" onClick={() => setField('actionItems', [...form.actionItems, { ...emptyItem }])}>
              + Add action item
            </button>
          </div>
          <button type="submit" disabled={busy} className="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? 'Saving...' : 'Save meeting'}</button>
        </form>
      )}

      <div className="space-y-4">
        {meetings.length === 0 && <p className="text-sm text-gray-500">No meetings yet.</p>}
        {meetings.map((meeting) => (
          <div key={meeting._id} className="space-y-2 rounded border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="font-medium">{new Date(meeting.date).toLocaleDateString()}</p>
              <span className="rounded bg-gray-100 px-2 py-1 text-xs">{meeting.mode === 'online' ? 'Online' : 'In person'}</span>
            </div>
            <p className="text-sm text-gray-600">Attendees: {meeting.attendees.map((a) => a.name).join(', ') || 'None'}</p>
            {meeting.agenda && <p className="text-sm"><b>Agenda:</b> {meeting.agenda}</p>}
            {meeting.notes && <p className="whitespace-pre-line text-sm"><b>Notes:</b> {meeting.notes}</p>}
            {meeting.actionItems.length > 0 && (
              <ul className="space-y-1 text-sm">
                {meeting.actionItems.map((item, index) => (
                  <li key={index} className="flex items-center justify-between gap-2 rounded bg-gray-50 p-2">
                    <span>
                      {item.text}
                      {item.assignee?.name && ` (${item.assignee.name})`}
                      {item.dueDate && `, due ${new Date(item.dueDate).toLocaleDateString()}`}
                    </span>
                    {isSupervisor && (
                      <button
                        disabled={Boolean(madeTasks[`${meeting._id}-${index}`])}
                        onClick={() => turnIntoTask(meeting, item, index)}
                        className="rounded bg-green-600 px-3 py-1 text-xs text-white disabled:bg-gray-400"
                      >
                        {madeTasks[`${meeting._id}-${index}`] === true
                          ? 'Task made'
                          : madeTasks[`${meeting._id}-${index}`] === 'busy'
                            ? 'Creating...'
                            : 'Make task'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}