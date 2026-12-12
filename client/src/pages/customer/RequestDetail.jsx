import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

function PaymentForm({ id, price, onSaved }) {
  const [method, setMethod] = useState('Credit card');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post(`/customer/requests/${id}/payment`, { method });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <p>
        Amount due: <strong>${price}</strong>
      </p>
      <div className="row">
        <label>
          Method
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option>Credit card</option>
            <option>Debit</option>
            <option>Cash</option>
            <option>E-transfer</option>
          </select>
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <button type="submit">Record payment</button>
    </form>
  );
}

function ReviewForm({ id, onSaved }) {
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await api.post(`/customer/requests/${id}/review`, { rating, comment });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <label>
        Rating
        <select value={rating} onChange={(e) => setRating(e.target.value)}>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {'★'.repeat(n)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Comment (optional)
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={3} />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit">Leave review</button>
    </form>
  );
}

export default function RequestDetail() {
  const { id } = useParams();
  const { state } = useLocation(); // set right after submitting a new request
  const [request, setRequest] = useState(null);
  const [error, setError] = useState('');
  const [cancelError, setCancelError] = useState('');

  function loadRequest() {
    api
      .get(`/customer/requests/${id}`)
      .then(setRequest)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadRequest();
  }, [id]);

  // While the request is still active, check for technician updates every 30 seconds
  const active = request?.Status === 'Open' || request?.Status === 'Claimed';
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(loadRequest, 30000);
    return () => clearInterval(timer);
  }, [id, active]);

  async function cancel() {
    if (!window.confirm('Cancel this request?')) return;
    setCancelError('');
    try {
      await api.post(`/customer/requests/${id}/cancel`);
    } catch (err) {
      setCancelError(err.message);
    }
    loadRequest();
  }

  if (error) return <p className="page error">{error}</p>;
  if (!request) return <p className="page">Loading...</p>;

  const canCancel =
    request.Status === 'Open' || (request.Status === 'Claimed' && request.updates.length === 0);

  return (
    <main className="page">
      <Link to="/customer">&larr; My requests</Link>
      <div className="card-header">
        <h1>
          #{request.RequestID} {request.Category}
        </h1>
        <StatusBadge status={request.Status} />
      </div>
      {request.Status === 'Cancelled' && (
        <p className="muted">
          {request.cancelledByAdmin
            ? 'This request was cancelled by a SameDay administrator.'
            : 'You cancelled this request.'}
        </p>
      )}
      {state?.notified !== undefined && request.Status === 'Open' && (
        <p className="success">
          Request submitted. Technicians notified: {state.notified}
        </p>
      )}

      <section className="card">
        <h2>Request</h2>
        <p>{request.Description || <span className="muted">No description given.</span>}</p>
        <p>
          {request.Unit && `${request.Unit} - `}
          {request.Street}, {request.City}, {request.Province} {request.PostalCode}
        </p>
        <p>
          Priority: <StatusBadge status={request.Priority} />
        </p>
        <p>Preferred time: {formatDate(request.PreferredTime)}</p>
        <p>Submitted: {formatDate(request.CreatedAt)}</p>
        {request.FaultSide && <p>Fault was on the {request.FaultSide.toLowerCase()} side</p>}
        {canCancel && (
          <button type="button" className="secondary" onClick={cancel}>
            Cancel request
          </button>
        )}
        {cancelError && <p className="error">{cancelError}</p>}
      </section>

      {request.JobID && (
        <section className="card">
          <h2>Technician</h2>
          <p>
            <strong>
              {request.TechFirstName} {request.TechLastName}
            </strong>
          </p>
          <p>
            Rating:{' '}
            {request.NumReviews ? `${Number(request.AvgRating).toFixed(1)} / 5 (${request.NumReviews})` : 'No reviews yet'}
          </p>
          <p>Skills: {request.skills.join(', ')}</p>
          <p>Phone: {request.TechPhones}</p>
        </section>
      )}

      {request.JobID && (
        <section className="card">
          <h2>Status updates</h2>
          {request.updates.length === 0 ? (
            <p className="muted">No updates yet.</p>
          ) : (
            <ol className="timeline">
              {request.updates.map((u) => (
                <li key={u.UpdateNo}>
                  <StatusBadge status={u.UpdateStatus} /> <span className="muted">{formatDate(u.UpdatedAt)}</span>
                  {u.Note && <p>{u.Note}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {request.JobID && request.Status === 'Completed' && (
        <>
          <section className="card">
            <h2>Payment</h2>
            {request.PaidAt ? (
              <p>
                ${request.Amount} by {request.Method} on {formatDate(request.PaidAt)}
              </p>
            ) : (
              <PaymentForm id={id} price={request.Price} onSaved={loadRequest} />
            )}
          </section>
          <section className="card">
            <h2>Review</h2>
            {request.Rating ? (
              <>
                <p>{'★'.repeat(request.Rating) + '☆'.repeat(5 - request.Rating)}</p>
                {request.Comment && <p>{request.Comment}</p>}
              </>
            ) : (
              <ReviewForm id={id} onSaved={loadRequest} />
            )}
          </section>
        </>
      )}
    </main>
  );
}
