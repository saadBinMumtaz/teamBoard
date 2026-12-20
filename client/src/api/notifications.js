import api from './axios.js';

export function getNotifications() {
  return api.get('/api/notifications');
}

export function markNotificationRead(id) {
  return api.put(`/api/notifications/${id}/read`);
}

export function markAllNotificationsRead() {
  return api.put('/api/notifications/read-all');
}
