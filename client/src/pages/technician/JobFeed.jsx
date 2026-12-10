import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

export default function JobFeed() {
  const [requests, setRequests] = useState([]);
  const [tech, setTech] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [claimed, setClaimed] = useState(null);
  const [claimingId, setClaimingId] = useState(null);

  function loadFeed() {
    return Promise.all([api.get('/technician'), api.get('/technician/feed')])
      .then(([me, feed]) => {
        setTech(me);
        setRequests(feed);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadFeed();
  }, []);

  async function handleClaim(requestId) {
    if (!window.confirm(`Claim request #${requestId}? You will be responsible for completing it.`)) return;
    setError('');
    setClaimed(null);
    setClaimingId(requestId);
    try {
      const job = await api.post(`/technician/requests/${requestId}/claim`);
      setClaimed({ requestId, jobId: job.JobID });
    } catch (err) {
      setError(err.message);
    }
    setClaimingId(null);
    loadFeed();
  }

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
      {claimed && (
        <p className="success">
          You claimed request #{claimed.requestId}. <Link to={`/technician/jobs/${claimed.jobId}`}>View the job</Link>
        </p>
      )}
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
            <button onClick={() => handleClaim(r.RequestID)} disabled={claimingId !== null}>
              {claimingId === r.RequestID ? 'Claiming...' : 'Claim job'}
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
