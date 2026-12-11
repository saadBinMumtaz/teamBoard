
import AuditLog from '../models/AuditLog.js';

export async function audit(userId, action, detail = '') {
  return AuditLog.create({
    user: userId,
    action,
    detail,
  });
}
