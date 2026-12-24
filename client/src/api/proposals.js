import api from './axios.js';

export const listProposals = group => api.get('/api/proposals', { params: { group } });
export const submitProposal = data => api.post('/api/proposals', data);
export const reviewProposal = (id, status, feedback) => api.put('/api/proposals/' + id + '/review', { status, feedback });
export const approveProposal = id => api.put('/api/proposals/' + id + '/approve');