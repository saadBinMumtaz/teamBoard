import { Router } from 'express';
import Group from '../models/Group.js';
import Milestone from '../models/Milestone.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, getGroupRole, isGroupOpen } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';
import { emitToGroup } from '../utils/socket.js';

const router = Router();
const statuses = ['todo', 'inprogress', 'review', 'done'];
router.use(protect);

async function taskRole(user, groupId) {
  const role = await getGroupRole(user._id, groupId);
  if (user.role === 'student' && ['leader', 'member'].includes(role)) return role;
  if (user.role === 'supervisor' && role === 'supervisor') return role;
  return null;
}

async function taskChanged(task, userId, text, group = null) {
  await logActivity(task.group, userId, text);
  if (task.assignee && String(task.assignee) !== String(userId)) {
    await notify(task.assignee, text, '/groups/' + task.group + '/board');
  }
  if (task.needsApproval && task.status === 'review') {
    const g = group || (await Group.findById(task.group).select('supervisor name'));
    if (g?.supervisor && String(g.supervisor) !== String(userId)) {
      await notify(g.supervisor, `${task.taskId} in ${g.name} is waiting for review`, '/groups/' + task.group + '/board');
    }
  }
  emitToGroup(task.group, 'task:changed', task);
}

async function validateTaskRefs(group, assignee, milestone) {
  if (assignee) {
    const isMember = group.members.some((m) => String(m) === String(assignee));
    if (!isMember) return 'Assignee must be a member of this group';
  }
  if (milestone) {
    const exists = await Milestone.exists({ _id: milestone, session: group.session });
    if (!exists) return 'Milestone does not belong to this group session';
  }
  return null;
}

function taskError(res, error) {
  if (error.name === 'CastError' || error.name === 'ValidationError') {
    return res.status(400).json({ message: error.message });
  }
  return res.status(500).json({ message: 'Could not process the task' });
}

router.post('/', async (req, res) => {
  try {
    const { groupId, title, description, status, assignee, priority, dueDate, milestone, needsApproval } = req.body ?? {};
    if (!groupId || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ message: 'Group and title are required' });
    }
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (!(await taskRole(req.user, group._id))) {
      return res.status(403).json({ message: 'Only group members and their supervisor can create tasks' });
    }

    const refError = await validateTaskRefs(group, assignee, milestone);
    if (refError) return res.status(400).json({ message: refError });

    const task = new Task({
      group: group._id,
      title: title.trim(),
      description,
      status,
      assignee,
      priority,
      dueDate,
      milestone,
      needsApproval,
      createdBy: req.user._id,
    });
    await task.validate();
    if (req.user.role === 'student' && task.needsApproval && task.status === 'done') {
      return res.status(400).json({ message: 'Tasks needing approval cannot be moved to done by students' });
    }
    const updatedGroup = await Group.findByIdAndUpdate(group._id, { $inc: { taskCounter: 1 } }, { returnDocument: 'after' });
    if (!updatedGroup) return res.status(404).json({ message: 'Group not found' });
    task.taskNo = updatedGroup.taskCounter;
    task.taskId = 'TB-' + task.taskNo;
    await task.save();
    await taskChanged(task, req.user._id, task.taskId + ' was created');
    return res.status(201).json(task);
  } catch (error) {
    return taskError(res, error);
  }
});

router.get('/', async (req, res) => {
  try {
    const groupId = req.query.group;
    if (!groupId) return res.status(400).json({ message: 'Group is required' });
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (!(await canAccessGroup(req.user, groupId))) {
      return res.status(403).json({ message: 'You cannot view tasks for this group' });
    }
    const tasks = await Task.find({ group: groupId })
      .populate('assignee', 'name email')
      .populate('milestone', 'name deadline')
      .sort({ taskNo: 1 });
    return res.json(tasks);
  } catch (error) {
    return taskError(res, error);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate('assignee', 'name email').populate('milestone', 'name deadline');
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (!(await canAccessGroup(req.user, task.group))) return res.status(403).json({ message: 'You cannot view this task' });
    const commits = await Commit.find({ task: task._id }).sort({ date: -1 });
    return res.json({ ...task.toObject(), commits });
  } catch (error) { return taskError(res, error); }
});

router.put('/:id/review', async (req, res) => {
  try {
    const { result, note } = req.body ?? {};
    if (!['approve', 'return'].includes(result)) return res.status(400).json({ message: 'Choose approve or return' });
    if (result === 'return' && !note?.trim()) return res.status(400).json({ message: 'A note is required when returning a task' });
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (!(await isGroupOpen(task.group))) return res.status(400).json({ message: 'This session is closed' });
    const role = await getGroupRole(req.user._id, task.group);
    if (req.user.role !== 'supervisor' || role !== 'supervisor') return res.status(403).json({ message: 'Only the group supervisor can review tasks' });
    if (task.status !== 'review' || !task.needsApproval) return res.status(400).json({ message: 'Task must be awaiting approval in review' });
    task.status = result === 'approve' ? 'done' : 'inprogress';
    task.reviewNote = result === 'return' ? note.trim() : '';
    await task.save();
    await taskChanged(task, req.user._id, task.taskId + (result === 'approve' ? ' approved' : ' returned for changes'));
    return res.json(task);
  } catch (error) { return taskError(res, error); }
});
router.put('/:id/move', async (req, res) => {
  try {
    const status = req.body?.status;
    if (!statuses.includes(status)) {
      return res.status(400).json({ message: 'Choose a valid task status' });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (!(await isGroupOpen(task.group))) return res.status(400).json({ message: 'This session is closed' });
    const role = await taskRole(req.user, task.group);
    if (!['leader', 'member'].includes(role)) {
      return res.status(403).json({ message: 'Only group students can move tasks' });
    }
    if (task.needsApproval && status === 'done') {
      return res.status(400).json({ message: 'This task needs supervisor approval' });
    }

    task.status = status;
    await task.save();
    await taskChanged(task, req.user._id, task.taskId + ' moved to ' + status);
    return res.json(task);
  } catch (error) {
    return taskError(res, error);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    const role = await taskRole(req.user, task.group);
    if (!role || (role === 'supervisor' && String(task.createdBy) !== String(req.user._id))) {
      return res.status(403).json({ message: 'You cannot edit this task' });
    }

    const group = await Group.findById(task.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });

    const body = req.body ?? {};
    const fields = ['title', 'description', 'priority', 'assignee', 'dueDate', 'milestone', 'needsApproval'];
    const hasField = (field) => Object.prototype.hasOwnProperty.call(body, field);
    if (!fields.some(hasField) && !hasField('status')) {
      return res.status(400).json({ message: 'No task fields supplied' });
    }
    const needsApprovalBefore = task.needsApproval;
    if (hasField('needsApproval') && role !== 'supervisor' && needsApprovalBefore && !body.needsApproval) {
      return res.status(403).json({ message: 'Only the supervisor can remove the approval requirement' });
    }
    const refError = await validateTaskRefs(
      group,
      hasField('assignee') ? body.assignee : null,
      hasField('milestone') ? body.milestone : null
    );
    if (refError) return res.status(400).json({ message: refError });
    for (const field of fields) {
      if (hasField(field)) task[field] = body[field];
    }
    if (hasField('title') && typeof task.title === 'string') task.title = task.title.trim();
    if (hasField('status') && body.status !== task.status) {
      if (role === 'supervisor') {
        return res.status(403).json({ message: 'Only group students can move tasks' });
      }
      if (!statuses.includes(body.status)) {
        return res.status(400).json({ message: 'Choose a valid task status' });
      }
      if (body.status === 'done' && (needsApprovalBefore || task.needsApproval)) {
        return res.status(400).json({ message: 'This task needs supervisor approval' });
      }
      task.status = body.status;
    }
    await task.save();
    await taskChanged(task, req.user._id, task.taskId + ' was updated');
    return res.json(task);
  } catch (error) {
    return taskError(res, error);
  }
});

export default router;
