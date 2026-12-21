import api from './axios.js';

export function getSessions() {
  return api.get('/api/sessions');
}

export function createSession(data) {
  return api.post('/api/sessions', data);
}

export function updateSession(id, data) {
  return api.put(`/api/sessions/${id}`, data);
}

export function getSettings() {
  return api.get('/api/settings');
}

export function updateSettings(data) {
  return api.put('/api/settings', data);
}

export function getCoordinators() {
  return api.get('/api/users?role=coordinator');
}

export function closeSession(id, confirm = false) {
  return api.post(`/api/sessions/${id}/close`, { confirm });
}

export function reopenSession(id) {
  return api.post(`/api/sessions/${id}/reopen`);
}
