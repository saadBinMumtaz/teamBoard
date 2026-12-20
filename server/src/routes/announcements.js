import { Router } from 'express';
import Announcement from '../models/Announcement.js';
import Group from '../models/Group.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { notify } from '../utils/notify.js';
import { audit } from '../utils/audit.js';

const router = Router();
const validAudiences = ['all', 'students', 'supervisors', 'group'];

// post an announcement and notify its audience (admin and coordinator)
router.post('/', protect, allowRoles('admin', 'coordinator'), async (req, res) => {
  try {
    const { title, text, audience = 'all', group } = req.body;

    if (!title || !text) {
      return res.status(400).json({ message: 'Title and text are required' });
    }
    if (!validAudiences.includes(audience)) {
      return res.status(400).json({ message: 'Invalid audience' });
    }

    let targetGroup = null;
    if (audience === 'group') {
      if (!group) {
        return res.status(400).json({ message: 'Please choose a group' });
      }
      targetGroup = await Group.findById(group);
      if (!targetGroup) {
        return res.status(404).json({ message: 'Group not found' });
      }
    }

    const announcement = await Announcement.create({
      title: title.trim(),
      text: text.trim(),
      audience,
      group: audience === 'group' ? targetGroup._id : undefined,
      createdBy: req.user._id,
    });

    let recipientIds = [];
    if (audience === 'all') {
      const users = await User.find({ isActive: true }).select('_id');
      recipientIds = users.map((u) => u._id);
    } else if (audience === 'students') {
      const users = await User.find({ isActive: true, role: 'student' }).select('_id');
      recipientIds = users.map((u) => u._id);
    } else if (audience === 'supervisors') {
      const users = await User.find({ isActive: true, role: 'supervisor' }).select('_id');
      recipientIds = users.map((u) => u._id);
    } else if (audience === 'group' && targetGroup) {
      const ids = new Set();
      if (targetGroup.leader) ids.add(String(targetGroup.leader));
      if (targetGroup.supervisor) ids.add(String(targetGroup.supervisor));
      (targetGroup.members || []).forEach((m) => ids.add(String(m)));
      recipientIds = Array.from(ids);
    }

    const noteText = `Announcement: ${announcement.title}`;
    await Promise.all(recipientIds.map((id) => notify(id, noteText, '/announcements')));

    await audit(req.user._id, 'post announcement', `${announcement.title} (${audience})`);

    const populated = await Announcement.findById(announcement._id)
      .populate('createdBy', 'name role')
      .populate('group', 'name');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// list announcements meant for the logged in user, newest first
router.get('/', protect, async (req, res) => {
  try {
    let filter = {};

    if (req.user.role === 'student' || req.user.role === 'supervisor') {
      const myGroups = await Group.find({
        $or: [
          { leader: req.user._id },
          { members: req.user._id },
          { supervisor: req.user._id },
        ],
      }).select('_id');

      const groupIds = myGroups.map((g) => g._id);
      const roleAudience = req.user.role === 'student' ? 'students' : 'supervisors';

      filter = {
        $or: [
          { audience: 'all' },
          { audience: roleAudience },
          { audience: 'group', group: { $in: groupIds } },
        ],
      };
    }

    const announcements = await Announcement.find(filter)
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name role')
      .populate('group', 'name');
    res.json(announcements);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
