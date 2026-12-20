import api from './axios.js';

export function getAnnouncements() {
  return api.get('/api/announcements');
}

export function createAnnouncement(data) {
  return api.post('/api/announcements', data);
}

export function getAllGroups() {
  return api.get('/api/groups');
}
