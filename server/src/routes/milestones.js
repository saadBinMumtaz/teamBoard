import { Router } from 'express';
import Milestone from '../models/Milestone.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { audit } from '../utils/audit.js';

const router = Router();

// list milestones sorted by deadline (any logged in user)
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.session) {
      filter.session = req.query.session;
    }

    const milestones = await Milestone.find(filter).sort({ deadline: 1 });
    res.json(milestones);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// create a milestone (admin and coordinator)
router.post('/', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const { session, name, description, deadline, fileRequired } = req.body;

    if (!session || !name || !deadline) {
      return res.status(400).json({ message: 'Session, name and deadline are required' });
    }

    const milestone = await Milestone.create({
      session,
      name: name.trim(),
      description: description ? description.trim() : '',
      deadline,
      fileRequired: Boolean(fileRequired),
    });

    await audit(req.user._id, 'create milestone', milestone.name);
    res.status(201).json(milestone);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// edit a milestone (admin and coordinator)
router.put('/:id', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const milestone = await Milestone.findById(req.params.id);
    if (!milestone) {
      return res.status(404).json({ message: 'Milestone not found' });
    }

    const { name, description, deadline, fileRequired } = req.body;
    if (name !== undefined) milestone.name = name.trim();
    if (description !== undefined) milestone.description = description.trim();
    if (deadline !== undefined) milestone.deadline = deadline;
    if (fileRequired !== undefined) milestone.fileRequired = Boolean(fileRequired);

    await milestone.save();
    await audit(req.user._id, 'edit milestone', milestone.name);
    res.json(milestone);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// delete a milestone (admin and coordinator)
router.delete('/:id', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const milestone = await Milestone.findByIdAndDelete(req.params.id);
    if (!milestone) {
      return res.status(404).json({ message: 'Milestone not found' });
    }

    await audit(req.user._id, 'delete milestone', milestone.name);
    res.json({ message: 'Milestone deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
