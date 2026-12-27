import cron from 'node-cron';
import Group from '../models/Group.js';
import Session from '../models/Session.js';
import WeeklyReport from '../models/WeeklyReport.js';
import { notify } from '../utils/notify.js';
import { createReport } from '../routes/reports.js';

const DAY = 24 * 60 * 60 * 1000;

// Makes a report for every active group, then warns about reports unsigned after 7 days
export async function makeWeeklyReports() {
  try {
    const groups = await Group.find({ status: 'approved' });
    for (const group of groups) {
      try {
        await createReport(group);
      } catch (err) {
        console.log(`weekly report error (${group._id}): ${err.message}`);
      }
    }

    const cutoff = new Date(Date.now() - 6.5 * DAY);
    const unsigned = await WeeklyReport.find({
      signedAt: null,
      overdueNotified: { $ne: true },
      createdAt: { $lte: cutoff },
    });

    for (const report of unsigned) {
      try {
        const group = await Group.findById(report.group);
        if (!group || group.status !== 'approved') continue;
        const session = await Session.findById(group.session);
        for (const coordinator of session?.coordinators || []) {
          await notify(
            coordinator,
            `The weekly report of ${group.name} is not signed yet`,
            `/groups/${group._id}/reports`,
            false
          );
        }
        report.overdueNotified = true;
        await report.save();
      } catch (err) {
        console.log(`weekly reminder error (${report._id}): ${err.message}`);
      }
    }
  } catch (error) {
    console.log('weekly report error: ' + error.message);
  }
}

// Every Sunday at 8 pm
export function startWeekly() {
  cron.schedule('0 20 * * 0', makeWeeklyReports);
}
