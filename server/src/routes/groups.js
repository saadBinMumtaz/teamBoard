import { Router } from 'express';
import Group from '../models/Group.js';
import Session from '../models/Session.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';

const router = Router();
router.use(protect);

async function makeInviteCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const exists = await Group.exists({ inviteCode: code });
    if (!exists && code.length === 6) return code;
  }
  throw new Error('Could not make an invite code');
}

async function hasGroupInSession(userId, sessionId) {
  return Group.exists({
    session: sessionId,
    $or: [{ leader: userId }, { members: userId }],
  });
}

async function addTaskCounts(groups) {
  return Promise.all(
    groups.map(async (group) => {
      const taskTotal = await Task.countDocuments({ group: group._id });
      const taskDone = await Task.countDocuments({ group: group._id, status: 'done' });
      return { ...group.toObject(), taskDone, taskTotal };
    })
  );
}

router.post('/', async (req, res) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Only students can create a group' });
    }

    const name = req.body.name?.trim();
    const { session: sessionId } = req.body;
    if (!name || !sessionId) {
      return res.status(400).json({ message: 'Group name and session are required' });
    }

    const session = await Session.findById(sessionId);
    if (!session || session.status !== 'open') {
      return res.status(400).json({ message: 'Choose an open session' });
    }
    if (await hasGroupInSession(req.user._id, sessionId)) {
      return res.status(400).json({ message: 'You are already in a group for this session' });
    }

    const group = await Group.create({
      name,
      session: sessionId,
      leader: req.user._id,
      members: [req.user._id],
      inviteCode: await makeInviteCode(),
    });
    await logActivity(group._id, req.user._id, `${req.user.name} created the group`);
    return res.status(201).json(group);
  } catch (error) {
    return res.status(400).json({ message: error.code === 11000 ? 'Please try again' : error.message });
  }
});

router.post('/join', async (req, res) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Only students can join a group' });
    }
    const code = (req.body.code || req.body.inviteCode || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ message: 'Invite code is required' });

    const group = await Group.findOne({ inviteCode: code }).populate('session');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.status === 'approved') {
      return res.status(400).json({ message: 'This group is already approved' });
    }
    if (group.members.some((member) => String(member) === String(req.user._id))) {
      return res.status(400).json({ message: 'You are already in this group' });
    }
    if (group.members.length >= group.session.maxGroupSize) {
      return res.status(400).json({ message: 'This group is full' });
    }
    if (await hasGroupInSession(req.user._id, group.session._id)) {
      return res.status(400).json({ message: 'You are already in a group for this session' });
    }

    group.members.push(req.user._id);
    await group.save();
    await logActivity(group._id, req.user._id, `${req.user.name} joined the group`);
    await notify(group.leader, `${req.user.name} joined ${group.name}`, `/groups/${group._id}`);
    return res.json(group);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.get('/mine', async (req, res) => {
  try {
    const groups = await Group.find({
      $or: [{ leader: req.user._id }, { members: req.user._id }, { supervisor: req.user._id }],
    })
      .populate('session', 'name status')
      .populate('leader', 'name email')
      .populate('members', 'name email')
      .populate('supervisor', 'name email');
    return res.json(await addTaskCounts(groups));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const filter = ['admin', 'coordinator'].includes(req.user.role)
      ? {}
      : req.user.role === 'supervisor'
        ? { supervisor: req.user._id }
        : { $or: [{ leader: req.user._id }, { members: req.user._id }] };
    const groups = await Group.find(filter)
      .populate('session', 'name status')
      .populate('leader', 'name email')
      .populate('members', 'name email')
      .populate('supervisor', 'name email');
    return res.json(await addTaskCounts(groups));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const group = await Group.findById(req.params.id)
      .populate('session', 'name status')
      .populate('leader', 'name email')
      .populate('members', 'name email')
      .populate('supervisor', 'name email');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to view this group' });
    }
    return res.json(group);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.post('/:id/members', async (req, res) => {
  try {
    const group = await Group.findById(req.params.id).populate('session');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (String(group.leader) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the group leader can add members' });
    }
    if (group.status === 'approved') {
      return res.status(400).json({ message: 'Members cannot be added after approval' });
    }

    const email = req.body.email?.trim().toLowerCase();
    if (!email) return res.status(400).json({ message: 'Student email is required' });
    const student = await User.findOne({ email, role: 'student', isActive: true });
    if (!student) return res.status(404).json({ message: 'Active student not found' });
    if (group.members.some((member) => String(member) === String(student._id))) {
      return res.status(400).json({ message: 'This student is already in the group' });
    }
    if (group.members.length >= group.session.maxGroupSize) {
      return res.status(400).json({ message: 'This group is full' });
    }
    if (await hasGroupInSession(student._id, group.session._id)) {
      return res.status(400).json({ message: 'This student is already in a group for this session' });
    }

    group.members.push(student._id);
    await group.save();
    await logActivity(group._id, req.user._id, `${student.name} was added to the group`);
    await notify(student._id, `You were added to ${group.name}`, `/groups/${group._id}`);
    return res.json(group);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;
