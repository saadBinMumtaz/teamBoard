import api from './axios.js';

export function getMilestones(sessionId) {
  const query = sessionId ? `?session=${encodeURIComponent(sessionId)}` : '';
  return api.get(`/api/milestones${query}`);
}

export function createMilestone(data) {
  return api.post('/api/milestones', data);
}

export function updateMilestone(id, data) {
  return api.put(`/api/milestones/${id}`, data);
}

export function deleteMilestone(id) {
  return api.delete(`/api/milestones/${id}`);
}
