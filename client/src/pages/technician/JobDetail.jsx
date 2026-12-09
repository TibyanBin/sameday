import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

export default function JobDetail() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/technician/jobs/${id}`)
      .then(setJob)
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return (
      <main className="page">
        <p className="error">{error}</p>
        <Link to="/technician/jobs">Back to my jobs</Link>
      </main>
    );
  }
  if (!job) return <p className="page">Loading...</p>;

  return (
    <main className="page">
      <Link to="/technician/jobs">&larr; My jobs</Link>
      <div className="card-header">
        <h1>
          #{job.RequestID} {job.Category}
        </h1>
        <StatusBadge status={job.Status} />
      </div>

      <div className="detail-grid">
        <section className="card">
          <h2>Request</h2>
          <p>{job.Description || <span className="muted">No description given.</span>}</p>
          <p>
            Priority: <StatusBadge status={job.Priority} />
          </p>
          <p>Preferred time: {formatDate(job.PreferredTime)}</p>
          <p>Posted: {formatDate(job.CreatedAt)}</p>
          <p>Accepted: {formatDate(job.AcceptedAt)}</p>
          <p>Fault is usually on the {job.TypicalSide.toLowerCase()} side</p>
          <p>Fault side: {job.FaultSide || <span className="muted">Not recorded yet</span>}</p>
          {job.photos.length > 0 && (
            <>
              <h3>Photos</h3>
              <ul>
                {job.photos.map((photo) => (
                  <li key={photo}>{photo}</li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="card">
          <h2>Customer</h2>
          <p>
            <strong>
              {job.FirstName} {job.LastName}
            </strong>
          </p>
          <p>
            {job.Unit && `${job.Unit} - `}
            {job.Street}
            <br />
            {job.City}, {job.Province} {job.PostalCode}
          </p>
          <p>Phone: {job.Phones || <span className="muted">None on file</span>}</p>
          <p>
            Email: <a href={`mailto:${job.Email}`}>{job.Email}</a>
          </p>
        </section>
      </div>

      <section className="card">
        <h2>Status updates</h2>
        {job.updates.length === 0 ? (
          <p className="muted">No updates posted yet.</p>
        ) : (
          <ol className="timeline">
            {job.updates.map((u) => (
              <li key={u.UpdateNo}>
                <StatusBadge status={u.UpdateStatus} /> <span className="muted">{formatDate(u.UpdatedAt)}</span>
                {u.Note && <p>{u.Note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
