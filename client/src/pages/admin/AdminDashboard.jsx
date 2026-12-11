import {useEffect, useState} from 'react';
import { api } from '../../api/client.js';
import { formatDate } from '../../utils/format.js';
import { Link } from 'react-router-dom';

// Turn one INTERVENES row into a sentence

function describeAction(a) {
  if (a.ActionType === 'Reassign') {
    return `${a.AdminName} reassigned request #${a.RequestID} from ${a.FromTechnician} to ${a.ToTechnician}`;
  }
  return `${a.AdminName} cancelled request #${a.RequestID}`;
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');


  useEffect(() => {
    api.get('/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <main className="page">
        <h1>Dashboard</h1>
        <p className="error">{error}</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="page">
        <p>Loading...</p>
      </main>
    );
  }

  // One entry per tile. "to" makes the tile a link; leave it out for a plain tile.
  const tiles = [
    { label: 'Open requests', value: data.OpenRequests, to: '/admin/requests' },
    { label: 'Active jobs', value: data.ActiveJobs, to: '/admin/requests' },
    { label: 'Completed jobs', value: data.CompletedJobs, to: '/admin/reports' },
    { label: 'Pending technicians', value: data.PendingTechnicians, to: '/admin/technicians' },
    { label: 'Technicians on shift', value: data.TechniciansOnShift, to: '/admin/technicians' },
    { label: 'Customers', value: data.Customers },
    {
      label: 'Average rating',
      value: data.AvgRating ? Number(data.AvgRating).toFixed(2) : '-',
      to: '/admin/reports',
    },
  ];

  return (
    <main className="page">
      <h1>Dashboard</h1>
      <p className="muted">SameDay at a glance.</p>

      {data.PendingTechnicians > 0 && (
        <p className="success">
          {data.PendingTechnicians} technician{data.PendingTechnicians === 1 ? ' is' : 's are'} waiting for
          approval. <Link to="/admin/technicians">Review now</Link>
        </p>
      )}

      <div className="detail-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        {tiles.map((t) => {
          const content = (
            <>
              <strong style={{ fontSize: '2rem' }}>{t.value}</strong>
              <p className="muted">{t.label}</p>
            </>
          );
          return t.to ? (
            <Link key={t.label} to={t.to} className="card card-link">
              {content}
            </Link>
          ) : (
            <div key={t.label} className="card">
              {content}
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>Recent admin actions</h2>
        {data.recentActions.length === 0 ? (
          <p className="muted">No reassignments or cancellations yet.</p>
        ) : (
          <ul className="timeline">
            {data.recentActions.map((a) => (
              <li key={`${a.RequestID}-${a.ActionTime}`}>
                {describeAction(a)}
                <br />
                <span className="muted">{formatDate(a.ActionTime)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
  
}
