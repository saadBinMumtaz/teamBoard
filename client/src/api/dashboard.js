import api from './axios.js';

export const getMe = () => api.get('/api/auth/me');
export const getGroupDashboard = (groupId) => api.get(`/api/dashboard/group/${groupId}`);
export const getPersonalDashboard = (groupId, student) =>
  api.get(`/api/dashboard/me/${groupId}`, { params: student ? { student } : {} });
export const getSupervisorDashboard = () => api.get('/api/dashboard/supervisor');