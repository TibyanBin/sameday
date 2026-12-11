import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

function RequestSection({ title, requests, emptyText }) {
  return (
    <>
      <h2>{title}</h2>
      {requests.length === 0 && <p className="muted">{emptyText}</p>}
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
    </>
  );
}

export default function CustomerDashboard() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState('');

  function loadRequests() {
    api
      .get('/customer/requests')
      .then(setRequests)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadRequests();
    // Check for technician updates every 30 seconds
    const timer = setInterval(loadRequests, 30000);
    return () => clearInterval(timer);
  }, []);

  if (error) return <p className="page error">{error}</p>;
  if (!requests) return <p className="page">Loading...</p>;

  const isActive = (r) => r.Status === 'Open' || r.Status === 'Claimed';

  return (
    <main className="page">
      <RequestSection title="Active requests" requests={requests.filter(isActive)} emptyText="No active requests." />
      <RequestSection
        title="Past requests"
        requests={requests.filter((r) => !isActive(r))}
        emptyText="No past requests yet."
      />
    </main>
  );
}