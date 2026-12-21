import api from './axios.js';

export function getAuditLogs(params = {}) {
  return api.get('/api/audit', { params });
}
