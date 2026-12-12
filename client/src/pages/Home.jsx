import { Link, Navigate } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext.jsx';

// Public landing page. Logged-in users go straight to their own home page.
export default function Home() {
  const { user, loading } = useAuth();

  if (loading) return <p className="page">Loading...</p>;
  if (user) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;

  return (
    <main className="page">
      <section className="hero">
        <h1>Why wait days? Get it fixed SameDay.</h1>
        <p className="muted lead">
          Report a home internet, TV or landline problem in a few clicks. Verified technicians in your area with the
          right skills are notified right away, and the first one available takes the job.
        </p>
        <div className="actions">
          <Link to="/register" className="button">
            Get started
          </Link>
          <Link to="/login" className="button secondary">
            Log in
          </Link>
        </div>
      </section>

      <section className="steps">
        <div>
          <h3>1. Report it</h3>
          <p className="muted">Pick the problem, your address and a time that works.</p>
        </div>
        <div>
          <h3>2. Get matched</h3>
          <p className="muted">Verified technicians in your zone with the right skills are alerted.</p>
        </div>
        <div>
          <h3>3. Get it fixed</h3>
          <p className="muted">Follow the job live, then record payment and leave a review.</p>
        </div>
      </section>
    </main>
  );
}
