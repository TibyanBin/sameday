import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

function JobCard({ job }) {
  // For an active job show how far along it is, otherwise the final status
  const status = job.Status === 'Claimed' ? job.LatestUpdate || 'Claimed' : job.Status;

  return (
    <Link to={`/technician/jobs/${job.JobID}`} className="card card-link">
      <div className="card-header">
        <strong>
          #{job.RequestID} {job.Category}
        </strong>
        <StatusBadge status={status} />
      </div>
      <p className="muted">
        {job.CustomerName} · {job.City}, {job.ZoneCode} · Preferred: {formatDate(job.PreferredTime)}
      </p>
      <p className="muted">Accepted {formatDate(job.AcceptedAt)}</p>
    </Link>
  );
}

export default function MyJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/technician/jobs')
      .then(setJobs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const active = jobs.filter((j) => j.Status === 'Claimed');
  const past = jobs.filter((j) => j.Status !== 'Claimed');

  return (
    <main className="page">
      <h1>My jobs</h1>

      {loading && <p>Loading...</p>}
      {error && <p className="error">{error}</p>}

      {!loading && !error && (
        <>
          <h2>Active</h2>
          {active.length === 0 ? (
            <p className="muted">
              No active jobs. Check the <Link to="/technician">job feed</Link> for open requests.
            </p>
          ) : (
            <div className="card-list">
              {active.map((job) => (
                <JobCard key={job.JobID} job={job} />
              ))}
            </div>
          )}

          <h2>Past</h2>
          {past.length === 0 ? (
            <p className="muted">No past jobs yet.</p>
          ) : (
            <div className="card-list">
              {past.map((job) => (
                <JobCard key={job.JobID} job={job} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
