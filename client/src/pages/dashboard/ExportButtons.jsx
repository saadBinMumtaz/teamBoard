import { useState } from 'react';
import { exportDepartment, exportGroupPdf } from '../../api/export.js';

const button = 'border rounded px-3 py-1 text-sm hover:bg-gray-50';

// Use <ExportButtons groupId={id} /> or <ExportButtons session={sessionId} />
export default function ExportButtons({ groupId, session }) {
  const [message, setMessage] = useState('');

  const run = async (job) => {
    setMessage('');
    try {
      await job();
    } catch {
      setMessage('Export failed or you are not allowed');
    }
  };

  return (
    <div className="flex gap-2 items-center">
      {groupId && <button className={button} onClick={() => run(() => exportGroupPdf(groupId))}>Export PDF</button>}
      {session && (
        <>
          <button className={button} onClick={() => run(() => exportDepartment(session, 'xlsx'))}>Export Excel</button>
          <button className={button} onClick={() => run(() => exportDepartment(session, 'pdf'))}>Export PDF</button>
        </>
      )}
      {message && <span className="text-sm text-red-600">{message}</span>}
    </div>
  );
}