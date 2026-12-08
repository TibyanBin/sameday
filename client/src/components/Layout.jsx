import { Outlet } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

// Wraps every page: navbar on top, the current page below.
// Technicians who are not yet verified see a notice on every page.
export default function Layout() {
  const { user } = useAuth();
  const status = user?.role === 'technician' ? user.verificationStatus : null;

  return (
    <>
      <Navbar />
      {status === 'Pending' && (
        <div className="notice">
          Your account is waiting for administrator approval. You can't see or claim jobs until you're verified.
        </div>
      )}
      {status === 'Rejected' && (
        <div className="notice error-notice">
          Your registration was not approved. Check your profile for the administrator's note.
        </div>
      )}
      <Outlet />
    </>
  );
}
