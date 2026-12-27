import api from './axios.js';

export const getMe = () => api.get('/api/auth/me');
export const getTimeline = (groupId) => api.get(`/api/submissions/timeline/${groupId}`);
export const submitMilestone = (formData) =>
  api.post('/api/submissions', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const reviewSubmission = (id, data) => api.put(`/api/submissions/${id}/review`, data);