import api from './axios.js';

export function getUsers(role = '') {
  const query = role ? `?role=${encodeURIComponent(role)}` : '';
  return api.get(`/api/users${query}`);
}

export function createUser(data) {
  return api.post('/api/users', data);
}

export function updateUser(id, data) {
  return api.put(`/api/users/${id}`, data);
}
