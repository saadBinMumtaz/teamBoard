import { NavLink } from 'react-router-dom';
import menu from '../../config/menu.js';
import { useAuth } from '../../context/AuthContext.jsx';

function Sidebar() {
  const { user } = useAuth();
  const items = menu[user?.role] || [];

  return (
    <aside className="w-60 shrink-0 bg-slate-900 text-slate-100 flex flex-col min-h-screen">
      <div className="px-5 py-4 border-b border-slate-800">
        <span className="text-lg font-bold tracking-tight text-white">TeamBoard</span>
        <p className="text-xs text-slate-400 capitalize mt-0.5">{user?.role || ''}</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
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
}

export default Sidebar;
