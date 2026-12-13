import { Outlet } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

// navbar + page. Unverified techs also get a notice at the top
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
