import { Router } from 'express';
import mongoose from 'mongoose';
import Evaluation from '../models/Evaluation.js';
import Mark from '../models/Mark.js';
import Group from '../models/Group.js';
import Proposal from '../models/Proposal.js';
import Submission from '../models/Submission.js';
import Milestone from '../models/Milestone.js';
import Task from '../models/Task.js';
import Commit from '../models/Commit.js';
import Meeting from '../models/Meeting.js';
import User from '../models/User.js';
import Session from '../models/Session.js';
import { protect } from '../middleware/auth.js';
import { notify } from '../utils/notify.js';
import { audit } from '../utils/audit.js';

const router = Router();
router.use(protect);

const sameId = (a, b) => String(a?._id || a) === String(b?._id || b);
const validId = (id) => mongoose.isValidObjectId(id);
const isCoordinator = (req) => req.user.role === 'coordinator';
const isStaff = (req) => ['admin', 'coordinator'].includes(req.user.role);

// Students of a group. The supervisor is not a student.
function studentsOf(group) {
  return group.members.filter((member) => !sameId(member, group.supervisor));
}

// Is this user an evaluator of this group in this evaluation?
function isAssigned(evaluation, userId, groupId) {
  return evaluation.panels.some(
    (panel) => panel.evaluators.some((e) => sameId(e, userId)) && panel.groups.some((g) => sameId(g, groupId))
  );
}

// POST /api/evaluations (coordinator)
router.post('/', async (req, res) => {
  try {
    if (!isCoordinator(req)) return res.status(403).json({ message: 'Only the coordinator can create an evaluation' });
    const { session, name, type, rubric } = req.body ?? {};
    if (!validId(session)) return res.status(400).json({ message: 'A valid session is required' });
    if (!(await Session.exists({ _id: session }))) {
      return res.status(404).json({ message: 'Session not found' });
    }
    if (!name?.trim()) return res.status(400).json({ message: 'A name is required' });
    if (!['mid', 'final'].includes(type)) return res.status(400).json({ message: 'Type must be mid or final' });
    if (!Array.isArray(rubric) || rubric.length === 0) {
      return res.status(400).json({ message: 'Add at least one rubric row' });
    }

    const cleanRubric = [];
    const seenNames = new Set();
    for (const row of rubric) {
      const criterion = row?.criterion?.trim();
      const maxMarks = Number(row?.maxMarks);
      if (!criterion || !Number.isFinite(maxMarks) || !(maxMarks > 0)) {
        return res.status(400).json({ message: 'Each rubric row needs a criterion and max marks above 0' });
      }
      const key = criterion.toLowerCase();
      if (seenNames.has(key)) {
        return res.status(400).json({ message: `Duplicate rubric criterion: ${criterion}` });
      }
      seenNames.add(key);
      cleanRubric.push({ criterion, maxMarks });
    }

    const evaluation = await Evaluation.create({ session, name: name.trim(), type, rubric: cleanRubric, panels: [] });
    return res.status(201).json(evaluation);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/evaluations?session=ID (coordinator and admin)
router.get('/', async (req, res) => {
  try {
    if (!isStaff(req)) return res.status(403).json({ message: 'Not allowed' });
    if (!validId(req.query.session)) return res.status(400).json({ message: 'A valid session is required' });
    const evaluations = await Evaluation.find({ session: req.query.session }).sort({ createdAt: -1 });
    return res.json(evaluations);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/evaluations/mine: the groups assigned to me
router.get('/mine', async (req, res) => {
  try {
    const me = req.user._id;
    const evaluations = await Evaluation.find({ 'panels.evaluators': me });
    const marks = await Mark.find({ evaluator: me, evaluation: { $in: evaluations.map((e) => e._id) } }).select('evaluation group submitted');

    const rows = [];
    for (const evaluation of evaluations) {
      for (const panel of evaluation.panels) {
        if (!panel.evaluators.some((e) => sameId(e, me))) continue;
        const groups = await Group.find({ _id: { $in: panel.groups } }).select('name members supervisor');
        for (const group of groups) {
          const studentCount = studentsOf(group).length;
          const mine = marks.filter((m) => sameId(m.evaluation, evaluation._id) && sameId(m.group, group._id));
          let state = 'Not started';
          if (mine.length > 0) {
            const submittedCount = mine.filter((m) => m.submitted).length;
            state = studentCount > 0 && submittedCount === studentCount ? 'Submitted' : 'Draft';
          }
          rows.push({
            evaluation: { _id: evaluation._id, name: evaluation.name, type: evaluation.type },
            group: { _id: group._id, name: group.name },
            date: panel.date,
            time: panel.time,
            room: panel.room,
            state,
          });
        }
      }
    }
    return res.json(rows);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// PUT /api/evaluations/marks/:markId/unlock (coordinator): a reason is required
router.put('/marks/:markId/unlock', async (req, res) => {
  try {
    if (!isCoordinator(req)) return res.status(403).json({ message: 'Only the coordinator can unlock marks' });
    if (!validId(req.params.markId)) return res.status(404).json({ message: 'Marks not found' });
    const reason = req.body.reason?.trim();
    if (!reason) return res.status(400).json({ message: 'Please write the reason to unlock' });

    const mark = await Mark.findById(req.params.markId);
    if (!mark) return res.status(404).json({ message: 'Marks not found' });
    if (!mark.submitted) return res.status(400).json({ message: 'Marks are not submitted yet' });

    mark.submitted = false;
    mark.unlockReason = reason;
    await mark.save();

    await audit(req.user._id, 'evaluation.unlock', `Unlocked marks ${mark._id}: ${reason}`);
    await notify(mark.evaluator, 'Your submitted marks were unlocked. You can edit them again', '/evaluations/mine', true);
    return res.json(mark);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// PUT /api/evaluations/:id/panels (coordinator)
router.put('/:id/panels', async (req, res) => {
  try {
    if (!isCoordinator(req)) return res.status(403).json({ message: 'Only the coordinator can set panels' });
    if (!validId(req.params.id)) return res.status(404).json({ message: 'Evaluation not found' });
    const evaluation = await Evaluation.findById(req.params.id);
    if (!evaluation) return res.status(404).json({ message: 'Evaluation not found' });

    const panels = req.body?.panels;
    if (!Array.isArray(panels)) return res.status(400).json({ message: 'Panels must be a list' });

    const clean = [];
    for (const panel of panels) {
      if (!Array.isArray(panel?.evaluators) || !Array.isArray(panel?.groups)) {
        return res.status(400).json({ message: 'Each panel needs evaluator and group lists' });
      }
      const evaluators = [...new Set(panel.evaluators.map(String))];
      const groups = [...new Set(panel.groups.map(String))];
      if (evaluators.length === 0 || groups.length === 0) {
        return res.status(400).json({ message: 'Each panel needs evaluators and groups' });
      }
      if (![...evaluators, ...groups].every(validId)) {
        return res.status(400).json({ message: 'A panel has an invalid id' });
      }
      const staffCount = await User.countDocuments({
        _id: { $in: evaluators },
        role: { $in: ['supervisor', 'coordinator', 'admin'] },
        isActive: true,
      });
      if (staffCount !== evaluators.length) {
        return res.status(400).json({ message: 'All evaluators must be active staff members' });
      }
      const groupCount = await Group.countDocuments({
        _id: { $in: groups },
        session: evaluation.session,
      });
      if (groupCount !== groups.length) {
        return res.status(400).json({ message: 'All groups must belong to this evaluation session' });
      }
      clean.push({ evaluators, groups, date: panel.date, time: panel.time, room: panel.room });
    }

    evaluation.panels = clean;
    await evaluation.save();

    const people = [...new Set(clean.flatMap((panel) => panel.evaluators.map(String)))];
    for (const personId of people) {
      await notify(personId, `You are an evaluator for ${evaluation.name}`, '/evaluations/mine', true);
    }
    return res.json(evaluation);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/evaluations/:id/sheet (coordinator and admin): marks and totals
router.get('/:id/sheet', async (req, res) => {
  try {
    if (!isStaff(req)) return res.status(403).json({ message: 'Not allowed' });
    if (!validId(req.params.id)) return res.status(404).json({ message: 'Evaluation not found' });
    const evaluation = await Evaluation.findById(req.params.id);
    if (!evaluation) return res.status(404).json({ message: 'Evaluation not found' });

    const groupIds = [...new Set(evaluation.panels.flatMap((panel) => panel.groups.map(String)))];
    const groups = await Group.find({ _id: { $in: groupIds } }).populate('members', 'name regNo');
    const marks = await Mark.find({ evaluation: evaluation._id, submitted: true }).populate('evaluator', 'name');

    const rows = [];
    for (const group of groups) {
      for (const student of studentsOf(group)) {
        const list = marks
          .filter((m) => sameId(m.group, group._id) && sameId(m.student, student._id))
          .map((m) => ({
            markId: m._id,
            evaluator: m.evaluator?.name,
            scores: m.scores,
            comment: m.comment,
            total: m.scores.reduce((sum, item) => sum + item.marks, 0),
          }));
        rows.push({
          group: { _id: group._id, name: group.name },
          student: { _id: student._id, name: student.name, regNo: student.regNo },
          evaluators: list,
          total: list.reduce((sum, item) => sum + item.total, 0),
        });
      }
    }

    return res.json({
      evaluation: { _id: evaluation._id, name: evaluation.name, type: evaluation.type },
      rubric: evaluation.rubric,
      maxPerEvaluator: evaluation.rubric.reduce((sum, row) => sum + row.maxMarks, 0),
      rows,
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/evaluations/:id/groups/:groupId (assigned evaluator): a read only record and my marks
router.get('/:id/groups/:groupId', async (req, res) => {
  try {
    if (!validId(req.params.id) || !validId(req.params.groupId)) {
      return res.status(404).json({ message: 'Not found' });
    }
    const evaluation = await Evaluation.findById(req.params.id);
    if (!evaluation) return res.status(404).json({ message: 'Evaluation not found' });
    if (!isAssigned(evaluation, req.user._id, req.params.groupId)) {
      return res.status(403).json({ message: 'This group is not assigned to you' });
    }

    const group = await Group.findById(req.params.groupId).populate('members', 'name regNo').populate('supervisor', 'name');
    if (!group) return res.status(404).json({ message: 'Group not found' });

    const proposal = await Proposal.findOne({ group: group._id }).sort({ version: -1 }).select('title abstract status version');
    const milestones = await Milestone.find({ session: group.session }).sort({ deadline: 1 });
    const submissions = await Submission.find({ group: group._id }).sort({ version: -1 });
    const tasks = await Task.find({ group: group._id }).select('status');

    return res.json({
      group: { _id: group._id, name: group.name, title: group.title, supervisor: group.supervisor?.name },
      students: studentsOf(group).map((s) => ({ _id: s._id, name: s.name, regNo: s.regNo })),
      rubric: evaluation.rubric,
      proposal,
      milestones: milestones.map((milestone) => {
        const last = submissions.find((item) => sameId(item.milestone, milestone._id));
        return { name: milestone.name, status: last ? last.status : 'not submitted', isLate: last ? last.isLate : false };
      }),
      numbers: {
        tasksTotal: tasks.length,
        tasksDone: tasks.filter((task) => task.status === 'done').length,
        commits: await Commit.countDocuments({ group: group._id }),
        meetings: await Meeting.countDocuments({ group: group._id }),
      },
      marks: await Mark.find({ evaluation: evaluation._id, group: group._id, evaluator: req.user._id }),
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// POST /api/evaluations/:id/marks (assigned evaluator)
// Body: { group, submit, entries: [{ student, scores: [{ criterion, marks }], comment }] }
router.post('/:id/marks', async (req, res) => {
  try {
    if (!validId(req.params.id) || !validId(req.body.group)) {
      return res.status(400).json({ message: 'A valid evaluation and group are required' });
    }
    const evaluation = await Evaluation.findById(req.params.id);
    if (!evaluation) return res.status(404).json({ message: 'Evaluation not found' });
    if (!isAssigned(evaluation, req.user._id, req.body.group)) {
      return res.status(403).json({ message: 'This group is not assigned to you' });
    }

    const group = await Group.findById(req.body?.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    const students = studentsOf(group).map(String);
    const entries = req.body?.entries;
    const submit = Boolean(req.body?.submit);
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ message: 'Please send the marks of the students' });
    }

    const existingMarks = await Mark.find({
      evaluation: evaluation._id,
      group: group._id,
      evaluator: req.user._id,
    });
    const existingByStudent = new Map(existingMarks.map((m) => [String(m.student), m]));

    const maxOf = Object.fromEntries(evaluation.rubric.map((row) => [row.criterion, row.maxMarks]));
    const seenStudents = new Set();
    const cleaned = [];
    for (const entry of entries) {
      const studentId = String(entry?.student || '');
      if (!students.includes(studentId)) {
        return res.status(400).json({ message: 'A student is not in this group' });
      }
      if (seenStudents.has(studentId)) {
        return res.status(400).json({ message: 'Duplicate student in marks payload' });
      }
      seenStudents.add(studentId);

      const old = existingByStudent.get(studentId);
      if (old && old.submitted) {
        return res.status(400).json({ message: 'Submitted marks are locked. Ask the coordinator to unlock them' });
      }

      const seenCriteria = new Set();
      const scores = [];
      for (const item of entry.scores || []) {
        if (maxOf[item.criterion] === undefined) return res.status(400).json({ message: 'Unknown criterion' });
        if (seenCriteria.has(item.criterion)) {
          return res.status(400).json({ message: `Duplicate criterion ${item.criterion}` });
        }
        seenCriteria.add(item.criterion);
        if (typeof item.marks === 'boolean' || item.marks === '' || item.marks === null || item.marks === undefined) {
          return res.status(400).json({ message: `Marks for ${item.criterion} must be a number` });
        }
        const marks = Number(item.marks);
        if (!Number.isFinite(marks) || marks < 0 || marks > maxOf[item.criterion]) {
          return res.status(400).json({ message: `Marks for ${item.criterion} must be from 0 to ${maxOf[item.criterion]}` });
        }
        scores.push({ criterion: item.criterion, marks });
      }
      if (submit && scores.length !== evaluation.rubric.length) {
        return res.status(400).json({ message: 'Fill every criterion for every student before you submit' });
      }
      cleaned.push({ student: entry.student, scores, comment: entry.comment, old });
    }

    const alreadySubmittedCount = existingMarks.filter((m) => m.submitted && students.includes(String(m.student))).length;
    if (submit && alreadySubmittedCount + cleaned.length !== students.length) {
      return res.status(400).json({ message: 'Submit needs the marks of every student of the group' });
    }

    const saved = [];
    for (const entry of cleaned) {
      const filter = { evaluation: evaluation._id, group: group._id, student: entry.student, evaluator: req.user._id };
      const mark = entry.old || new Mark(filter);
      mark.scores = entry.scores;
      mark.comment = entry.comment;
      mark.submitted = submit;
      await mark.save();
      saved.push(mark);
    }
    return res.status(201).json(saved);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;