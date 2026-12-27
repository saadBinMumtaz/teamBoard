import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import Submission from '../models/Submission.js';
import Milestone from '../models/Milestone.js';
import Group from '../models/Group.js';
import Task from '../models/Task.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, getGroupRole, isGroupOpen } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';

const router = Router();
router.use(protect);

const here = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.resolve(here, '../../uploads');
const allowedTypes = ['.pdf', '.docx', '.pptx', '.png', '.jpg', '.jpeg', '.zip'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.includes(ext)) {
      return cb(new Error('File type not allowed. Use pdf, docx, pptx, png, jpg or zip'));
    }
    return cb(null, true);
  },
});

function receiveFiles(req, res, next) {
  upload.array('files', 5)(req, res, (error) => {
    if (!error) return next();
    let message = error.message;
    if (error.code === 'LIMIT_FILE_SIZE') message = 'A file is too large (20 MB max)';
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'You can upload up to 5 files';
    }
    return res.status(400).json({ message });
  });
}

const sameId = (a, b) => String(a?._id || a) === String(b?._id || b);

// Leader, members and the supervisor of the group
function groupPeople(group) {
  const ids = [group.leader, ...group.members, group.supervisor].filter(Boolean).map((p) => String(p._id || p));
  return [...new Set(ids)];
}

// Status of one milestone for one group
function statusOf(milestone, latest, hasTasks, now) {
  if (latest) {
    if (latest.status === 'accepted') return 'Accepted';
    if (latest.status === 'changes') return 'Changes requested';
    return 'Submitted';
  }
  if (milestone.deadline < now) return 'Overdue';
  return hasTasks ? 'In progress' : 'Not started';
}

// GET /api/submissions/timeline/:groupId (group people and staff)
router.get('/timeline/:groupId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(404).json({ message: 'Group not found' });
    }
    const group = await Group.findById(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await canAccessGroup(req.user, group._id))) {
      return res.status(403).json({ message: 'You are not allowed to view this timeline' });
    }

    const milestones = await Milestone.find({ session: group.session }).sort({ deadline: 1 });
    const submissions = await Submission.find({ group: group._id })
      .sort({ version: -1 })
      .populate('submittedBy', 'name');
    const tasks = await Task.find({ group: group._id, milestone: { $exists: true, $ne: null } }).select('milestone');
    const withTasks = new Set(tasks.map((task) => String(task.milestone)));
    const now = new Date();

    const timeline = milestones.map((milestone) => {
      const list = submissions.filter((item) => sameId(item.milestone, milestone._id));
      return {
        milestone,
        status: statusOf(milestone, list[0], withTasks.has(String(milestone._id)), now),
        submissions: list,
      };
    });
    return res.json(timeline);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// POST /api/submissions (form data: milestone, group, note, files). Leader and members only
router.post('/', receiveFiles, async (req, res) => {
  try {
    const { milestone: milestoneId, group: groupId, note } = req.body ?? {};
    if (!mongoose.isValidObjectId(milestoneId) || !mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ message: 'A valid milestone and group are required' });
    }
    const group = await Group.findById(groupId);
    const milestone = await Milestone.findById(milestoneId);
    if (!group || !milestone) return res.status(404).json({ message: 'Group or milestone not found' });
    if (!(await isGroupOpen(group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }

    const role = await getGroupRole(req.user._id, group._id);
    if (role !== 'leader' && role !== 'member') {
      return res.status(403).json({ message: 'Only the leader and members can submit' });
    }
    if (!sameId(milestone.session, group.session)) {
      return res.status(400).json({ message: 'This milestone is not in the session of your group' });
    }

    const files = req.files || [];
    if (milestone.fileRequired && files.length === 0) {
      return res.status(400).json({ message: 'This milestone needs at least one file' });
    }

    const alreadyAccepted = await Submission.exists({
      group: group._id,
      milestone: milestone._id,
      status: 'accepted',
    });
    if (alreadyAccepted) {
      return res.status(400).json({ message: 'This milestone is already accepted' });
    }
    const last = await Submission.findOne({ group: group._id, milestone: milestone._id }).sort({ version: -1 });
    if (last && last.status === 'submitted') {
      return res.status(400).json({ message: 'Wait for your supervisor to review the current submission first' });
    }

    const folder = path.join(UPLOAD_ROOT, 'submissions', String(group._id));
    fs.mkdirSync(folder, { recursive: true });
    const saved = files.map((file, index) => {
      const name = path.basename(file.originalname);
      const storedName = `${Date.now()}-${index}-${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      fs.writeFileSync(path.join(folder, storedName), file.buffer);
      return { name, path: `submissions/${group._id}/${storedName}` };
    });

    const submission = await Submission.create({
      milestone: milestone._id,
      group: group._id,
      version: last ? last.version + 1 : 1,
      files: saved,
      note,
      status: 'submitted',
      isLate: new Date() > milestone.deadline,
      submittedBy: req.user._id,
    });

    await logActivity(group._id, req.user._id, `${req.user.name} submitted ${milestone.name} (version ${submission.version})`);
    if (group.supervisor) {
      await notify(group.supervisor, `${group.name} submitted ${milestone.name}`, `/groups/${group._id}/milestones`, true);
    }
    return res.status(201).json(submission);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// GET /api/submissions/:id/files/:index (group people and staff)
router.get('/:id/files/:index', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Submission not found' });
    }
    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0) {
      return res.status(404).json({ message: 'File not found' });
    }
    const submission = await Submission.findById(req.params.id);
    if (!submission || !submission.files[index]) {
      return res.status(404).json({ message: 'File not found' });
    }
    if (!(await canAccessGroup(req.user, submission.group))) {
      return res.status(403).json({ message: 'You are not allowed to download this file' });
    }

    const file = submission.files[index];
    const fullPath = path.resolve(UPLOAD_ROOT, file.path);
    const rel = path.relative(UPLOAD_ROOT, fullPath);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'File missing on server' });
    }
    return res.download(fullPath, file.name, (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ message: 'Could not download file' });
      }
    });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// PUT /api/submissions/:id/review (supervisor of the group): accepted or changes
router.put('/:id/review', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Submission not found' });
    }
    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ message: 'Submission not found' });

    const group = await Group.findById(submission.group);
    if (req.user.role !== 'supervisor' || !group || !sameId(group.supervisor, req.user._id)) {
      return res.status(403).json({ message: 'Only the supervisor of this group can review' });
    }
    if (!(await isGroupOpen(group))) {
      return res.status(400).json({ message: 'This session is closed' });
    }

    const { status, feedback } = req.body ?? {};
    if (!['accepted', 'changes'].includes(status)) {
      return res.status(400).json({ message: 'Status must be accepted or changes' });
    }
    if (status === 'changes' && !feedback?.trim()) {
      return res.status(400).json({ message: 'Please write what must change' });
    }
    if (submission.status !== 'submitted') {
      return res.status(400).json({ message: 'This submission is already reviewed' });
    }
    const latest = await Submission.findOne({
      group: submission.group,
      milestone: submission.milestone,
    }).sort({ version: -1 });
    if (!latest || String(latest._id) !== String(submission._id)) {
      return res.status(400).json({ message: 'Only the latest submission version can be reviewed' });
    }
    if (await Submission.exists({ group: submission.group, milestone: submission.milestone, status: 'accepted' })) {
      return res.status(400).json({ message: 'This milestone is already accepted' });
    }

    submission.status = status;
    submission.feedback = feedback;
    await submission.save();

    const milestone = await Milestone.findById(submission.milestone);
    const word = status === 'accepted' ? 'accepted' : 'needs changes';
    await logActivity(group._id, req.user._id, `${req.user.name} reviewed ${milestone?.name}: ${word}`);
    for (const personId of groupPeople(group)) {
      if (personId !== String(req.user._id)) {
        await notify(personId, `${milestone?.name} ${word}`, `/groups/${group._id}/milestones`, true);
      }
    }
    return res.json(submission);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

export default router;