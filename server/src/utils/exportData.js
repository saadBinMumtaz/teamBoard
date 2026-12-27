import Group from '../models/Group.js';
import Session from '../models/Session.js';
import Milestone from '../models/Milestone.js';
import Submission from '../models/Submission.js';
import Evaluation from '../models/Evaluation.js';
import Mark from '../models/Mark.js';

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

  const load = {};
  groups.forEach((g) => {
    if (!g.supervisor) return;
    const key = String(g.supervisor._id);
    load[key] = load[key] || { supervisor: g.supervisor.name, groups: 0, max: session.maxGroupsPerSupervisor };
    load[key].groups += 1;
  });

  const now = new Date();
  const milestones = await Milestone.find({ session: sessionId, deadline: { $lt: now } });
  const approved = groups.filter((g) => g.status === 'approved');
  const sent = await Submission.find({
    milestone: { $in: milestones.map((m) => m._id) },
    group: { $in: approved.map((g) => g._id) },
  }).select('group milestone');
  const sentKeys = new Set(sent.map((s) => `${s.group}-${s.milestone}`));
  const overdue = [];
  milestones.forEach((m) => {
    approved.forEach((g) => {
      if (!sentKeys.has(`${g._id}-${m._id}`)) {
        overdue.push({ group: g.name, milestone: m.name, deadline: m.deadline.toISOString().slice(0, 10) });
      }
    });
  });

  const evaluations = await Evaluation.find({ session: sessionId }).select('name');
  const evalName = Object.fromEntries(evaluations.map((e) => [String(e._id), e.name]));
  const marks = await Mark.find({ evaluation: { $in: evaluations.map((e) => e._id) }, submitted: true })
    .populate('student', 'name')
    .populate('group', 'name');
  const totals = {};
  marks.forEach((m) => {
    const key = `${m.evaluation}-${m.student?._id}`;
    totals[key] = totals[key] || {
      evaluation: evalName[String(m.evaluation)],
      group: m.group?.name,
      student: m.student?.name,
      total: 0,
    };
    totals[key].total += m.scores.reduce((sum, item) => sum + item.marks, 0);
  });

  return {
    session: session.name,
    groups: groupRows,
    load: Object.values(load),
    overdue,
    marks: Object.values(totals),
  };
}