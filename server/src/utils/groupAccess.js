import Group from '../models/Group.js';
import Session from '../models/Session.js';

// Returns 'leader', 'member', 'supervisor' or null.
export async function getGroupRole(userId, groupId) {
  try {
    const group = await Group.findById(groupId);
    if (!group) return null;

    const id = String(userId);
    if (String(group.leader) === id) return 'leader';
    if (group.members.some((m) => String(m) === id)) return 'member';
    if (group.supervisor && String(group.supervisor) === id) return 'supervisor';
    return null;
  } catch (error) {
    return null;
  }
}

// Admin and coordinator can open every group.
// Other users must be in the group.
export async function canAccessGroup(user, groupId) {
  if (user.role === 'admin' || user.role === 'coordinator') return true;
  const role = await getGroupRole(user._id, groupId);
  return role !== null;
}

// True only when the group is not completed and its session is still open.
export async function isGroupOpen(groupOrId) {
  const group =
    typeof groupOrId === 'object' && groupOrId?.session
      ? groupOrId
      : await Group.findById(groupOrId).select('status session');
  if (!group || group.status === 'completed') return false;

  if (typeof group.session === 'object' && group.session?.status) {
    return group.session.status === 'open';
  }
  const session = await Session.findById(group.session).select('status');
  return Boolean(session && session.status === 'open');
}
