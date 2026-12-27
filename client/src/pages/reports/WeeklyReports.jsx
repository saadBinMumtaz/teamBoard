import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getMe, getReports, generateReport, signReport } from '../../api/reports.js';

function errorText(err, fallback) {
  return err?.response?.data?.message || fallback;
}

function Report({ report, role, reload }) {
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const data = report.data || {};
  const signed = Boolean(report.signedAt);

  async function sign() {
    setError('');
    try {
      await signReport(report._id, remarks);
      await reload();
    } catch (err) {
      setError(errorText(err, 'Could not sign the report'));
    }
  }

  return (
    <div className="space-y-3 rounded border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">Week of {new Date(report.weekStart).toLocaleDateString()}</h2>
        {signed ? (
          <span className="rounded bg-green-100 px-3 py-1 text-xs text-green-700">Signed and locked</span>
        ) : (
          <span className="rounded bg-gray-100 px-3 py-1 text-xs text-gray-600">Not signed</span>
        )}
      </div>
      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        <li>Tasks finished: {data.tasksFinished}</li>
        <li>Tasks started: {data.tasksStarted}</li>
        <li>Tasks overdue: {data.tasksOverdue}</li>
        <li>Commits: {data.commits}</li>
        <li>Meetings: {data.meetings}</li>
        <li>
          Next milestone:{' '}
          {data.nextMilestone ? `${data.nextMilestone.name} (${data.nextMilestone.state})` : 'None'}
        </li>
      </ul>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      {signed && (
        <p className="text-sm">
          <b>Remarks:</b> {report.remarks || 'None'} (signed by {report.signedBy?.name || 'the supervisor'} on{' '}
          {new Date(report.signedAt).toLocaleDateString()})
        </p>
      )}

      {!signed && role === 'supervisor' && (
        <div className="space-y-2">
          <textarea className="w-full rounded border border-gray-300 px-3 py-2 text-sm" rows="2" placeholder="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          <button onClick={sign} className="rounded bg-blue-600 px-4 py-2 text-sm text-white">Sign</button>
        </div>
      )}
    </div>
  );
}

export default function WeeklyReports() {
  const { id } = useParams();
  const [reports, setReports] = useState([]);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');

  async function load() {
    try {
      const res = await getReports(id);
      setReports(res.data);
    } catch (err) {
      setError(errorText(err, 'Could not load the reports'));
    }
  }

  useEffect(() => {
    async function start() {
      try {
        const me = await getMe();
        setRole((me.data.user || me.data).role);
      } catch (err) {
        setError(errorText(err, 'Could not load your account'));
      }
      load();
    }
    start();
  }, [id]);

  async function generate() {
    setError('');
    try {
      await generateReport(id);
      await load();
    } catch (err) {
      setError(errorText(err, 'Could not make the report'));
    }
  }

  const canGenerate = ['supervisor', 'admin', 'coordinator'].includes(role);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Weekly reports</h1>
        {canGenerate && (
          <button onClick={generate} className="rounded bg-blue-600 px-4 py-2 text-sm text-white">Generate report</button>
        )}
      </div>
      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {reports.length === 0 && !error && <p className="text-sm text-gray-500">No reports yet.</p>}
      {reports.map((report) => (
        <Report key={report._id} report={report} role={role} reload={load} />
      ))}
    </div>
  );
}