import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { sendEmail } from './email.js';

// Saves a notification for one user and emails them when important is true
export async function notify(userId, text, link = '', important = false) {
  try {
    await Notification.create({ user: userId, text, link });

    if (important) {
      const user = await User.findById(userId).select('email');
      if (user?.email) {
        const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
        const body = link ? `${text}\n\nOpen: ${clientUrl}${link}` : text;
        await sendEmail(user.email, 'TeamBoard Notification', body);
      }
    }
  } catch (error) {
    console.log('notify error: ' + error.message);
  }
}
