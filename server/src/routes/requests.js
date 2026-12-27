import { Router } from 'express';
import mongoose from 'mongoose';
import Group from '../models/Group.js';
import Session from '../models/Session.js';
import SupervisorRequest from '../models/SupervisorRequest.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { isGroupOpen } from '../utils/groupAccess.js';
import { notify } from '../utils/notify.js';

const router = Router();
router.use(protect);

async function freePlaces(supervisorId, session) {
  const assigned = await Group.countDocuments({
    supervisor: supervisorId,
    session: session._id,
  });
  return Math.max(0, session.maxGroupsPerSupervisor - assigned);
}

function requestError(res, error) {
  if (error.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid ID' });
  }
  return res.status(500).json({ message: 'Could not process the request' });
}

router.get('/supervisors', async (req, res) => {
  try {
    const session = req.query.session
      ? await Session.findById(req.query.session)
      : await Session.findOne({ status: 'open' }).sort({ startDate: -1 });
    if (!session) return res.status(404).json({ message: 'Session not found' });

    const supervisors = await User.find({ role: 'supervisor', isActive: true })
      .select('name email area');
    const result = await Promise.all(supervisors.map(async (supervisor) => ({
      ...supervisor.toObject(),
      freePlaces: await freePlaces(supervisor._id, session),
    })));
    return res.json(result);
  } catch (error) {
    return requestError(res, error);
  }
});

router.post('/', allowRoles('student'), async (req, res) => {
  try {
    const { groupId, supervisorId } = req.body ?? {};
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (
      typeof groupId !== 'string' || !mongoose.isValidObjectId(groupId) ||
      typeof supervisorId !== 'string' || !mongoose.isValidObjectId(supervisorId) ||
      !message
    ) {
      return res.status(400).json({ message: 'Valid group, supervisor and message are required' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }
    if (String(group.leader) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the group leader can send a request' });
    }
    if (group.supervisor) {
      return res.status(400).json({ message: 'This group already has a supervisor' });
    }
    const supervisor = await User.findOne({ _id: supervisorId, role: 'supervisor', isActive: true });
    if (!supervisor) return res.status(404).json({ message: 'Supervisor not found' });
    const session = await Session.findById(group.session);
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (await freePlaces(supervisor._id, session) === 0) {
      return res.status(400).json({ message: 'This supervisor has no free places' });
    }
    const existing = await SupervisorRequest.findOne({
      group: group._id,
      supervisor: supervisor._id,
      status: 'pending',
    });
    if (existing) return res.status(400).json({ message: 'A request is already pending' });

    const request = await SupervisorRequest.create({
      group: group._id,
      supervisor: supervisor._id,
      message,
    });
    await notify(supervisor._id, group.name + ' sent a supervisor request', '/requests');
    return res.status(201).json(request);
  } catch (error) {
    return requestError(res, error);
  }
});

router.get('/mine', allowRoles('student'), async (req, res) => {
  try {
    const group = await Group.findById(req.query.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (String(group.leader) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the group leader can view requests' });
    }
    const requests = await SupervisorRequest.find({ group: group._id }).sort({ createdAt: -1 });
    return res.json(requests);
  } catch (error) {
    return requestError(res, error);
  }
});
router.get('/inbox', allowRoles('supervisor'), async (req, res) => {
  try {
    const requests = await SupervisorRequest.find({
      supervisor: req.user._id,
      status: 'pending',
    }).populate({
      path: 'group',
      select: 'name members leader session status',
      populate: { path: 'members', select: 'name email' },
    }).sort({ createdAt: -1 });
    return res.json(requests);
  } catch (error) {
    return requestError(res, error);
  }
});

router.put('/:id/accept', allowRoles('supervisor'), async (req, res) => {
  try {
    const request = await SupervisorRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (String(request.supervisor) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This request belongs to another supervisor' });
    }
    if (request.status !== 'pending') {
      return res.status(400).json({ message: 'This request has already been answered' });
    }
    const group = await Group.findById(request.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }
    if (group.supervisor) {
      return res.status(400).json({ message: 'This group already has a supervisor' });
    }
    const session = await Session.findById(group.session);
    if (!session) return res.status(404).json({ message: 'Session not found' });
    if (await freePlaces(req.user._id, session) === 0) {
      return res.status(400).json({ message: 'You have no free places' });
    }

    group.supervisor = req.user._id;
    group.status = 'pending';
    await group.save();
    request.status = 'accepted';
    await request.save();
    await SupervisorRequest.updateMany(
      { group: group._id, _id: { $ne: request._id }, status: 'pending' },
      { $set: { status: 'declined', reason: 'Group already assigned a supervisor' } }
    );
    await notify(group.leader, 'Your supervisor request was accepted', '/groups/' + group._id);
    return res.json(request);
  } catch (error) {
    return requestError(res, error);
  }
});

router.put('/:id/decline', allowRoles('supervisor'), async (req, res) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) return res.status(400).json({ message: 'A decline reason is required' });
    const request = await SupervisorRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (String(request.supervisor) !== String(req.user._id)) {
      return res.status(403).json({ message: 'This request belongs to another supervisor' });
    }
    if (request.status !== 'pending') {
      return res.status(400).json({ message: 'This request has already been answered' });
    }
    const group = await Group.findById(request.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }

    request.status = 'declined';
    request.reason = reason;
    await request.save();
    await notify(group.leader, 'Your supervisor request was declined: ' + reason, '/groups/' + group._id);
    return res.json(request);
  } catch (error) {
    return requestError(res, error);
  }
});

export default router;
