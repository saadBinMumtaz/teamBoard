import Activity from '../models/Activity.js';

// Saves one line in the activity history of a group.
export async function logActivity(groupId, userId, text) {
  try {
    await Activity.create({ group: groupId, user: userId, text });
  } catch (error) {
    console.log('activity error: ' + error.message);
  }
}
