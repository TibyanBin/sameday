import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext.jsx';

// Wrap routes that need a login, optionally limited to certain roles:
//
//   <Route element={<ProtectedRoute roles={['technician']} />}>
//     <Route path="/technician" element={<JobFeed />} />
//   </Route>
//
// Logged out          -> sent to /login (and back here after logging in)
// Logged in, wrong role -> sent to their own home page
export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="page">Loading...</p>;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;
  }

  return <Outlet />;
}
