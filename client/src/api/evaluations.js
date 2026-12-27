import api from './axios.js';

export const createEvaluation = (data) => api.post('/api/evaluations', data).then((r) => r.data);
export const getEvaluations = (session) =>
  api.get('/api/evaluations', { params: { session } }).then((r) => r.data);
export const setPanels = (id, panels) =>
  api.put(`/api/evaluations/${id}/panels`, { panels }).then((r) => r.data);
export const getMine = () => api.get('/api/evaluations/mine').then((r) => r.data);
export const getGroupRecord = (id, groupId) =>
  api.get(`/api/evaluations/${id}/groups/${groupId}`).then((r) => r.data);
export const saveMarks = (id, body) =>
  api.post(`/api/evaluations/${id}/marks`, body).then((r) => r.data);
export const getSheet = (id) => api.get(`/api/evaluations/${id}/sheet`).then((r) => r.data);
export const unlockMarks = (markId, reason) =>
  api.put(`/api/evaluations/marks/${markId}/unlock`, { reason }).then((r) => r.data);