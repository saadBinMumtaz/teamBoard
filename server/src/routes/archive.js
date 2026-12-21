import { Router } from 'express';
import Group from '../models/Group.js';
import Proposal from '../models/Proposal.js';
import { protect } from '../middleware/auth.js';

const router = Router();

// search completed projects in the archive (never includes marks)
router.get('/', protect, async (req, res) => {
  try {
    const { year, supervisor, tech, q } = req.query;
    const isStaff = req.user.role === 'admin' || req.user.role === 'coordinator';

    const groups = await Group.find({ status: 'completed' })
      .sort({ updatedAt: -1 })
      .populate('session', 'name startDate endDate')
      .populate('supervisor', 'name email')
      .populate('leader', 'name email regNo')
      .populate('members', 'name email regNo');

    const groupIds = groups.map((g) => g._id);
    const proposals = await Proposal.find({ group: { $in: groupIds } }).sort({
      version: -1,
    });

    const proposalByGroup = {};
    for (const p of proposals) {
      const key = String(p.group);
      if (!proposalByGroup[key] || p.status === 'approved') {
        if (!proposalByGroup[key] || proposalByGroup[key].status !== 'approved') {
          proposalByGroup[key] = p;
        }
      }
    }

    let records = groups.map((g) => {
      const prop = proposalByGroup[String(g._id)];
      const dateSource = g.session?.endDate || g.session?.startDate || g.updatedAt;
      const projectYear = dateSource ? String(new Date(dateSource).getFullYear()) : '';

      return {
        _id: g._id,
        name: g.name,
        title: g.title || prop?.title || g.name,
        description: g.description || prop?.abstract || '',
        tech: prop?.tech || '',
        year: projectYear,
        session: g.session ? { _id: g.session._id, name: g.session.name } : null,
        supervisor: g.supervisor
          ? { _id: g.supervisor._id, name: g.supervisor.name, email: g.supervisor.email }
          : null,
        leader: g.leader || null,
        members: g.members || [],
        repoUrl: g.repoUrl || '',
      };
    });

    if (year) {
      const y = String(year).trim();
      records = records.filter((r) => r.year === y);
    }

    if (supervisor) {
      const sup = supervisor.trim().toLowerCase();
      records = records.filter(
        (r) =>
          r.supervisor &&
          (String(r.supervisor._id) === supervisor.trim() ||
            r.supervisor.name.toLowerCase().includes(sup))
      );
    }

    if (tech) {
      const t = tech.trim().toLowerCase();
      records = records.filter((r) => r.tech.toLowerCase().includes(t));
    }

    if (q) {
      const term = q.trim().toLowerCase();
      records = records.filter(
        (r) =>
          r.title.toLowerCase().includes(term) ||
          r.description.toLowerCase().includes(term) ||
          r.tech.toLowerCase().includes(term) ||
          r.name.toLowerCase().includes(term)
      );
    }

    if (!isStaff) {
      records = records.map(({ _id, title, description, tech: stack, year: yr }) => ({
        _id,
        title,
        description,
        tech: stack,
        year: yr,
      }));
    }

    res.json(records);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
