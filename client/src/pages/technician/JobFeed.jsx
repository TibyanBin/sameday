import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';

function formatDate(value) {
  if (!value) return 'Any time';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export default function JobFeed() {
  const [requests, setRequests] = useState([]);
  const [tech, setTech] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/technician'), api.get('/technician/feed')])
      .then(([me, feed]) => {
        setTech(me);
        setRequests(feed);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  let emptyMessage = 'No open requests match your zones and skills right now.';
  if (tech && tech.VerificationStatus !== 'Verified') {
    emptyMessage = 'Your account has to be verified before you can see jobs.';
  } else if (tech && !tech.IsAvailable) {
    emptyMessage = 'You are off shift. Go on shift from your profile to see jobs.';
  }

  return (
    <main className="page">
      <h1>Job feed</h1>
      <p className="muted">Open requests in your zones that match your skills.</p>

      {loading && <p>Loading...</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !error && requests.length === 0 && <p className="muted">{emptyMessage}</p>}

      <div className="card-list">
        {requests.map((r) => (
          <div key={r.RequestID} className="card">
            <div className="card-header">
              <strong>
                #{r.RequestID} {r.Category}
              </strong>
              <StatusBadge status={r.Priority} />
            </div>
            <p>{r.Description}</p>
            <p className="muted">
              {r.City}, {r.ZoneCode} · Preferred: {formatDate(r.PreferredTime)} · Usually {r.TypicalSide.toLowerCase()}{' '}
              side
            </p>
            <p className="muted">Posted {formatDate(r.CreatedAt)}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
