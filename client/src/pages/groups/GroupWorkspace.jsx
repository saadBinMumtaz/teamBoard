import { Outlet } from 'react-router-dom';

// Zunaira builds the tabs in commit 26.
function GroupWorkspace() {
  return (
    <div className="p-4">
      <h1 className="text-xl font-bold">GroupWorkspace page</h1>
      <Outlet />
    </div>
  );
}

export default GroupWorkspace;
