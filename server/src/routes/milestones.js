import { Router } from 'express';
import mongoose from 'mongoose';
import Milestone from '../models/Milestone.js';
import Session from '../models/Session.js';
import Submission from '../models/Submission.js';
import Task from '../models/Task.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { audit } from '../utils/audit.js';

const router = Router();

// list milestones sorted by deadline (any logged in user)
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.session) {
      if (!mongoose.isValidObjectId(req.query.session)) {
        return res.status(400).json({ message: 'Invalid session ID' });
      }
      filter.session = req.query.session;
    }

    const milestones = await Milestone.find(filter).sort({ deadline: 1 });
    res.json(milestones);
  } catch (error) {
    res.status(500).json({ message: 'Could not load milestones' });
  }
});

// create a milestone (admin and coordinator)
router.post('/', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const { session, name, description, deadline, fileRequired } = req.body ?? {};

    if (!mongoose.isValidObjectId(session) || typeof name !== 'string' || !name.trim() || !deadline) {
      return res.status(400).json({ message: 'Valid session, name and deadline are required' });
    }
    const parsedDeadline = new Date(deadline);
    if (Number.isNaN(parsedDeadline.getTime())) {
      return res.status(400).json({ message: 'Deadline must be a valid date' });
    }

    const sessionDoc = await Session.findById(session);
    if (!sessionDoc) return res.status(404).json({ message: 'Session not found' });
    if (sessionDoc.status !== 'open') {
      return res.status(400).json({ message: 'Cannot add milestones to a closed session' });
    }

    const milestone = await Milestone.create({
      session: sessionDoc._id,
      name: name.trim(),
      description: typeof description === 'string' ? description.trim() : '',
      deadline: parsedDeadline,
      fileRequired: Boolean(fileRequired),
    });

    await audit(req.user._id, 'create milestone', milestone.name);
    res.status(201).json(milestone);
  } catch (error) {
    const bad = ['CastError', 'ValidationError'].includes(error.name);
    res.status(bad ? 400 : 500).json({ message: bad ? error.message : 'Could not create milestone' });
  }
});

// edit a milestone (admin and coordinator)
router.put('/:id', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Milestone not found' });
    }
    const milestone = await Milestone.findById(req.params.id);
    if (!milestone) {
      return res.status(404).json({ message: 'Milestone not found' });
    }
    const sessionDoc = await Session.findById(milestone.session).select('status');
    if (sessionDoc && sessionDoc.status !== 'open') {
      return res.status(400).json({ message: 'Cannot edit milestones of a closed session' });
    }

    const { name, description, deadline, fileRequired } = req.body ?? {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ message: 'Milestone name cannot be empty' });
      }
      milestone.name = name.trim();
    }
    if (description !== undefined) {
      milestone.description = typeof description === 'string' ? description.trim() : '';
    }
    if (deadline !== undefined) {
      const parsed = new Date(deadline);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ message: 'Deadline must be a valid date' });
      }
      milestone.deadline = parsed;
    }
    if (fileRequired !== undefined) milestone.fileRequired = Boolean(fileRequired);

    await milestone.save();
    await audit(req.user._id, 'edit milestone', milestone.name);
    res.json(milestone);
  } catch (error) {
    const bad = ['CastError', 'ValidationError'].includes(error.name);
    res.status(bad ? 400 : 500).json({ message: bad ? error.message : 'Could not update milestone' });
  }
});

// delete a milestone (admin and coordinator)
router.delete('/:id', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Milestone not found' });
    }
    const milestone = await Milestone.findById(req.params.id);
    if (!milestone) {
      return res.status(404).json({ message: 'Milestone not found' });
    }
    const sessionDoc = await Session.findById(milestone.session).select('status');
    if (sessionDoc && sessionDoc.status !== 'open') {
      return res.status(400).json({ message: 'Cannot delete milestones of a closed session' });
    }
    if (await Submission.exists({ milestone: milestone._id })) {
      return res.status(400).json({ message: 'Cannot delete a milestone that already has submissions' });
    }

    await Milestone.deleteOne({ _id: milestone._id });
    await Task.updateMany({ milestone: milestone._id }, { $unset: { milestone: 1 } });
    await audit(req.user._id, 'delete milestone', milestone.name);
    res.json({ message: 'Milestone deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Could not delete milestone' });
  }
});

export default router;
