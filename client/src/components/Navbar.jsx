import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext.jsx';

// Links shown for each role. Add a page here when you add its route in App.jsx.
const LINKS = {
  customer: [
    { to: '/customer', label: 'My requests', end: true },
    { to: '/customer/requests/new', label: 'Report a problem' },
    { to: '/customer/profile', label: 'Profile' },
    { to: '/customer/help', label: 'Help' },
  ],
  technician: [
    { to: '/technician', label: 'Job feed', end: true },
    { to: '/technician/jobs', label: 'My jobs' },
    { to: '/technician/profile', label: 'Profile' },
    { to: '/technician/help', label: 'Help' },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', end: true },
    { to: '/admin/technicians', label: 'Technicians' },
    { to: '/admin/requests', label: 'Requests' },
    { to: '/admin/catalog', label: 'Catalog' },
    { to: '/admin/reports', label: 'Reports' },
  ],
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={user ? HOME_BY_ROLE[user.role] : '/'} className="brand">
          <span className="brand-mark" />
          SameDay
        </Link>

        {user && (
          <nav className="nav-links">
            {LINKS[user.role].map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        )}

        <div className="nav-user">
          {user ? (
            <>
              <span className="muted">
                {user.firstName}
                <span className="role-chip">{user.role}</span>
              </span>
              <button className="secondary" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <NavLink to="/register">Sign up</NavLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
