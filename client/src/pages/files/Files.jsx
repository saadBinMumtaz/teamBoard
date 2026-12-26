import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getFiles, uploadFile, downloadFile } from '../../api/files.js';

function sizeText(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Files() {
  const { id } = useParams();
  const [files, setFiles] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const res = await getFiles(id);
      setFiles(res.data);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load files');
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  async function upload(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!chosen) return setError('Please choose a file');
    const data = new FormData();
    data.append('group', id);
    data.append('file', chosen);
    setBusy(true);
    try {
      await uploadFile(data);
      setChosen(null);
      e.target.reset();
      setInfo('File uploaded');
      load();
    } catch (err) {
      setError(err?.response?.data?.message || 'Upload failed');
    }
    setBusy(false);
  }

  async function download(file) {
    setError('');
    try {
      const res = await downloadFile(file._id);
      const url = window.URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError('Could not download this file');
    }
  }

  // Group the versions by file name. The newest version comes first.
  const byName = {};
  files.forEach((file) => {
    byName[file.name] = [...(byName[file.name] || []), file];
  });
  const groups = Object.values(byName).map((list) => [...list].sort((a, b) => b.version - a.version));

  function row(file, older) {
    return (
      <tr key={file._id} className={older ? 'bg-gray-50 text-gray-600' : ''}>
        <td className="px-3 py-2">{older ? `\u21B3 ${file.name}` : file.name}</td>
        <td className="px-3 py-2">v{file.version}</td>
        <td className="px-3 py-2">{file.uploadedBy?.name || ''}</td>
        <td className="px-3 py-2">{new Date(file.createdAt).toLocaleDateString()}</td>
        <td className="px-3 py-2">{sizeText(file.size)}</td>
        <td className="px-3 py-2">
          <button onClick={() => download(file)} className="rounded bg-blue-600 px-3 py-1 text-xs text-white">
            Download
          </button>
        </td>
      </tr>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <h1 className="text-2xl font-semibold">Files</h1>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {info && <p className="rounded bg-green-50 p-3 text-sm text-green-700">{info}</p>}

      <form onSubmit={upload} className="flex flex-wrap items-center gap-3 rounded border border-gray-200 bg-white p-4">
        <input
          type="file"
          accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.zip"
          onChange={(e) => setChosen(e.target.files[0] || null)}
          className="text-sm"
        />
        <button type="submit" disabled={busy} className="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:bg-gray-400">
          {busy ? 'Uploading...' : 'Upload'}
        </button>
        <span className="text-xs text-gray-500">pdf, docx, pptx, png, jpg or zip, up to 20 MB</span>
      </form>

      <div className="overflow-x-auto rounded border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-xs uppercase text-gray-600">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Version</th>
              <th className="px-3 py-2">Uploaded by</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Size</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 && (
              <tr>
                <td colSpan="6" className="px-3 py-4 text-gray-500">No files yet.</td>
              </tr>
            )}
            {groups.map((list) => list.map((file, index) => row(file, index > 0)))}
          </tbody>
        </table>
      </div>
    </div>
  );
}