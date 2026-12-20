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

        <Route path="/admin/users" element={<Users />} />
        <Route path="/admin/sessions" element={<Sessions />} />
        <Route path="/admin/settings" element={<Settings />} />
        <Route path="/admin/milestones" element={<Milestones />} />
        <Route path="/admin/audit" element={<AuditLog />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/archive" element={<Archive />} />

        <Route path="/groups" element={<MyGroups />} />
        <Route path="/groups/new" element={<CreateGroup />} />
        <Route path="/groups/join" element={<JoinGroup />} />
        <Route path="/groups/:id" element={<GroupWorkspace />}>
          <Route path="board" element={<Board />} />
          <Route path="proposal" element={<Proposal />} />
          <Route path="members" element={<Members />} />
          <Route path="repo" element={<Repo />} />
          <Route path="request-supervisor" element={<ChooseSupervisor />} />
          <Route path="chat" element={<Chat />} />
          <Route path="files" element={<Files />} />
          <Route path="meetings" element={<Meetings />} />
          <Route path="milestones" element={<Timeline />} />
          <Route path="dashboard" element={<GroupDashboard />} />
          <Route path="dashboard/me" element={<PersonalView />} />
          <Route path="reports" element={<WeeklyReports />} />
        </Route>
        <Route path="/requests" element={<Inbox />} />
        <Route path="/coordinator/groups" element={<CoordinatorGroups />} />

        <Route path="/dashboard/supervisor" element={<SupervisorDashboard />} />
        <Route path="/dashboard/department" element={<DepartmentDashboard />} />

        <Route path="/evaluations" element={<Evaluations />} />
        <Route path="/evaluations/mine" element={<MyEvaluations />} />
        <Route path="/evaluations/:id/groups/:groupId" element={<MarkForm />} />
        <Route path="/evaluations/:id/sheet" element={<MarksSheet />} />
      </Route>
    </Routes>
  );
}

export default App;
