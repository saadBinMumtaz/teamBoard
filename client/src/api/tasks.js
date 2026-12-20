import api from './axios.js';

export const listTasks = group => api.get('/api/tasks', { params: { group } });
export const createTask = data => api.post('/api/tasks', data);
export const moveTask = (id, status) => api.put('/api/tasks/' + id + '/move', { status });
export const updateTask = (id, data) => api.put('/api/tasks/' + id, data);