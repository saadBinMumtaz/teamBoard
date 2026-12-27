import api from './axios.js';

export const getFiles = (group) => api.get('/api/files', { params: { group } });
export const uploadFile = (formData) =>
  api.post('/api/files', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const downloadFile = (fileId) =>
  api.get(`/api/files/${fileId}/download`, { responseType: 'blob' });
