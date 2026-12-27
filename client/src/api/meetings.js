import api from './axios.js';

export const getMeetings = (group) => api.get('/api/meetings', { params: { group } });
export const createMeeting = (data) => api.post('/api/meetings', data);
export const makeTask = (data) => api.post('/api/tasks', data);
export const getGroup = (id) => api.get(`/api/groups/${id}`);
export const getMe = () => api.get('/api/auth/me');
