import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';

const FILTERS = ['Pending', 'Verified', 'Rejected', 'All'];

// Dates without a time (e.g. "Nov 13, 2026")
function formatDay(value) {
  return value ? new Date(value).toLocaleDateString([], { dateStyle: 'medium' }) : '';
}

export default function PendingTechs() {
  const [filter, setFilter] = useState('Pending');
  const [techs, setTechs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [rejectingId, setRejectingId] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  function loadTechs() {
    const query = filter === 'All' ? '' : `?status=${filter}`;
    setLoading(true);
    return api
      .get(`/admin/technicians${query}`)
      .then(setTechs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  // Reload whenever the filter changes
  useEffect(() => {
    loadTechs();
  }, [filter]);

  async function review(tech, decision) {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api.post(`/admin/technicians/${tech.TechnicianID}/review`, {
        decision,
        note: decision === 'Rejected' ? note : null,
      });
      setMessage(`${tech.FirstName} ${tech.LastName} was ${decision === 'Verified' ? 'approved' : 'rejected'}.`);
      setRejectingId(null);
      setNote('');
      await loadTechs();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <main className="page">
      <h1>Technicians</h1>
      <p className="muted">Approve or reject new technician registrations.</p>

      <div className="button-group">
        {FILTERS.map((f) => (
          <button key={f} className={f === filter ? '' : 'secondary'} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
      {loading && <p>Loading...</p>}
      {!loading && techs.length === 0 && (
        <p className="muted">No {filter === 'All' ? '' : filter.toLowerCase() + ' '}technicians.</p>
      )}

      <div className="card-list">
        {techs.map((t) => (
          <div key={t.TechnicianID} className="card">
            <div className="card-header">
              <strong>
                {t.FirstName} {t.LastName}
              </strong>
              <StatusBadge status={t.VerificationStatus} />
            </div>
            <p className="muted">
              {t.TechType} · {t.Company} · {t.YearsExperience} years' experience · joined {formatDay(t.DateJoined)}
            </p>
            <p>
              <strong>Skills:</strong> {t.Skills || 'None listed'}
            </p>
            <p>
              <strong>Zones:</strong> {t.Zones || 'None'}
            </p>
            <p className="muted">{t.Email}</p>

            {t.VerificationStatus !== 'Pending' && (
              <p className="muted">
                Reviewed by {t.ReviewedBy} on {formatDay(t.ReviewedOn)}
              </p>
            )}
            {t.RejectionNote && (
              <p>
                <strong>Reason:</strong> {t.RejectionNote}
              </p>
            )}

            {t.VerificationStatus === 'Pending' && rejectingId !== t.TechnicianID && (
              <div className="button-group">
                <button onClick={() => review(t, 'Verified')} disabled={busy}>
                  Approve
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    setRejectingId(t.TechnicianID);
                    setNote('');
                  }}
                  disabled={busy}
                >
                  Reject
                </button>
              </div>
            )}

            {rejectingId === t.TechnicianID && (
              <div className="form">
                <label>
                  Reason for rejection
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Tell the technician what to fix in their registration"
                  />
                </label>
                <div className="button-group">
                  <button onClick={() => review(t, 'Rejected')} disabled={busy}>
                    Confirm rejection
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      setRejectingId(null);
                      setError('');
                    }}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}