import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import PageTitle from './components/PageTitle.jsx';

import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';

import CustomerDashboard from './pages/customer/CustomerDashboard.jsx';
import NewRequest from './pages/customer/NewRequest.jsx';
import RequestDetail from './pages/customer/RequestDetail.jsx';
import Profile from './pages/customer/Profile.jsx';
import CustomerHelp from './pages/customer/CustomerHelp.jsx';

import JobFeed from './pages/technician/JobFeed.jsx';
import MyJobs from './pages/technician/MyJobs.jsx';
import JobDetail from './pages/technician/JobDetail.jsx';
import TechProfile from './pages/technician/TechProfile.jsx';
import TechHelp from './pages/technician/TechHelp.jsx';

import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import PendingTechs from './pages/admin/PendingTechs.jsx';
import ManageRequests from './pages/admin/ManageRequests.jsx';
import ManageCatalog from './pages/admin/ManageCatalog.jsx';
import Reports from './pages/admin/Reports.jsx';

// Every page in the app. Each role's pages are only reachable by that role.
// To add a page: create it in pages/<role>/, add a <Route> below, and add a
// link in components/Navbar.jsx.
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Public */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Customer */}
        <Route element={<ProtectedRoute roles={['customer']} />}>
          <Route path="/customer" element={<CustomerDashboard />} />
          <Route path="/customer/requests/new" element={<NewRequest />} />
          <Route path="/customer/requests/:id" element={<RequestDetail />} />
          <Route path="/customer/profile" element={<Profile />} />
          <Route path="/customer/help" element={<CustomerHelp />} />
        </Route>

        {/* Technician */}
        <Route element={<ProtectedRoute roles={['technician']} />}>
          <Route
            path="/technician"
            element={
              <PageTitle title="Job feed">
                <JobFeed />
              </PageTitle>
            }
          />
          <Route
            path="/technician/jobs"
            element={
              <PageTitle title="My jobs">
                <MyJobs />
              </PageTitle>
            }
          />
          <Route
            path="/technician/jobs/:id"
            element={
              <PageTitle title="Job details">
                <JobDetail />
              </PageTitle>
            }
          />
          <Route
            path="/technician/profile"
            element={
              <PageTitle title="Profile">
                <TechProfile />
              </PageTitle>
            }
          />
          <Route
            path="/technician/help"
            element={
              <PageTitle title="Help">
                <TechHelp />
              </PageTitle>
            }
          />
        </Route>

        {/* Administrator */}
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/technicians" element={<PendingTechs />} />
          <Route path="/admin/requests" element={<ManageRequests />} />
          <Route path="/admin/catalog" element={<ManageCatalog />} />
          <Route path="/admin/reports" element={<Reports />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
