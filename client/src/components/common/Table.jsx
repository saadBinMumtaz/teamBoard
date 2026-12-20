function Table({ columns = [], data = [], rows, emptyText = 'No records found.' }) {
  const items = rows || data;

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((col, idx) => (
              <th
                key={col.key || idx}
                className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                {typeof col === 'string' ? col : col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length || 1}
                className="px-4 py-6 text-center text-slate-500"
              >
                {emptyText}
              </td>
            </tr>
          ) : (
            items.map((row, rowIdx) => (
              <tr key={row._id || row.id || rowIdx} className="hover:bg-slate-50">
                {columns.map((col, colIdx) => (
                  <td key={col.key || colIdx} className="px-4 py-3 text-slate-700">
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default Table;
