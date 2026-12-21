import { useEffect, useState } from 'react';
import { getArchive } from '../../api/archive.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';

const emptyFilters = {
  q: '',
  year: '',
  tech: '',
  supervisor: '',
};

function Archive() {
  const { user } = useAuth();
  const isStaff = user?.role === 'admin' || user?.role === 'coordinator';

  const [projects, setProjects] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadArchive(activeFilters = filters) {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (activeFilters.q.trim()) params.q = activeFilters.q.trim();
      if (activeFilters.year.trim()) params.year = activeFilters.year.trim();
      if (activeFilters.tech.trim()) params.tech = activeFilters.tech.trim();
      if (activeFilters.supervisor.trim()) {
        params.supervisor = activeFilters.supervisor.trim();
      }

      const res = await getArchive(params);
      setProjects(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load archive.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadArchive(emptyFilters);
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  }

  function handleSearch(e) {
    e.preventDefault();
    loadArchive(filters);
  }

  function handleReset() {
    setFilters(emptyFilters);
    loadArchive(emptyFilters);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Project Archive</h1>
        <p className="text-sm text-slate-500 mt-1">
          Browse completed final year projects from closed sessions.
        </p>
      </div>

      <ErrorMessage message={error} />

      <form
        onSubmit={handleSearch}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Input
            label="Search keyword"
            name="q"
            value={filters.q}
            onChange={handleChange}
            placeholder="Title or description..."
          />
          <Input
            label="Year"
            name="year"
            value={filters.year}
            onChange={handleChange}
            placeholder="2026"
          />
          <Input
            label="Technology"
            name="tech"
            value={filters.tech}
            onChange={handleChange}
            placeholder="React, Node, AI..."
          />
          <Input
            label="Supervisor"
            name="supervisor"
            value={filters.supervisor}
            onChange={handleChange}
            placeholder="Supervisor name"
          />
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit">Search</Button>
          <Button variant="secondary" onClick={handleReset}>
            Clear
          </Button>
        </div>
      </form>

      {loading ? (
        <Loading text="Loading archived projects..." />
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No archived projects found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((item) => (
            <div
              key={item._id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                {item.year && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {item.year}
                  </span>
                )}
              </div>

              {item.description && (
                <p className="text-sm text-slate-600">{item.description}</p>
              )}

              {item.tech && (
                <p className="text-xs text-blue-700 font-medium">Tech: {item.tech}</p>
              )}

              {isStaff && (
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  <div>Group: {item.name}</div>
                  {item.session?.name && <div>Session: {item.session.name}</div>}
                  <div>Supervisor: {item.supervisor?.name || 'Unassigned'}</div>
                  {item.members?.length > 0 && (
                    <div>
                      Members: {item.members.map((m) => m.name).join(', ')}
                    </div>
                  )}
                  {item.repoUrl && (
                    <div>
                      Repo:{' '}
                      <a
                        href={item.repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        {item.repoUrl}
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Archive;
