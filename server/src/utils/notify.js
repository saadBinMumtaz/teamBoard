import Notification from '../models/Notification.js';

// Saves a notification for one user.
// important = true will also send an email (added in commit 18).
export async function notify(userId, text, link = '', important = false) {
  try {
    await Notification.create({ user: userId, text, link });
  } catch (error) {
    console.log('notify error: ' + error.message);
  }
}
