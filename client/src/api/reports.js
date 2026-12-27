import api from './axios.js';

export const getMe = () => api.get('/api/auth/me');
export const getReports = (group) => api.get('/api/reports', { params: { group } });
export const generateReport = (groupId) => api.post(`/api/reports/generate/${groupId}`);
export const signReport = (id, remarks) => api.put(`/api/reports/${id}/sign`, { remarks });