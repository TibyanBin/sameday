import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

export default function CustomerDashboard() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/customer/requests')
      .then(setRequests)
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="page error">{error}</p>;
  if (!requests) return <p className="page">Loading...</p>;

  return (
    <main className="page">
      <h1>My requests</h1>
      {requests.length === 0 && (
        <p>
          No requests yet. <Link to="/customer/requests/new">Report a problem</Link>
        </p>
      )}
      <div className="card-list">
        {requests.map((r) => (
          <Link key={r.RequestID} to={`/customer/requests/${r.RequestID}`} className="card card-link">
            <div className="card-header">
              <h2>
                #{r.RequestID} {r.Category}
              </h2>
              <StatusBadge status={r.Status} />
            </div>
            <p>
              {r.Street}, {r.City}
            </p>
            <p className="muted">Submitted {formatDate(r.CreatedAt)}</p>
            {r.Technician && (
              <p>
                Technician: {r.Technician}
                {r.Status === 'Claimed' && r.LatestUpdate && ` · ${r.LatestUpdate}`}
              </p>
            )}
          </Link>
        ))}
      </div>
    </main>
  );
}