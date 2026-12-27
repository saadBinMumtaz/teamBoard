import { Router } from 'express';
import Session from '../models/Session.js';
import Group from '../models/Group.js';
import Proposal from '../models/Proposal.js';
import SupervisorRequest from '../models/SupervisorRequest.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { audit } from '../utils/audit.js';

const router = Router();

function validateSessionNumbers(minGroupSize, maxGroupSize, maxGroupsPerSupervisor) {
  const min = minGroupSize === undefined ? 2 : Number(minGroupSize);
  const max = maxGroupSize === undefined ? 4 : Number(maxGroupSize);
  const sup = maxGroupsPerSupervisor === undefined ? 5 : Number(maxGroupsPerSupervisor);
  if (!Number.isInteger(min) || min < 1 || !Number.isInteger(max) || max < 1 || !Number.isInteger(sup) || sup < 1) {
    return 'Group size limits and supervisor limit must be positive whole numbers';
  }
  if (min > max) {
    return 'Min group size cannot be greater than max group size';
  }
  return null;
}

// create a session (admin)
router.post('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    const { name, startDate, endDate, minGroupSize, maxGroupSize, maxGroupsPerSupervisor, coordinators } = req.body ?? {};

    if (typeof name !== 'string' || !name.trim() || !startDate || !endDate) {
      return res.status(400).json({ message: 'Name, start date and end date are required' });
    }
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ message: 'End date must be a valid date after start date' });
    }
    const numErr = validateSessionNumbers(minGroupSize, maxGroupSize, maxGroupsPerSupervisor);
    if (numErr) return res.status(400).json({ message: numErr });

    const session = await Session.create({
      name: name.trim(),
      startDate: start,
      endDate: end,
      minGroupSize,
      maxGroupSize,
      maxGroupsPerSupervisor,
      coordinators,
    });

    await audit(req.user._id, 'create session', session.name);
    res.status(201).json(session);
  } catch (error) {
    const bad = ['CastError', 'ValidationError'].includes(error.name);
    res.status(bad ? 400 : 500).json({ message: bad ? error.message : 'Could not create session' });
  }
});

// list all sessions (any logged in user)
router.get('/', protect, async (req, res) => {
  try {
    const sessions = await Session.find()
      .sort({ startDate: -1 })
      .populate('coordinators', 'name email');
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ message: 'Could not load sessions' });
  }
});

// edit a session (admin)
router.put('/:id', protect, allowRoles('admin'), async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (session.status === 'closed') {
      return res.status(400).json({ message: 'Reopen this session before editing it' });
    }

    const body = req.body ?? {};
    const fields = ['name', 'startDate', 'endDate', 'minGroupSize', 'maxGroupSize', 'maxGroupsPerSupervisor', 'coordinators'];
    fields.forEach((field) => {
      if (body[field] !== undefined) {
        session[field] = body[field];
      }
    });

    const start = new Date(session.startDate);
    const end = new Date(session.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ message: 'End date must be a valid date after start date' });
    }
    const numErr = validateSessionNumbers(
      session.minGroupSize,
      session.maxGroupSize,
      session.maxGroupsPerSupervisor
    );
    if (numErr) return res.status(400).json({ message: numErr });

    await session.save();
    await audit(req.user._id, 'edit session', session.name);
    res.json(session);
  } catch (error) {
    const bad = ['CastError', 'ValidationError'].includes(error.name);
    res.status(bad ? 400 : 500).json({ message: bad ? error.message : 'Could not update session' });
  }
});

// close a session and mark its groups completed (admin and coordinator)
router.post('/:id/close', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (session.status === 'closed') {
      return res.status(400).json({ message: 'Session is already closed' });
    }

    const groups = await Group.find({ session: session._id }).select('_id name');
    const groupIds = groups.map((g) => g._id);

    const approvedProposals = await Proposal.find({
      group: { $in: groupIds },
      status: 'approved',
    }).select('group');

    const approvedSet = new Set(approvedProposals.map((p) => String(p.group)));
    const unapprovedGroups = groups
      .filter((g) => !approvedSet.has(String(g._id)))
      .map((g) => ({ _id: g._id, name: g.name }));

    if (unapprovedGroups.length > 0 && !req.body?.confirm) {
      return res.json({
        needsConfirm: true,
        message: 'Some groups do not have an approved proposal',
        unapprovedGroups,
      });
    }

    session.status = 'closed';
    await session.save();
    await Group.updateMany({ session: session._id }, { $set: { status: 'completed' } });
    if (groupIds.length > 0) {
      await SupervisorRequest.updateMany(
        { group: { $in: groupIds }, status: 'pending' },
        { $set: { status: 'declined', reason: 'Session was closed' } }
      );
    }
    await audit(req.user._id, 'close session', session.name);

    res.json({ closed: true, session });
  } catch (error) {
    const bad = error.name === 'CastError';
    res.status(bad ? 400 : 500).json({ message: bad ? 'Invalid session ID' : 'Could not close session' });
  }
});

// reopen a closed session and restore group statuses (admin only)
router.post('/:id/reopen', protect, allowRoles('admin'), async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (session.status === 'open') {
      return res.status(400).json({ message: 'Session is already open' });
    }

    session.status = 'open';
    await session.save();

    const groups = await Group.find({ session: session._id, status: 'completed' }).select('_id supervisor');
    const approvedIds = new Set(
      (
        await Proposal.find({
          group: { $in: groups.map((g) => g._id) },
          status: 'approved',
        }).select('group')
      ).map((p) => String(p.group))
    );

    for (const g of groups) {
      const nextStatus = approvedIds.has(String(g._id))
        ? 'approved'
        : g.supervisor
          ? 'pending'
          : 'forming';
      await Group.updateOne({ _id: g._id }, { $set: { status: nextStatus } });
    }

    await audit(req.user._id, 'reopen session', session.name);
    res.json({ reopened: true, session });
  } catch (error) {
    const bad = error.name === 'CastError';
    res.status(bad ? 400 : 500).json({ message: bad ? 'Invalid session ID' : 'Could not reopen session' });
  }
});

export default router;
