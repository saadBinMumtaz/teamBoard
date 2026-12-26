import api from './axios.js';

export const getMeetings = (group) => api.get('/meetings', { params: { group } });
export const createMeeting = (data) => api.post('/meetings', data);
export const makeTask = (data) => api.post('/tasks', data);
export const getGroup = (id) => api.get(`/groups/${id}`);
export const getMe = () => api.get('/auth/me');