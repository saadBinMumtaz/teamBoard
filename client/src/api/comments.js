import api from './axios.js';

export const listComments = task => api.get('/api/comments', { params: { task } });
export const addComment = (task, text) => api.post('/api/comments', { task, text });
export const listActivity = group => api.get('/api/activity', { params: { group } });