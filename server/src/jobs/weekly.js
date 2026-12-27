import cron from 'node-cron';
import Group from '../models/Group.js';
import Session from '../models/Session.js';
import WeeklyReport from '../models/WeeklyReport.js';
import { notify } from '../utils/notify.js';
import { createReport } from '../routes/reports.js';

const DAY = 24 * 60 * 60 * 1000;

// Makes a report for every active group, then warns about reports that stay unsigned
export async function makeWeeklyReports() {
  try {
    const groups = await Group.find({ status: 'approved' });
    for (const group of groups) {
      await createReport(group);
    }

    const now = Date.now();
    const unsigned = await WeeklyReport.find({
      signedAt: null,
      createdAt: { $lte: new Date(now - 7 * DAY), $gt: new Date(now - 14 * DAY) },
    });
    for (const report of unsigned) {
      const group = await Group.findById(report.group);
      if (!group) continue;
      const session = await Session.findById(group.session);
      for (const coordinator of session?.coordinators || []) {
        await notify(coordinator, `The weekly report of ${group.name} is not signed yet`, `/groups/${group._id}/reports`, false);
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