import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

const STATUS_ORDER = ['En route', 'In progress', 'Completed'];

function StatusForm({ job, onPosted }) {
  const latest = job.updates.length ? job.updates[job.updates.length - 1].UpdateStatus : null;
  const latestIndex = STATUS_ORDER.indexOf(latest);
  // Only allow moving forward. In progress can be repeated to add more notes.
  const options = STATUS_ORDER.filter((s, i) => i > latestIndex || (i === latestIndex && s === 'In progress'));

  const [status, setStatus] = useState(options[0]);
  const [note, setNote] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (status === 'Completed' && !job.FaultSide) {
      setError('Record the fault side before completing the job.');
      return;
    }
    if (
      status === 'Completed' &&
      !window.confirm(`Mark this job as completed and charge $${Number(price).toFixed(2)}? This cannot be undone.`)
    )
      return;
    setError('');
    setSaving(true);
    try {
      await api.post(`/technician/jobs/${job.JobID}/status`, {
        status,
        note,
        price: status === 'Completed' ? price : undefined,
      });
      setNote('');
      onPosted();
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <h3>Post an update</h3>
      <div className="row">
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
        </label>
      </div>
      {status === 'Completed' && (
        <label>
          Amount to charge ($)
          <input
            type="number"
            min="0"
            max="999999.99"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={saving}>
        {saving ? 'Posting...' : 'Post update'}
      </button>
    </form>
  );
}

function FaultSide({ job, onSaved }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function choose(side) {
    setError('');
    setSaving(true);
    try {
      await api.patch(`/technician/jobs/${job.JobID}/fault-side`, { faultSide: side });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  if (job.Status !== 'Claimed') {
    return <p>Fault side: {job.FaultSide || <span className="muted">Not recorded</span>}</p>;
  }

  return (
    <div>
      <p>Fault side: {job.FaultSide || <span className="muted">Not recorded yet (needed before completing)</span>}</p>
      <div className="button-group">
        {['Customer', 'Provider'].map((side) => (
          <button
            key={side}
            type="button"
            className={job.FaultSide === side ? '' : 'secondary'}
            disabled={saving || job.FaultSide === side}
            onClick={() => choose(side)}
          >
            {side} side
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

export default function JobDetail() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');

  function loadJob() {
    api
      .get(`/technician/jobs/${id}`)
      .then(setJob)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadJob();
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
      {job.Status === 'Cancelled' && (
        <p className="muted">
          {job.cancelledByAdmin
            ? 'A SameDay administrator cancelled this request. No further work is needed.'
            : 'The customer cancelled this request. No further work is needed.'}
        </p>
      )}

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
          <FaultSide job={job} onSaved={loadJob} />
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
          <p>
            Phone:{' '}
            {job.Phones ? (
              job.Phones.split(', ').map((phone, i) => (
                <span key={phone}>
                  {i > 0 && ', '}
                  <a href={`tel:${phone}`}>{phone}</a>
                </span>
              ))
            ) : (
              <span className="muted">None on file</span>
            )}
          </p>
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
        {job.Status === 'Claimed' && <StatusForm key={job.updates.length} job={job} onPosted={loadJob} />}
      </section>

      {job.Status === 'Completed' && job.Price !== null && (
        <section className="card">
          <h2>Payment</h2>
          <p>Charged: ${job.Price}</p>
          {job.PaidAt ? (
            <p>
              Paid by {job.PaymentMethod} on {formatDate(job.PaidAt)}
            </p>
          ) : (
            <p className="muted">Waiting for the customer to pay.</p>
          )}
        </section>
      )}
    </main>
  );
}
