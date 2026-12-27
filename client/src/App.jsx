import { Navigate, Route, Routes } from 'react-router-dom';
import { getHomePath, useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/layout/Layout.jsx';
import Login from './pages/auth/Login.jsx';
import Register from './pages/auth/Register.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx';
import Users from './pages/admin/Users.jsx';
import Sessions from './pages/admin/Sessions.jsx';
import Settings from './pages/admin/Settings.jsx';
import Milestones from './pages/admin/Milestones.jsx';
import AuditLog from './pages/admin/AuditLog.jsx';
import Announcements from './pages/announcements/Announcements.jsx';
import Notifications from './pages/notifications/Notifications.jsx';
import Archive from './pages/archive/Archive.jsx';
import MyGroups from './pages/groups/MyGroups.jsx';
import CreateGroup from './pages/groups/CreateGroup.jsx';
import JoinGroup from './pages/groups/JoinGroup.jsx';
import GroupWorkspace from './pages/groups/GroupWorkspace.jsx';
import Members from './pages/groups/Members.jsx';
import Repo from './pages/groups/Repo.jsx';
import CoordinatorGroups from './pages/groups/CoordinatorGroups.jsx';
import Board from './pages/board/Board.jsx';
import Proposal from './pages/proposals/Proposal.jsx';
import ChooseSupervisor from './pages/requests/ChooseSupervisor.jsx';
import Inbox from './pages/requests/Inbox.jsx';
import Chat from './pages/chat/Chat.jsx';
import Files from './pages/files/Files.jsx';
import Meetings from './pages/meetings/Meetings.jsx';
import Timeline from './pages/milestones/Timeline.jsx';
import GroupDashboard from './pages/dashboard/GroupDashboard.jsx';
import PersonalView from './pages/dashboard/PersonalView.jsx';
import SupervisorDashboard from './pages/dashboard/SupervisorDashboard.jsx';
import DepartmentDashboard from './pages/dashboard/DepartmentDashboard.jsx';
import WeeklyReports from './pages/reports/WeeklyReports.jsx';
import Evaluations from './pages/evaluation/Evaluations.jsx';
import MyEvaluations from './pages/evaluation/MyEvaluations.jsx';
import MarkForm from './pages/evaluation/MarkForm.jsx';
import MarksSheet from './pages/evaluation/MarksSheet.jsx';

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={getHomePath(user?.role)} replace />;
}

function RoleRoute({ roles, children }) {
  return <ProtectedRoute roles={roles}>{children}</ProtectedRoute>;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot" element={<ForgotPassword />} />
      <Route path="/reset/:token" element={<ResetPassword />} />

      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<HomeRedirect />} />

        <Route path="/admin/users" element={<RoleRoute roles={['admin']}><Users /></RoleRoute>} />
        <Route path="/admin/sessions" element={<RoleRoute roles={['admin', 'coordinator']}><Sessions /></RoleRoute>} />
        <Route path="/admin/settings" element={<RoleRoute roles={['admin']}><Settings /></RoleRoute>} />
        <Route path="/admin/milestones" element={<RoleRoute roles={['admin', 'coordinator']}><Milestones /></RoleRoute>} />
        <Route path="/admin/audit" element={<RoleRoute roles={['admin']}><AuditLog /></RoleRoute>} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/archive" element={<Archive />} />

        <Route path="/groups" element={<MyGroups />} />
        <Route path="/groups/new" element={<RoleRoute roles={['student']}><CreateGroup /></RoleRoute>} />
        <Route path="/groups/join" element={<RoleRoute roles={['student']}><JoinGroup /></RoleRoute>} />
        <Route path="/groups/:id" element={<GroupWorkspace />}>
          <Route index element={<Navigate to="board" replace />} />
          <Route path="board" element={<Board />} />
          <Route path="proposal" element={<Proposal />} />
          <Route path="members" element={<Members />} />
          <Route path="repo" element={<Repo />} />
          <Route path="request-supervisor" element={<RoleRoute roles={['student']}><ChooseSupervisor /></RoleRoute>} />
          <Route path="chat" element={<Chat />} />
          <Route path="files" element={<Files />} />
          <Route path="meetings" element={<Meetings />} />
          <Route path="milestones" element={<Timeline />} />
          <Route path="dashboard" element={<GroupDashboard />} />
          <Route path="dashboard/me" element={<RoleRoute roles={['student', 'supervisor']}><PersonalView /></RoleRoute>} />
          <Route path="reports" element={<WeeklyReports />} />
          <Route path="*" element={<Navigate to="board" replace />} />
        </Route>
        <Route path="/requests" element={<RoleRoute roles={['supervisor']}><Inbox /></RoleRoute>} />
        <Route path="/coordinator/groups" element={<RoleRoute roles={['admin', 'coordinator']}><CoordinatorGroups /></RoleRoute>} />

        <Route path="/dashboard/supervisor" element={<RoleRoute roles={['supervisor']}><SupervisorDashboard /></RoleRoute>} />
        <Route path="/dashboard/department" element={<RoleRoute roles={['admin', 'coordinator']}><DepartmentDashboard /></RoleRoute>} />

        <Route path="/evaluations" element={<RoleRoute roles={['admin', 'coordinator']}><Evaluations /></RoleRoute>} />
        <Route path="/evaluations/mine" element={<RoleRoute roles={['supervisor', 'coordinator', 'admin']}><MyEvaluations /></RoleRoute>} />
        <Route path="/evaluations/:id/groups/:groupId" element={<RoleRoute roles={['supervisor', 'coordinator', 'admin']}><MarkForm /></RoleRoute>} />
        <Route path="/evaluations/:id/sheet" element={<RoleRoute roles={['admin', 'coordinator']}><MarksSheet /></RoleRoute>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
