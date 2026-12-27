import cron from 'node-cron';
import Group from '../models/Group.js';
import Milestone from '../models/Milestone.js';
import Session from '../models/Session.js';
import Setting from '../models/Setting.js';
import Submission from '../models/Submission.js';
import { notify } from '../utils/notify.js';
import { getSetting } from '../utils/settings.js';
import { getRiskFlags } from '../utils/risk.js';

const reminderDays = [7, 3, 1];

function startOfDay(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

// Tells the group and the supervisor when a milestone is 7, 3 or 1 days away
export async function sendMilestoneReminders() {
  try {
    const today = startOfDay(new Date());
    const milestones = await Milestone.find({ deadline: { $gte: today } });

    for (const milestone of milestones) {
      const days = Math.round((startOfDay(milestone.deadline) - today) / 86400000);
      if (!reminderDays.includes(days)) continue;

      const groups = await Group.find({ session: milestone.session, status: { $ne: 'completed' } });
      for (const group of groups) {
        const accepted = await Submission.exists({ group: group._id, milestone: milestone._id, status: 'accepted' });
        if (accepted) continue;

        const people = [group.leader, ...group.members, group.supervisor].filter(Boolean).map((p) => String(p));
        const text = `${milestone.name} is due in ${days} day${days === 1 ? '' : 's'}`;
        for (const personId of [...new Set(people)]) {
          await notify(personId, text, `/groups/${group._id}/milestones`, true);
        }
      }
    }
  } catch (error) {
    console.log('reminder error: ' + error.message);
  }
}

// Checks every group once a day and tells the supervisor and the coordinators about a new flag
export async function checkRiskFlags() {
  try {
    const groups = await Group.find({ status: 'approved' });
    for (const group of groups) {
      const flags = await getRiskFlags(group._id);
      const key = `riskFlags:${group._id}`;
      const before = JSON.parse(await getSetting(key, '[]'));
      const added = flags.filter((flag) => !before.includes(flag));

      if (added.length > 0) {
        const session = await Session.findById(group.session);
        const people = [group.supervisor, ...(session?.coordinators || [])].filter(Boolean).map((p) => String(p));
        const text = `${group.name}: ${added.join(', ')}`;
        for (const personId of [...new Set(people)]) {
          await notify(personId, text, `/groups/${group._id}/dashboard`, false);
        }
      }
      await Setting.findOneAndUpdate({ key }, { key, value: JSON.stringify(flags) }, { upsert: true });
    }
  } catch (error) {
    console.log('risk check error: ' + error.message);
  }
}

// Every day at 8 am
export function startReminders() {
  cron.schedule('0 8 * * *', async () => {
    await sendMilestoneReminders();
    await checkRiskFlags();
  });
}