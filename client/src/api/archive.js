import api from './axios.js';

export function getArchive(params = {}) {
  return api.get('/api/archive', { params });
}
