import { Router } from 'express';
import mongoose from 'mongoose';
import WeeklyReport from '../models/WeeklyReport.js';
import Group from '../models/Group.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import Meeting from '../models/Meeting.js';
import Milestone from '../models/Milestone.js';
import Submission from '../models/Submission.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
router.use(protect);

const DAY = 24 * 60 * 60 * 1000;
const sameId = (a, b) => String(a?._id || a) === String(b?._id || b);

function startOfWeek(date) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  const diff = (d.getUTCDay() + 6) % 7; // Monday as canonical week start
  d.setUTCDate(d.getUTCDate() - diff);
  return d;
}

async function buildData(group, since) {
  const now = new Date();
  const tasks = await Task.find({ group: group._id }).select('status dueDate updatedAt');
  const next = await Milestone.findOne({ session: group.session, deadline: { $gte: now } }).sort({ deadline: 1 });

  let nextMilestone = null;
  if (next) {
    const last = await Submission.findOne({ group: group._id, milestone: next._id }).sort({ version: -1 });
    const states = { accepted: 'Accepted', changes: 'Changes requested', submitted: 'Submitted' };
    nextMilestone = { name: next.name, deadline: next.deadline, state: last ? states[last.status] : 'Not submitted' };
  }

  return {
    tasksFinished: tasks.filter((task) => task.status === 'done' && task.updatedAt >= since).length,
    tasksStarted: tasks.filter((task) => task.status === 'inprogress' || task.status === 'review').length,
    tasksOverdue: tasks.filter((task) => task.status !== 'done' && task.dueDate && task.dueDate < now).length,
    commits: await Commit.countDocuments({ group: group._id, date: { $gte: since, $lte: now } }),
    meetings: await Meeting.countDocuments({ group: group._id, date: { $gte: since, $lte: now } }),
    nextMilestone,
  };
}

// Makes the report of the current calendar week. An unsigned report of the same week is refreshed.
export async function createReport(group) {
  const weekStart = startOfWeek(new Date());
  const data = await buildData(group, weekStart);
  const old = await WeeklyReport.findOne({ group: group._id, weekStart });

  if (old) {
    if (old.signedAt) return { report: old, locked: true };
    old.data = data;
    old.markModified('data');
    await old.save();
    return { report: old, locked: false };
  }
  const report = await WeeklyReport.create({ group: group._id, weekStart, data });
  return { report, locked: false };
}

// POST /api/reports/generate/:groupId (supervisor of the group and staff)
router.post('/generate/:groupId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(404).json({ message: 'Group not found' });
    }
    const group = await Group.findById(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    const staff = ['admin', 'coordinator'].includes(req.user.role);
    const supervisor = req.user.role === 'supervisor' && sameId(group.supervisor, req.user._id);
    if (!staff && !supervisor) {
      return res.status(403).json({ message: 'Only the supervisor and staff can make a report' });
    }

    const { report, locked } = await createReport(group);
    if (locked) return res.status(400).json({ message: 'This week is already signed and locked' });
    return res.status(201).json(report);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/reports?group=ID (group people and staff)
router.get('/', async (req, res) => {
  try {
    const groupId = req.query.group;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ message: 'A valid group is required' });
    }
    if (!(await canAccessGroup(req.user, groupId))) {
      return res.status(403).json({ message: 'You are not allowed to view these reports' });
    }
    const reports = await WeeklyReport.find({ group: groupId }).sort({ weekStart: -1 }).populate('signedBy', 'name');
    return res.json(reports);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// PUT /api/reports/:id/sign (supervisor of the group)
router.put('/:id/sign', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Report not found' });
    }
    const report = await WeeklyReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });

    const group = await Group.findById(report.group);
    if (req.user.role !== 'supervisor' || !group || !sameId(group.supervisor, req.user._id)) {
      return res.status(403).json({ message: 'Only the supervisor of this group can sign' });
    }
    if (report.signedAt) {
      return res.status(400).json({ message: 'This report is signed and locked' });
    }

    report.remarks = req.body?.remarks;
    report.signedBy = req.user._id;
    report.signedAt = new Date();
    await report.save();

    await logActivity(group._id, req.user._id, `${req.user.name} signed the weekly report`);
    return res.json(report);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;