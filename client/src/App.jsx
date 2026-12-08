import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';

// TEMPORARY landing page for each role, used to test login.
// The next setup step replaces these with the real pages and a navbar.
function RoleHome() {
  const { user, logout } = useAuth();
  return (
    <main className="page">
      <h1>
        Welcome, {user.firstName} {user.lastName}
      </h1>
      <p>
        Logged in as <strong>{user.role}</strong> ({user.email})
        {user.verificationStatus && <> · verification: <strong>{user.verificationStatus}</strong></>}
      </p>
      <button onClick={logout}>Log out</button>
    </main>
  );
}

// "/" sends logged-in users to their home page and everyone else to login.
function Root() {
  const { user, loading } = useAuth();
  if (loading) return <p className="page">Loading...</p>;
  return <Navigate to={user ? HOME_BY_ROLE[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Root />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute roles={['customer']} />}>
        <Route path="/customer" element={<RoleHome />} />
      </Route>
      <Route element={<ProtectedRoute roles={['technician']} />}>
        <Route path="/technician" element={<RoleHome />} />
      </Route>
      <Route element={<ProtectedRoute roles={['admin']} />}>
        <Route path="/admin" element={<RoleHome />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
