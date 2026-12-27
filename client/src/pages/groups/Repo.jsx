import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { connectRepo, getGroup } from '../../api/groups.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Input from '../../components/common/Input.jsx';
import Loading from '../../components/common/Loading.jsx';

function Repo() {
  const { id } = useParams();
  const { user } = useAuth();

  const [group, setGroup] = useState(null);
  const [repoUrl, setRepoUrl] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const apiBase = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setSuccess('');
      setWebhookUrl('');
      setSecret('');
      try {
        const res = await getGroup(id);
        if (!active) return;
        setGroup(res.data);
        setRepoUrl(res.data.repoUrl || '');
        if (res.data.repoUrl) {
          setWebhookUrl(`${apiBase}/api/github/${res.data._id}`);
        }
        if (res.data.githubSecret) {
          setSecret(res.data.githubSecret);
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Could not load repository settings.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [id, apiBase]);

  const isLeader = String(group?.leader?._id || group?.leader) === String(user?._id);

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await connectRepo(id, repoUrl.trim());
      setRepoUrl(res.data.repoUrl);
      setWebhookUrl(res.data.webhookUrl);
      setSecret(res.data.githubSecret);
      setSuccess('Repository connected. Add the webhook details below in GitHub.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not connect repository.');
    } finally {
      setSaving(false);
    }
  }

  async function copyText(label, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      setError('Could not copy to clipboard.');
    }
  }

  if (loading) {
    return <Loading text="Loading repository settings..." />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">GitHub Repository</h2>
        <p className="text-sm text-slate-500 mt-1">
          Link your group repository so commits mentioning task IDs (like TB-1) appear on task cards.
        </p>
      </div>

      <ErrorMessage message={error} />
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <Input
          label="Repository URL"
          type="url"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
          placeholder="https://github.com/username/project-repo"
          disabled={!isLeader}
          required
        />

        {isLeader ? (
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save & generate webhook'}
          </Button>
        ) : (
          <p className="text-xs text-slate-500">
            Only the group leader can update the repository URL.
          </p>
        )}
      </form>

      {(webhookUrl || secret) && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">Webhook Details</h3>

          {webhookUrl && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Payload URL
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={webhookUrl}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800"
                />
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => copyText('url', webhookUrl)}
                >
                  {copied === 'url' ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          )}

          {secret && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Webhook Secret
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={secret}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800"
                />
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => copyText('secret', secret)}
                >
                  {copied === 'secret' ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-sm font-semibold text-slate-800 mb-2">
              How to add this webhook in GitHub
            </h4>
            <ol className="list-decimal pl-5 text-sm text-slate-600 space-y-1">
              <li>
                Open your GitHub repo and go to <strong>Settings → Webhooks → Add webhook</strong>.
              </li>
              <li>
                Paste the <strong>Payload URL</strong>, set Content type to{' '}
                <code className="bg-slate-100 px-1 rounded">application/json</code>, and paste the{' '}
                <strong>Webhook Secret</strong>.
              </li>
              <li>
                Choose <strong>Just the push event</strong>, save the webhook, and include task IDs
                like <code className="bg-slate-100 px-1 rounded">TB-1</code> in commit messages.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}

export default Repo;
