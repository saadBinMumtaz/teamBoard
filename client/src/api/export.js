import api from './axios.js';

async function download(url, params, filename) {
  const res = await api.get(url, { params, responseType: 'blob' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(res.data);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export const exportGroupPdf = (groupId) => download(`/api/export/group/${groupId}`, {}, 'group-report.pdf');
export const exportDepartment = (session, type) =>
  download('/api/export/department', { session, type }, `department-report.${type}`);