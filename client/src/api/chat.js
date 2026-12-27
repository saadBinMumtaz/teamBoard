import api from './axios.js';

export const getMe = () => api.get('/api/auth/me');
export const getGroup = (id) => api.get(`/api/groups/${id}`);
export const getFiles = (group) => api.get('/api/files', { params: { group } });
export const getGroupMessages = (groupId) => api.get(`/api/chat/group/${groupId}`);
export const sendGroupMessage = (groupId, data) => api.post(`/api/chat/group/${groupId}`, data);
export const getDirectMessages = (groupId, userId) => api.get(`/api/chat/direct/${groupId}/${userId}`);
export const sendDirectMessage = (groupId, userId, data) => api.post(`/api/chat/direct/${groupId}/${userId}`, data);
export const deleteMessage = (messageId) => api.delete(`/api/chat/${messageId}`);
export const getUnread = () => api.get('/api/chat/unread');
export const markRead = (groupId) => api.post(`/api/chat/read/${groupId}`);