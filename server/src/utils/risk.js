import Group from '../models/Group.js';
import Activity from '../models/Activity.js';
import Meeting from '../models/Meeting.js';
import Milestone from '../models/Milestone.js';
import Submission from '../models/Submission.js';
import Task from '../models/Task.js';
import { getSetting } from './settings.js';

const DAY = 24 * 60 * 60 * 1000;

async function readNumber(key, fallback) {
  const value = Number(await getSetting(key, fallback));
  return Number.isNaN(value) ? fallback : value;
}

// On track: 0 flags, At risk: 1 flag, Behind: 2 or more
export function statusFromFlags(flags) {
  if (flags.length === 0) return 'On track';
  return flags.length === 1 ? 'At risk' : 'Behind';
}

// Returns a list of reasons why a group is in trouble. The texts stay the same from day to day.
export async function getRiskFlags(groupId) {
  try {
    const group = await Group.findById(groupId);
    if (!group || group.status !== 'approved') return [];

    const now = Date.now();
    const flags = [];
    const inactiveDays = await readNumber('inactiveDays', 7);
    const meetingGapDays = await readNumber('meetingGapDays', 14);
    const imbalancePercent = await readNumber('imbalancePercent', 50);

    const lastActivity = await Activity.findOne({ group: group._id }).sort({ createdAt: -1 }).select('createdAt');
    const activitySince = lastActivity ? lastActivity.createdAt : group.createdAt;
    if (now - new Date(activitySince).getTime() > inactiveDays * DAY) {
      flags.push(`No activity for ${inactiveDays}+ days`);
    }

    const lastMeeting = await Meeting.findOne({ group: group._id }).sort({ date: -1 }).select('date');
    const meetingSince = lastMeeting ? lastMeeting.date : group.createdAt;
    if (now - new Date(meetingSince).getTime() > meetingGapDays * DAY) {
      flags.push(`No meeting for ${meetingGapDays}+ days`);
    }

    const overdue = await Milestone.find({ session: group.session, deadline: { $lt: new Date() } });
    const accepted = (await Submission.distinct('milestone', { group: group._id, status: 'accepted' })).map(String);
    overdue
      .filter((milestone) => !accepted.includes(String(milestone._id)))
      .forEach((milestone) => flags.push(`Milestone ${milestone.name} is overdue`));

    const done = await Task.find({ group: group._id, status: 'done' }).select('assignee');
    if (done.length >= 3) {
      const counts = {};
      done.forEach((task) => {
        const key = String(task.assignee);
        counts[key] = (counts[key] || 0) + 1;
      });
      const top = Math.max(...Object.values(counts));
      if ((top / done.length) * 100 > imbalancePercent) flags.push('Work is not balanced');
    }

    return flags;
  } catch (error) {
    return [];
  }
}