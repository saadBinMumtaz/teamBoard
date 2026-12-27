import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Group from '../models/Group.js';
import Session from '../models/Session.js';
import SupervisorRequest from '../models/SupervisorRequest.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, isGroupOpen } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';
import { audit } from '../utils/audit.js';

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
    if (!group.session || group.session.status !== 'open' || group.status === 'completed') {
      return res.status(400).json({ message: 'This session is closed' });
    }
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
      .select('+githubSecret')
      .populate('session', 'name status')
      .populate('leader', 'name email')
      .populate('members', 'name email')
      .populate('supervisor', 'name email');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to view this group' });
    }
    const obj = group.toObject();
    if (String(group.leader?._id || group.leader) !== String(req.user._id)) {
      delete obj.githubSecret;
    }
    return res.json(obj);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

router.post('/:id/members', async (req, res) => {
  try {
    const group = await Group.findById(req.params.id).populate('session');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!group.session || group.session.status !== 'open' || group.status === 'completed') {
      return res.status(400).json({ message: 'This session is closed' });
    }
    if (String(group.leader) !== String(req.user._id) && req.user.role !== 'coordinator') {
      return res.status(403).json({ message: 'Only the group leader can add members' });
    }
    if (group.status === 'approved' && req.user.role !== 'coordinator') {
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

router.put('/:id/supervisor', async (req, res) => {
  try {
    if (!['admin', 'coordinator'].includes(req.user.role)) return res.status(403).json({ message: 'Only staff can assign a supervisor' });
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    const supervisorId = req.body?.supervisorId;
    if (typeof supervisorId !== 'string' || !mongoose.isValidObjectId(supervisorId)) {
      return res.status(400).json({ message: 'A valid supervisor is required' });
    }
    const supervisor = await User.findOne({ _id: supervisorId, role: 'supervisor', isActive: true });
    if (!supervisor) return res.status(404).json({ message: 'Active supervisor not found' });
    group.supervisor = supervisor._id;
    if (group.status === 'forming') group.status = 'pending';
    await group.save();
    await SupervisorRequest.updateMany(
      { group: group._id, status: 'pending' },
      { $set: { status: 'declined', reason: 'Group already assigned a supervisor' } }
    );
    await notify(supervisor._id, 'You were assigned to ' + group.name, '/groups/' + group._id);
    await notify(group.leader, 'A supervisor was assigned to ' + group.name, '/groups/' + group._id);
    await audit(req.user._id, 'assign supervisor', group.name + ': ' + supervisor.email);
    return res.json(group);
  } catch (error) {
    return res.status(error.name === 'CastError' ? 400 : 500).json({ message: 'Could not assign supervisor' });
  }
});

router.delete('/:id/members/:userId', async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    const coordinator = req.user.role === 'coordinator';
    if (!coordinator && String(group.leader) !== String(req.user._id)) return res.status(403).json({ message: 'Only the leader or coordinator can remove a member' });
    if (!coordinator && group.status === 'approved') return res.status(400).json({ message: 'Approved group members cannot be removed by the leader' });
    if (String(group.leader) === req.params.userId) return res.status(400).json({ message: 'The leader cannot be removed' });
    const member = group.members.find(id => String(id) === req.params.userId);
    if (!member) return res.status(404).json({ message: 'Member not found in this group' });
    group.members = group.members.filter(id => String(id) !== req.params.userId);
    await group.save();
    await Task.updateMany({ group: group._id, assignee: member }, { $unset: { assignee: 1 } });
    await logActivity(group._id, req.user._id, 'A member was removed from the group');
    await notify(member, 'You were removed from ' + group.name, '/groups');
    if (coordinator) await audit(req.user._id, 'remove group member', group.name);
    return res.json(group);
  } catch (error) {
    return res.status(error.name === 'CastError' ? 400 : 500).json({ message: 'Could not remove member' });
  }
});

router.put('/:id/leader', async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (String(group.leader) !== String(req.user._id)) return res.status(403).json({ message: 'Only the current leader can hand over leadership' });
    const nextLeader = group.members.find(id => String(id) === String(req.body?.userId));
    if (!nextLeader || String(nextLeader) === String(req.user._id)) return res.status(400).json({ message: 'Choose another current group member' });
    if (group.status === 'approved') return res.status(400).json({ message: 'Leadership cannot be changed after approval' });
    group.leader = nextLeader;
    await group.save();
    await logActivity(group._id, req.user._id, 'Group leadership was transferred');
    await notify(nextLeader, 'You are now the leader of ' + group.name, '/groups/' + group._id + '/members');
    return res.json(group);
  } catch (error) {
    return res.status(error.name === 'CastError' ? 400 : 500).json({ message: 'Could not change leader' });
  }
});

router.put('/:id/repo', async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (String(group.leader) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the group leader can connect a repository' });
    }
    const repoUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim() : '';
    if (!repoUrl || !/^https?:\/\//i.test(repoUrl)) {
      return res.status(400).json({ message: 'Enter a valid repository URL starting with http:// or https://' });
    }
    group.repoUrl = repoUrl;
    group.githubSecret = crypto.randomBytes(24).toString('hex');
    await group.save();
    await logActivity(group._id, req.user._id, 'Connected GitHub repository');
    const webhookUrl = `${req.protocol}://${req.get('host')}/api/github/${group._id}`;
    return res.json({
      repoUrl: group.repoUrl,
      webhookUrl,
      githubSecret: group.githubSecret,
    });
  } catch (error) {
    return res.status(error.name === 'CastError' ? 400 : 500).json({ message: 'Could not save repository' });
  }
});

export default router;
