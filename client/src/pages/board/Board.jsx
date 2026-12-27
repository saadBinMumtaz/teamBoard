import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { useAuth } from '../../context/AuthContext.jsx';
import { getGroup } from '../../api/groups.js';
import { getMilestones } from '../../api/milestones.js';
import { listTasks, createTask, moveTask } from '../../api/tasks.js';
import Modal from '../../components/common/Modal.jsx';
import TaskModal from './TaskModal.jsx';
import useGroupSocket from '../../hooks/useGroupSocket.js';

const columns = [
  ['todo', 'To do'],
  ['inprogress', 'In progress'],
  ['review', 'Review'],
  ['done', 'Done'],
];

const emptyTask = {
  title: '',
  description: '',
  priority: 'medium',
  dueDate: '',
  assignee: '',
  milestone: '',
  needsApproval: false,
};

function Card({ task, draggable, onOpen }) {
  const drag = useDraggable({ id: task._id, disabled: !draggable });
  const style = drag.transform
    ? { transform: `translate(${drag.transform.x}px,${drag.transform.y}px)`, zIndex: 10 }
    : undefined;
  return (
    <article
      ref={drag.setNodeRef}
      {...drag.listeners}
      {...drag.attributes}
      style={style}
      onClick={onOpen}
      className={
        'relative rounded-lg border bg-white p-3 shadow-sm cursor-pointer ' +
        (draggable ? 'cursor-grab touch-none' : '')
      }
    >
      <p className="text-xs text-slate-500">
        {task.taskId} · {task.priority}
      </p>
      <h3 className="font-semibold text-slate-900">{task.title}</h3>
      <p className="text-sm text-slate-600">Assignee: {task.assignee?.name || 'Unassigned'}</p>
      {task.milestone?.name && (
        <p className="text-xs text-blue-700">Milestone: {task.milestone.name}</p>
      )}
      {task.dueDate && (
        <p className="text-xs text-slate-500">Due {new Date(task.dueDate).toLocaleDateString()}</p>
      )}
      {task.needsApproval && <p className="text-xs text-amber-700">Needs approval</p>}
      {task.reviewNote && (
        <p className="mt-1 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
          Review note: {task.reviewNote}
        </p>
      )}
    </article>
  );
}

function Column({ status, title, tasks, draggable, onOpen }) {
  const drop = useDroppable({ id: status });
  return (
    <section
      ref={drop.setNodeRef}
      className={
        'min-h-48 rounded-xl p-3 space-y-3 ' + (drop.isOver ? 'bg-blue-100' : 'bg-slate-100')
      }
    >
      <h2 className="font-semibold text-slate-800">
        {title} ({tasks.length})
      </h2>
      {tasks.map((task) => (
        <Card
          key={task._id}
          task={task}
          draggable={draggable}
          onOpen={() => onOpen(task._id)}
        />
      ))}
    </section>
  );
}

export default function Board() {
  const { id } = useParams();
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [group, setGroup] = useState(null);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [form, setForm] = useState(emptyTask);
  const [busy, setBusy] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const load = useCallback(async () => {
    setError('');
    try {
      const [t, g] = await Promise.all([listTasks(id), getGroup(id)]);
      setTasks(t.data);
      setGroup(g.data);
      const sessionId = g.data?.session?._id || g.data?.session;
      if (sessionId) {
        const m = await getMilestones(sessionId).catch(() => ({ data: [] }));
        setMilestones(Array.isArray(m.data) ? m.data : []);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load board');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  useGroupSocket(id, 'task:changed', load);

  const student =
    user?.role === 'student' &&
    group?.members?.some((m) => String(m._id || m) === String(user?._id));
  const canCreate =
    group?.status !== 'completed' &&
    (student ||
      (user?.role === 'supervisor' &&
        String(group?.supervisor?._id || group?.supervisor) === String(user?._id)));

  async function onDragEnd(event) {
    const status = event.over?.id;
    const task = tasks.find((t) => t._id === event.active.id);
    if (!student || !task || !columns.some((c) => c[0] === status) || task.status === status) {
      return;
    }
    setError('');
    try {
      await moveTask(task._id, status);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not move task');
    }
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await createTask({
        ...form,
        groupId: id,
        dueDate: form.dueDate || undefined,
        assignee: form.assignee || undefined,
        milestone: form.milestone || undefined,
      });
      setOpen(false);
      setForm(emptyTask);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Could not create task');
    } finally {
      setBusy(false);
    }
  }

  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  return (
    <section className="space-y-4">
      <div className="flex justify-between gap-3">
        <h2 className="text-xl font-bold">Kanban board</h2>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="rounded border bg-white px-3 py-1 text-sm">
            Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded bg-blue-600 px-3 py-1 text-sm text-white"
            >
              Add task
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading board...</p>
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {columns.map(([status, title]) => (
              <Column
                key={status}
                status={status}
                title={title}
                tasks={tasks.filter((t) => t.status === status)}
                draggable={student && group?.status !== 'completed'}
                onOpen={setSelectedTask}
              />
            ))}
          </div>
        </DndContext>
      )}

      {selectedTask && (
        <TaskModal
          taskId={selectedTask}
          groupId={id}
          group={group}
          milestones={milestones}
          onClose={() => setSelectedTask(null)}
          onChanged={load}
        />
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add task">
        <form onSubmit={submit} className="space-y-3 text-sm">
          <label className="block">
            Title
            <input required {...field('title')} className="mt-1 block w-full rounded border p-2" />
          </label>
          <label className="block">
            Description
            <textarea {...field('description')} className="mt-1 block w-full rounded border p-2" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              Priority
              <select {...field('priority')} className="mt-1 block w-full rounded border p-2 bg-white">
                {['low', 'medium', 'high'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Due date
              <input type="date" {...field('dueDate')} className="mt-1 block w-full rounded border p-2" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              Assignee
              <select {...field('assignee')} className="mt-1 block w-full rounded border p-2 bg-white">
                <option value="">Unassigned</option>
                {group?.members?.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Milestone
              <select {...field('milestone')} className="mt-1 block w-full rounded border p-2 bg-white">
                <option value="">None</option>
                {milestones.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.needsApproval}
              onChange={(e) => setForm((f) => ({ ...f, needsApproval: e.target.checked }))}
            />
            Needs supervisor approval
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save task'}
          </button>
        </form>
      </Modal>
    </section>
  );
}
