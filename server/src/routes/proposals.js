import { Router } from 'express';
import Group from '../models/Group.js';
import Proposal from '../models/Proposal.js';
import { protect } from '../middleware/auth.js';
import { canAccessGroup, getGroupRole, isGroupOpen } from '../utils/groupAccess.js';
import { logActivity } from '../utils/activity.js';
import { notify } from '../utils/notify.js';

const router = Router();
router.use(protect);

function fail(res, error) {
  const badInput = ['CastError', 'ValidationError'].includes(error.name);
  return res.status(badInput ? 400 : 500).json({ message: badInput ? 'Invalid proposal data' : 'Could not process proposal' });
}

router.post('/', async (req, res) => {
  try {
    const { group: groupId, title, abstract, problem, tech, fileUrl } = req.body ?? {};
    if (!groupId || ![title, abstract, problem, tech].every(value => typeof value === 'string' && value.trim())) {
      return res.status(400).json({ message: 'Group, title, abstract, problem and tech are required' });
    }
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (group.status === 'approved') return res.status(400).json({ message: 'Proposal is already approved' });
    const role = await getGroupRole(req.user._id, groupId);
    if (req.user.role !== 'student' || !['leader', 'member'].includes(role)) {
      return res.status(403).json({ message: 'Only group students can submit proposals' });
    }
    if (!group.supervisor) return res.status(400).json({ message: 'Choose a supervisor first' });
    const cleanFileUrl = typeof fileUrl === 'string' ? fileUrl.trim() : '';
    if (cleanFileUrl && !/^https?:\/\//i.test(cleanFileUrl)) {
      return res.status(400).json({ message: 'Proposal file URL must start with http:// or https://' });
    }
    const previous = await Proposal.findOne({ group: groupId }).sort({ version: -1 });
    if (previous && ['submitted', 'supervisorApproved', 'approved'].includes(previous.status)) {
      return res.status(400).json({ message: 'Wait for the current proposal review before submitting a new version' });
    }
    const proposal = await Proposal.create({
      group: groupId, version: (previous?.version ?? 0) + 1,
      title: title.trim(), abstract: abstract.trim(), problem: problem.trim(),
      tech: tech.trim(), fileUrl: cleanFileUrl || undefined,
    });
    await logActivity(groupId, req.user._id, 'Proposal version ' + proposal.version + ' submitted');
    await notify(group.supervisor, 'A proposal was submitted for ' + group.name, '/groups/' + groupId + '/proposal');
    return res.status(201).json(proposal);
  } catch (error) { return fail(res, error); }
});

router.get('/', async (req, res) => {
  try {
    const groupId = req.query.group;
    if (!groupId) return res.status(400).json({ message: 'Group is required' });
    if (!(await canAccessGroup(req.user, groupId))) return res.status(403).json({ message: 'Cannot view this group' });
    return res.json(await Proposal.find({ group: groupId }).sort({ version: -1 }));
  } catch (error) { return fail(res, error); }
});

router.put('/:id/review', async (req, res) => {
  try {
    const { status, feedback } = req.body ?? {};
    if (!['supervisorApproved', 'changes', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Choose a valid review status' });
    }
    if (status !== 'supervisorApproved' && (typeof feedback !== 'string' || !feedback.trim())) {
      return res.status(400).json({ message: 'Feedback is required for changes or rejection' });
    }
    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    const group = await Group.findById(proposal.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (group.status === 'approved') return res.status(400).json({ message: 'Proposal is already approved' });
    if (req.user.role !== 'supervisor' || String(group.supervisor) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the group supervisor can review this proposal' });
    }
    const latest = await Proposal.findOne({ group: group._id }).sort({ version: -1 });
    if (!latest || String(latest._id) !== String(proposal._id)) {
      return res.status(400).json({ message: 'Only the latest proposal version can be reviewed' });
    }
    if (proposal.status !== 'submitted') return res.status(400).json({ message: 'Proposal has already been reviewed' });
    proposal.status = status;
    proposal.feedback = typeof feedback === 'string' ? feedback.trim() : '';
    await proposal.save();
    await logActivity(group._id, req.user._id, 'Proposal ' + status);
    await notify(group.leader, 'Proposal status for ' + group.name + ' is ' + status, '/groups/' + group._id + '/proposal');
    return res.json(proposal);
  } catch (error) { return fail(res, error); }
});

router.put('/:id/approve', async (req, res) => {
  try {
    if (req.user.role !== 'coordinator') return res.status(403).json({ message: 'Only coordinators can approve proposals' });
    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    if (proposal.status !== 'supervisorApproved') {
      return res.status(400).json({ message: 'Supervisor approval is required first' });
    }
    const group = await Group.findById(proposal.group);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!(await isGroupOpen(group))) return res.status(400).json({ message: 'This session is closed' });
    if (group.status === 'approved') return res.status(400).json({ message: 'Proposal is already approved' });
    const latest = await Proposal.findOne({ group: group._id }).sort({ version: -1 });
    if (!latest || String(latest._id) !== String(proposal._id)) {
      return res.status(400).json({ message: 'Only the latest proposal version can be approved' });
    }
    group.title = proposal.title;
    group.description = proposal.abstract;
    group.status = 'approved';
    await group.save();
    proposal.status = 'approved';
    await proposal.save();
    await logActivity(group._id, req.user._id, 'Proposal approved');
    await notify(group.leader, 'Proposal approved for ' + group.name, '/groups/' + group._id + '/proposal');
    if (group.supervisor) await notify(group.supervisor, 'Proposal approved for ' + group.name, '/groups/' + group._id + '/proposal');
    return res.json(proposal);
  } catch (error) { return fail(res, error); }
});

export default router;