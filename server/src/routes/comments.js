import { Router } from 'express';
import Comment from '../models/Comment.js';
import Task from '../models/Task.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, isGroupOpen } from '../utils/groupAccess.js';
import { notify } from '../utils/notify.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
router.use(protect);

async function findTask(req, res, id) {
  if (!id) { res.status(400).json({ message: 'Task is required' }); return null; }
  const task = await Task.findById(id);
  if (!task) { res.status(404).json({ message: 'Task not found' }); return null; }
  if (!(await canAccessGroup(req.user, task.group))) {
    res.status(403).json({ message: 'Cannot access this task' }); return null;
  }
  return task;
}

function fail(res, error) {
  return res.status(error.name === 'CastError' ? 400 : 500).json({ message: 'Could not process comments' });
}

router.get('/', async (req, res) => {
  try {
    const task = await findTask(req, res, req.query.task);
    if (!task) return;
    return res.json(await Comment.find({ task: task._id }).populate('user', 'name').sort({ createdAt: 1 }));
  } catch (error) { return fail(res, error); }
});

router.post('/', async (req, res) => {
  try {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) return res.status(400).json({ message: 'Comment text is required' });
    const task = await findTask(req, res, req.body?.task);
    if (!task) return;
    if (!(await isGroupOpen(task.group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }
    const comment = await Comment.create({ task: task._id, user: req.user._id, text });
    await comment.populate('user', 'name');
    await logActivity(task.group, req.user._id, 'Comment added to ' + task.taskId);
    if (task.assignee && String(task.assignee) !== String(req.user._id)) {
      await notify(task.assignee, 'New comment on ' + task.taskId, '/groups/' + task.group + '/board');
    }
    return res.status(201).json(comment);
  } catch (error) { return fail(res, error); }
});

export default router;