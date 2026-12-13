import { startReminders } from './reminders.js';
import { startWeekly } from './weekly.js';

export function startJobs() {
  startReminders();
  startWeekly();
}
