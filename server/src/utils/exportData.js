import Group from '../models/Group.js';
import Session from '../models/Session.js';
import Milestone from '../models/Milestone.js';
import Submission from '../models/Submission.js';
import Evaluation from '../models/Evaluation.js';
import Mark from '../models/Mark.js';
import User from '../models/User.js';

// All numbers of the department report in one place (used by Excel and PDF).
export async function getDepartmentData(sessionId) {
  const session = await Session.findById(sessionId);
  if (!session) return null;

  const groups = await Group.find({ session: sessionId }).populate('supervisor', 'name');
  const groupRows = groups.map((g) => ({
    group: g.name,
    supervisor: g.supervisor?.name || 'none',
    status: g.status,
  }));

  const supervisors = await User.find({ role: 'supervisor', isActive: true }).select('name');
  const load = new Map(
    supervisors.map((s) => [
      String(s._id),
      { supervisor: s.name, groups: 0, max: session.maxGroupsPerSupervisor },
    ])
  );
  groups.forEach((g) => {
    if (!g.supervisor) return;
    const key = String(g.supervisor._id);
    if (!load.has(key)) {
      load.set(key, { supervisor: g.supervisor.name, groups: 0, max: session.maxGroupsPerSupervisor });
    }
    load.get(key).groups += 1;
  });

  const now = new Date();
  const milestones = await Milestone.find({ session: sessionId, deadline: { $lt: now } });
  const running = groups.filter((g) => g.status !== 'forming');
  const accepted = await Submission.find({
    milestone: { $in: milestones.map((m) => m._id) },
    group: { $in: running.map((g) => g._id) },
    status: 'accepted',
  }).select('group milestone');
  const acceptedKeys = new Set(accepted.map((s) => `${s.group}-${s.milestone}`));
  const overdue = [];
  milestones.forEach((m) => {
    running.forEach((g) => {
      if (!acceptedKeys.has(`${g._id}-${m._id}`)) {
        overdue.push({
          group: g.name,
          milestone: m.name,
          deadline: m.deadline ? new Date(m.deadline).toISOString().slice(0, 10) : 'N/A',
        });
      }
    });
  });

  const evaluations = await Evaluation.find({ session: sessionId }).select('name');
  const evalName = Object.fromEntries(evaluations.map((e) => [String(e._id), e.name]));
  const marks = await Mark.find({
    evaluation: { $in: evaluations.map((e) => e._id) },
    submitted: true,
  })
    .populate('student', 'name')
    .populate('group', 'name');
  const totals = new Map();
  marks.forEach((m) => {
    if (!m.student || !m.group) return;
    const key = `${m.evaluation}-${m.student._id}`;
    if (!totals.has(key)) {
      totals.set(key, {
        evaluation: evalName[String(m.evaluation)],
        group: m.group.name,
        student: m.student.name,
        total: 0,
      });
    }
    totals.get(key).total += m.scores.reduce((sum, item) => sum + item.marks, 0);
  });

  return {
    session: session.name,
    groups: groupRows,
    load: Array.from(load.values()),
    overdue,
    marks: Array.from(totals.values()),
  };
}
