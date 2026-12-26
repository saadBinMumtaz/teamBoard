import api from './axios.js';

export const getFiles = (group) => api.get('/files', { params: { group } });
export const uploadFile = (formData) =>
  api.post('/files', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const downloadFile = (fileId) => api.get(`/files/${fileId}/download`, { responseType: 'blob' });