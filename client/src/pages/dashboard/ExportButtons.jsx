import { useState } from 'react';
import { exportDepartment, exportGroupPdf } from '../../api/export.js';

const button =
  'border border-slate-300 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition';

// Use <ExportButtons groupId={id} /> or <ExportButtons session={sessionId} />
export default function ExportButtons({ groupId, session }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async (job) => {
    setMessage('');
    setBusy(true);
    try {
      await job();
    } catch {
      setMessage('Export failed or you are not allowed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2 items-center">
      {groupId && (
        <button
          type="button"
          disabled={busy}
          className={button}
          onClick={() => run(() => exportGroupPdf(groupId))}
        >
          {busy ? 'Exporting...' : 'Export PDF'}
        </button>
      )}
      {session && (
        <>
          <button
            type="button"
            disabled={busy}
            className={button}
            onClick={() => run(() => exportDepartment(session, 'xlsx'))}
          >
            {busy ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            type="button"
            disabled={busy}
            className={button}
            onClick={() => run(() => exportDepartment(session, 'pdf'))}
          >
            {busy ? 'Exporting...' : 'Export PDF'}
          </button>
        </>
      )}
      {message && <span className="text-sm text-red-600">{message}</span>}
    </div>
  );
}
