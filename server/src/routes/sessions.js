import { Router } from 'express';
import Session from '../models/Session.js';
import Group from '../models/Group.js';
import Proposal from '../models/Proposal.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { audit } from '../utils/audit.js';

const router = Router();

// create a session (admin)
router.post('/', protect, allowRoles('admin'), async (req, res) => {
  try {
    const { name, startDate, endDate, minGroupSize, maxGroupSize, maxGroupsPerSupervisor, coordinators } = req.body;

    if (!name || !startDate || !endDate) {
      return res.status(400).json({ message: 'Name, start date and end date are required' });
    }
    if (new Date(endDate) <= new Date(startDate)) {
      return res.status(400).json({ message: 'End date must be after start date' });
    }

    const session = await Session.create({
      name,
      startDate,
      endDate,
      minGroupSize,
      maxGroupSize,
      maxGroupsPerSupervisor,
      coordinators,
    });

    await audit(req.user._id, 'create session', name);
    res.status(201).json(session);
  } catch (error) {
    res.status(500).json({ message: error.message });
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
    res.status(500).json({ message: error.message });
  }
});

// edit a session (admin)
router.put('/:id', protect, allowRoles('admin'), async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const fields = ['name', 'startDate', 'endDate', 'minGroupSize', 'maxGroupSize', 'maxGroupsPerSupervisor', 'coordinators'];
    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        session[field] = req.body[field];
      }
    });

    if (session.endDate <= session.startDate) {
      return res.status(400).json({ message: 'End date must be after start date' });
    }

    await session.save();
    await audit(req.user._id, 'edit session', session.name);
    res.json(session);
  } catch (error) {
    res.status(500).json({ message: error.message });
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
    await audit(req.user._id, 'close session', session.name);

    res.json({ closed: true, session });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// reopen a closed session (admin only)
router.post('/:id/reopen', protect, allowRoles('admin'), async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    session.status = 'open';
    await session.save();
    await audit(req.user._id, 'reopen session', session.name);

    res.json({ reopened: true, session });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;