import { NavLink } from 'react-router-dom';
import menu from '../../config/menu.js';
import { useAuth } from '../../context/AuthContext.jsx';

function Sidebar({ open = false, onClose }) {
  const { user } = useAuth();
  const items = menu[user?.role] || [];

  const content = (
    <aside className="w-60 shrink-0 bg-slate-900 text-slate-100 flex flex-col min-h-screen">
      <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <span className="text-lg font-bold tracking-tight text-white">TeamBoard</span>
          <p className="text-xs text-slate-400 capitalize mt-0.5">{user?.role || ''}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="md:hidden text-slate-400 hover:text-white text-xl leading-none px-1"
            aria-label="Close menu"
          >
            ×
          </button>
        )}
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/evaluations'}
            onClick={onClose}
            className={({ isActive }) =>
              `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );

  return (
    <>
      <div className="hidden md:flex">{content}</div>
      {open && (
        <div
          className="fixed inset-0 z-40 flex md:hidden bg-slate-900/50"
          onClick={(e) => {
            if (e.target === e.currentTarget && onClose) onClose();
          }}
        >
          {content}
        </div>
      )}
    </>
  );
}

export default Sidebar;
