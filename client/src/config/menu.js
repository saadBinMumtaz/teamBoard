// Menu items for each role. The sidebar (commit 12) reads this file.

const announcements = { label: 'Announcements', path: '/announcements' };
const notifications = { label: 'Notifications', path: '/notifications' };
const archive = { label: 'Archive', path: '/archive' };

const menu = {
  student: [
    { label: 'My groups', path: '/groups' },
    announcements,
    notifications,
    archive,
  ],
  supervisor: [
    { label: 'Supervisor dashboard', path: '/dashboard/supervisor' },
    { label: 'My groups', path: '/groups' },
    { label: 'Requests', path: '/requests' },
    { label: 'My evaluations', path: '/evaluations/mine' },
    announcements,
    notifications,
    archive,
  ],
  coordinator: [
    { label: 'Department dashboard', path: '/dashboard/department' },
    { label: 'Groups', path: '/coordinator/groups' },
    { label: 'Evaluations', path: '/evaluations' },
    { label: 'My evaluations', path: '/evaluations/mine' },
    { label: 'Milestones', path: '/admin/milestones' },
    announcements,
    notifications,
    archive,
  ],
  admin: [
    { label: 'Department dashboard', path: '/dashboard/department' },
    { label: 'Groups', path: '/coordinator/groups' },
    { label: 'Users', path: '/admin/users' },
    { label: 'Sessions', path: '/admin/sessions' },
    { label: 'Settings', path: '/admin/settings' },
    { label: 'Milestones', path: '/admin/milestones' },
    { label: 'Evaluations', path: '/evaluations' },
    announcements,
    { label: 'Audit log', path: '/admin/audit' },
    notifications,
    archive,
  ],
};

export default menu;
