import api from './axios.js';

export const listSupervisors = session => api.get('/api/requests/supervisors', { params: { session } });
export const sendRequest = data => api.post('/api/requests', data);
export const getInbox = () => api.get('/api/requests/inbox');
export const acceptRequest = id => api.put('/api/requests/' + id + '/accept');
export const declineRequest = (id, reason) => api.put('/api/requests/' + id + '/decline', { reason });export const myRequests = group => api.get('/api/requests/mine', { params: { group } });
