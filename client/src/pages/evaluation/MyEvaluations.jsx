import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMine } from '../../api/evaluations.js';

export default function MyEvaluations() {
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    getMine()
      .then(setRows)
      .catch((err) => setMessage(err.response?.data?.message || 'Something went wrong'));
  }, []);

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="text-xl font-semibold mb-3">My evaluations</h1>
      {message && <p className="text-sm text-red-600">{message}</p>}
      {rows.length === 0 && !message && <p className="text-sm text-gray-600">No groups assigned to you yet.</p>}
      <div className="space-y-2">
        {rows.map((row, i) => (
          <Link
            key={i}
            to={`/evaluations/${row.evaluation._id}/groups/${row.group._id}`}
            className="block border rounded p-3 hover:bg-gray-50"
          >
            <div className="flex justify-between">
              <span className="font-medium">{row.group.name}</span>
              <span className="text-sm">{row.state}</span>
            </div>
            <p className="text-sm text-gray-600">
              {row.evaluation.name} ({row.evaluation.type}) {row.date ? new Date(row.date).toLocaleDateString() : ''} {row.time} {row.room}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
