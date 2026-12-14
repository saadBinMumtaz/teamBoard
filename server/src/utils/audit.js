import AuditLog from '../models/AuditLog.js';

// Saves one line in the audit log.
export async function audit(userId, action, detail = '') {
  try {
    await AuditLog.create({ user: userId, action, detail });
  } catch (error) {
    console.log('audit error: ' + error.message);
  }
}
