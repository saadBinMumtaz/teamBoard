import api from './axios.js';

export const listGroups = (mine = false) => api.get('/api/groups' + (mine ? '/mine' : ''));
export const getGroup = id => api.get('/api/groups/' + id);
export const createGroup = data => api.post('/api/groups', data);
export const joinGroup = code => api.post('/api/groups/join', { code });
export const connectRepo = (id, repoUrl) => api.put('/api/groups/' + id + '/repo', { repoUrl });