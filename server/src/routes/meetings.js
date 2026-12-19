import { Router } from 'express';
import mongoose from 'mongoose';
import Meeting from '../models/Meeting.js';
import Group from '../models/Group.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';

const router = Router();
router.use(protect);

function sameId(a, b) {
  return String(a?._id || a) === String(b?._id || b);
}

// POST /api/meetings (supervisor of that group only)
router.post('/', async (req, res) => {
  try {
    const { group: groupId, date, mode, agenda, notes } = req.body;
    const attendees = req.body.attendees || [];
    const actionItems = req.body.actionItems || [];

    if (!groupId || !mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ message: 'A valid group is required' });
    }
    if (!date || Number.isNaN(new Date(date).getTime())) {
      return res.status(400).json({ message: 'A valid date is required' });
    }
    if (mode && !['inperson', 'online'].includes(mode)) {
      return res.status(400).json({ message: 'Mode must be inperson or online' });
    }
    if (!Array.isArray(attendees) || !Array.isArray(actionItems)) {
      return res.status(400).json({ message: 'Attendees and action items must be lists' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    if (req.user.role !== 'supervisor' || !sameId(group.supervisor, req.user._id)) {
      return res.status(403).json({ message: 'Only the supervisor of this group can log a meeting' });
    }

    const memberIds = group.members.map((member) => String(member));
    const badAttendee = attendees.some((id) => !memberIds.includes(String(id)));
    if (badAttendee) {
      return res.status(400).json({ message: 'Attendees must be members of the group' });
    }

    const cleanItems = [];
    for (const item of actionItems) {
      const text = item?.text?.trim();
      if (!text) continue;
      if (item.assignee && !memberIds.includes(String(item.assignee))) {
        return res.status(400).json({ message: 'Action item assignee must be a group member' });
      }
      cleanItems.push({
        text,
        assignee: item.assignee || undefined,
        dueDate: item.dueDate || undefined,
      });
    }

    const meeting = await Meeting.create({
      group: group._id,
      date,
      mode: mode || 'inperson',
      attendees,
      agenda,
      notes,
      actionItems: cleanItems,
      createdBy: req.user._id,
    });

    await logActivity(group._id, req.user._id, `${req.user.name} logged a meeting`);
    for (const memberId of memberIds) {
      await notify(memberId, `A meeting was logged for ${group.name}`, `/groups/${group._id}/meetings`);
    }

    return res.status(201).json(meeting);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/meetings?group=ID (group people and staff)
router.get('/', async (req, res) => {
  try {
    const groupId = req.query.group;
    if (!groupId || !mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ message: 'A valid group is required' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to view these meetings' });
    }

    const meetings = await Meeting.find({ group: group._id })
      .sort({ date: -1 })
      .populate('attendees', 'name email')
      .populate('actionItems.assignee', 'name email')
      .populate('createdBy', 'name');
    return res.json(meetings);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;