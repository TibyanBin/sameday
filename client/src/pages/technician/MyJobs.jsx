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
  const [tab, setTab] = useState('Active');

  useEffect(() => {
    api
      .get('/technician/jobs')
      .then(setJobs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const active = jobs.filter((j) => j.Status === 'Claimed');
  const past = jobs.filter((j) => j.Status !== 'Claimed');
  const tabs = { Active: active, Past: past, All: jobs };
  const shown = tabs[tab];

  return (
    <main className="page">
      <h1>My jobs</h1>

      <div className="button-group">
        {Object.keys(tabs).map((name) => (
          <button key={name} className={tab === name ? '' : 'secondary'} onClick={() => setTab(name)}>
            {name} ({tabs[name].length})
          </button>
        ))}
      </div>

      {loading && <p>Loading...</p>}
      {error && <p className="error">{error}</p>}

      {!loading && !error && shown.length === 0 && (
        <p className="muted">
          {tab === 'Past' ? (
            'No past jobs yet.'
          ) : (
            <>
              No active jobs. Check the <Link to="/technician">job feed</Link> for open requests.
            </>
          )}
        </p>
      )}

      <div className="card-list">
        {shown.map((job) => (
          <JobCard key={job.JobID} job={job} />
        ))}
      </div>
    </main>
  );
}
