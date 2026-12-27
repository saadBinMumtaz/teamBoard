import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/notifications.js';
import Button from '../../components/common/Button.jsx';
import ErrorMessage from '../../components/common/ErrorMessage.jsx';
import Loading from '../../components/common/Loading.jsx';

function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadNotifications() {
    setLoading(true);
    setError('');
    try {
      const res = await getNotifications();
      setItems(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, []);

  async function handleOpen(item) {
    try {
      if (!item.read) {
        await markNotificationRead(item._id);
        setItems((prev) =>
          prev.map((n) => (n._id === item._id ? { ...n, read: true } : n))
        );
        window.dispatchEvent(new Event('notifications:changed'));
      }
      if (item.link) {
        navigate(item.link);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update notification.');
    }
  }

  async function handleMarkAllRead() {
    setError('');
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      window.dispatchEvent(new Event('notifications:changed'));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not mark notifications as read.');
    }
  }

  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500 mt-1">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0}
        >
          Mark all read
        </Button>
      </div>

      <ErrorMessage message={error} />

      {loading ? (
        <Loading text="Loading notifications..." />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No notifications yet.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {items.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => handleOpen(item)}
              className={`w-full text-left px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50 transition ${
                item.read ? 'bg-white' : 'bg-blue-50/50'
              }`}
            >
              <div className="space-y-1">
                <p
                  className={`text-sm ${
                    item.read ? 'text-slate-700' : 'font-medium text-slate-900'
                  }`}
                >
                  {item.text}
                </p>
                <p className="text-xs text-slate-400">
                  {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                </p>
              </div>
              {!item.read && (
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-600" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default Notifications;
