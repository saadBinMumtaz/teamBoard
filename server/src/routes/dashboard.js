import Activity from '../models/Activity.js';
import { getRiskFlags, statusFromFlags } from '../utils/risk.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import Group from '../models/Group.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import Meeting from '../models/Meeting.js';
import Milestone from '../models/Milestone.js';
import Submission from '../models/Submission.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, getGroupRole } from '../utils/groupAccess.js';
import { getSetting } from '../utils/settings.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
const router = Router();
router.use(protect);

async function loadGroup(groupId) {
  if (!mongoose.isValidObjectId(groupId)) return null;
  return Group.findById(groupId).populate('members', 'name email regNo');
}

// The students of a group. The supervisor is not counted.
function studentsOf(group) {
  return group.members.filter((member) => String(member._id) !== String(group.supervisor));
}

// A commit stores the author as text, so match it with name, email, email start or regNo
function findByAuthor(students, author) {
  const text = String(author || '').trim().toLowerCase();
  if (!text) return null;
  const match = students.find((student) =>
    [student.name, student.email, student.email?.split('@')[0], student.regNo].some(
      (value) => value && String(value).toLowerCase() === text
    )
  );
  return match ? String(match._id) : null;
}

// Counts the commits of a group and of each student
async function countCommits(groupId, students, tasks) {
  const commits = await Commit.find({ group: groupId }).select('task author');
  const assigneeOf = new Map(tasks.map((task) => [String(task._id), String(task.assignee || '')]));
  const counts = {};
  students.forEach((student) => {
    counts[String(student._id)] = 0;
  });

  for (const commit of commits) {
    let owner = findByAuthor(students, commit.author);
    if (!owner && commit.task) owner = assigneeOf.get(String(commit.task));
    if (owner && counts[owner] !== undefined) counts[owner] += 1;
  }
  return { total: commits.length, counts };
}

// Milestones of the session that have an accepted submission
async function milestoneProgress(group) {
  const milestones = await Milestone.find({ session: group.session }).select('_id');
  const ids = milestones.map((milestone) => String(milestone._id));
  const accepted = await Submission.distinct('milestone', { group: group._id, status: 'accepted' });
  const done = accepted.filter((id) => ids.includes(String(id))).length;
  return { total: ids.length, accepted: done, percent: ids.length ? Math.round((done / ids.length) * 100) : 0 };
}

// GET /api/dashboard/group/:groupId (group people and staff)
router.get('/group/:groupId', async (req, res) => {
  try {
    const group = await loadGroup(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to view this dashboard' });
    }

    const students = studentsOf(group);
    const now = new Date();
    const tasks = await Task.find({ group: group._id }).select('status assignee dueDate');
    const doneTasks = tasks.filter((task) => task.status === 'done');
    const overdue = tasks.filter((task) => task.status !== 'done' && task.dueDate && task.dueDate < now);

    const { total: commitTotal, counts } = await countCommits(group._id, students, tasks);
    const perStudent = students.map((student) => ({
      _id: student._id,
      name: student.name,
      tasksDone: doneTasks.filter((task) => String(task.assignee) === String(student._id)).length,
      commits: counts[String(student._id)],
    }));

    // Imbalance: one student finished more than the allowed percent of student-assigned done tasks
    const imbalancePercent = Number(await getSetting('imbalancePercent', 50)) || 50;
    const assignedDoneTotal = perStudent.reduce((sum, s) => sum + s.tasksDone, 0);
    const topDone = Math.max(0, ...perStudent.map((student) => student.tasksDone));
    const imbalance =
      students.length >= 2 &&
      assignedDoneTotal >= 3 &&
      (topDone / assignedDoneTotal) * 100 > imbalancePercent;

    return res.json({
      group: { _id: group._id, name: group.name },
      tasks: { total: tasks.length, done: doneTasks.length, overdue: overdue.length },
      commits: commitTotal,
      meetings: await Meeting.countDocuments({ group: group._id }),
      milestones: await milestoneProgress(group),
      students: perStudent,
      imbalance,
      imbalancePercent,
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/dashboard/me/:groupId (group people). A supervisor passes ?student=ID
router.get('/me/:groupId', async (req, res) => {
  try {
    const group = await loadGroup(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    const role = await getGroupRole(req.user._id, group._id);
    if (!role) return res.status(403).json({ message: 'You are not in this group' });

    const students = studentsOf(group);
    let target = students.find((student) => String(student._id) === String(req.user._id));

    if (req.query.student) {
      if (role !== 'supervisor') {
        return res.status(403).json({ message: 'Only the supervisor can choose a student' });
      }
      target = students.find((student) => String(student._id) === String(req.query.student));
      if (!target) return res.status(400).json({ message: 'This student is not in the group' });
    }
    if (!target) return res.status(400).json({ message: 'Choose a student with ?student=ID' });

    const tasks = await Task.find({ group: group._id }).select('taskId title status assignee reviewNote');
    const mine = tasks.filter((task) => String(task.assignee) === String(target._id));
    const { counts } = await countCommits(group._id, students, tasks);

    return res.json({
      student: { _id: target._id, name: target.name },
      tasksTotal: mine.length,
      tasksDone: mine.filter((task) => task.status === 'done').length,
      commits: counts[String(target._id)],
      meetingsAttended: await Meeting.countDocuments({ group: group._id, attendees: target._id }),
      reviewResults: mine
        .filter((task) => task.reviewNote)
        .map((task) => ({ taskId: task.taskId, title: task.title, status: task.status, reviewNote: task.reviewNote })),
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});
// GET /api/dashboard/supervisor (supervisor): one row for each of my groups
router.get('/supervisor', async (req, res) => {
  try {
    if (req.user.role !== 'supervisor') {
      return res.status(403).json({ message: 'Only supervisors can open this dashboard' });
    }

    const groups = await Group.find({ supervisor: req.user._id });
    const rows = [];
    for (const group of groups) {
      const tasks = await Task.find({ group: group._id }).select('status');
      const done = tasks.filter((task) => task.status === 'done').length;
      const lastActivity = await Activity.findOne({ group: group._id }).sort({ createdAt: -1 }).select('createdAt');
      const lastMeeting = await Meeting.findOne({ group: group._id }).sort({ date: -1 }).select('date');
      const next = await Milestone.findOne({ session: group.session, deadline: { $gte: new Date() } })
        .sort({ deadline: 1 })
        .select('name deadline');
      const flags = await getRiskFlags(group._id);

      rows.push({
        group: { _id: group._id, name: group.name },
        progress: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
        lastActivity: lastActivity ? lastActivity.createdAt : null,
        lastMeeting: lastMeeting ? lastMeeting.date : null,
        nextMilestone: next ? { name: next.name, deadline: next.deadline } : null,
        waitingReview: tasks.filter((task) => task.status === 'review').length,
        flags,
        status: statusFromFlags(flags),
      });
    }
    return res.json(rows);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});
// GET /api/dashboard/department?session=ID (admin and coordinator)
router.get('/department', async (req, res) => {
  try {
    if (!['admin', 'coordinator'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Only admin and coordinator can open this dashboard' });
    }
    if (!mongoose.isValidObjectId(req.query.session)) {
      return res.status(400).json({ message: 'A valid session is required' });
    }
    const session = await Session.findById(req.query.session);
    if (!session) return res.status(404).json({ message: 'Session not found' });

    const groups = await Group.find({ session: session._id }).populate('supervisor', 'name');
    const byStatus = { forming: 0, pending: 0, approved: 0, completed: 0 };
    groups.forEach((group) => {
      byStatus[group.status] = (byStatus[group.status] || 0) + 1;
    });

    const supervisors = await User.find({ role: 'supervisor', isActive: true }).select('name');
    const supervisorLoad = supervisors.map((supervisor) => ({
      _id: supervisor._id,
      name: supervisor.name,
      groups: groups.filter((group) => String(group.supervisor?._id) === String(supervisor._id)).length,
      limit: session.maxGroupsPerSupervisor,
    }));

    const running = groups.filter((group) => group.status !== 'forming');
    const accepted = await Submission.find({
      group: { $in: running.map((group) => group._id) },
      status: 'accepted',
    }).select('group milestone');
    const milestones = await Milestone.find({ session: session._id }).sort({ deadline: 1 });
    const now = new Date();
    const progress = milestones.map((milestone) => {
      const doneGroups = new Set(
        accepted
          .filter((item) => String(item.milestone) === String(milestone._id))
          .map((item) => String(item.group))
      );
      const done = doneGroups.size;
      return {
        _id: milestone._id,
        name: milestone.name,
        deadline: milestone.deadline,
        accepted: done,
        total: running.length,
        overdue: milestone.deadline < now && done < running.length,
      };
    });

    const flagged = [];
    for (const group of groups.filter((item) => item.status === 'approved')) {
      const flags = await getRiskFlags(group._id);
      if (flags.length > 0) {
        flagged.push({
          group: { _id: group._id, name: group.name },
          supervisor: group.supervisor?.name || 'None',
          status: statusFromFlags(flags),
          flags,
        });
      }
    }

    return res.json({
      session: { _id: session._id, name: session.name },
      groups: { total: groups.length, byStatus },
      supervisorLoad,
      milestones: progress,
      overdueMilestones: progress.filter((item) => item.overdue),
      flagged,
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});
export default router;