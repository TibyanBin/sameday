import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDate } from '../../utils/format.js';

const FILTERS = ['All', 'Open', 'Claimed', 'Completed', 'Cancelled'];

export default function ManageRequests() {
  const [filter, setFilter] = useState('All');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Reassign box: which request it's open for, the eligible technicians, and the one picked

  const [reassigningId, setReassigningId] = useState(null);
  const [eligible, setEligible] = useState([]);
  const [selectedTech, setSelectedTech] = useState('');

    // Cancel confirmation: which request it's open for
  const [cancellingId, setCancellingId] = useState(null);

  function loadRequests() {
    const query = filter === 'All' ? '' : `?status=${filter}`;
    setLoading(true);
    return api
      .get(`/admin/requests${query}`)
      .then(setRequests)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadRequests();
  }, [filter]);

  function closeBoxes() {
    setReassigningId(null);
    setCancellingId(null);
    setSelectedTech('');
    setEligible([]);
  }

  async function openReassign(r) {
    closeBoxes();
    setError('');
    setMessage('');
    setReassigningId(r.RequestID);
    try {
      setEligible(await api.get(`/admin/requests/${r.RequestID}/eligible-technicians`));
    } catch (err) {
      setError(err.message);
    }
  }

  function openCancel(r) {
    closeBoxes();
    setError('');
    setMessage('');
    setCancellingId(r.RequestID);
  }

  async function reassign(r) {
    setBusy(true);
    setError('');
    try {
      await api.post(`/admin/requests/${r.RequestID}/reassign`, { technicianId: Number(selectedTech) });
      const tech = eligible.find((t) => t.TechnicianID === Number(selectedTech));
      setMessage(`Request #${r.RequestID} was reassigned to ${tech ? tech.TechnicianName : 'the new technician'}.`);
      closeBoxes();
      await loadRequests();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function cancel(r) {
    setBusy(true);
    setError('');
    try {
      await api.post(`/admin/requests/${r.RequestID}/cancel`);
      setMessage(`Request #${r.RequestID} was cancelled.`);
      closeBoxes();
      await loadRequests();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }


  return (
    <main className="page">
      <h1>Requests</h1>
      <p className="muted">Every service request. Reassign or cancel when something goes wrong.</p>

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
      {!loading && requests.length === 0 && <p className="muted">No requests here.</p>}

      <div className="card-list">
        {requests.map((r) => (
          <div key={r.RequestID} className="card">
            <div className="card-header">
              <strong>
                #{r.RequestID} {r.Category}
              </strong>
              <div className="button-group">
                <StatusBadge status={r.Priority} />
                <StatusBadge status={r.Status} />
              </div>
            </div>
            {r.Description && <p>{r.Description}</p>}
            <p className="muted">
              {r.CustomerName} · {r.City}, {r.ZoneCode}
            </p>
            <p className="muted">
              Created {formatDate(r.CreatedAt)} · Preferred {formatDate(r.PreferredTime)}
            </p>
            {r.TechnicianName && (
              <p>
                <strong>Technician:</strong> {r.TechnicianName}
                {r.LatestUpdate && <> · latest update: {r.LatestUpdate}</>}
              </p>
            )}

            {/* Action buttons: only for requests that aren't finished, and when no box is open */}
            {(r.Status === 'Open' || r.Status === 'Claimed') &&
              reassigningId !== r.RequestID &&
              cancellingId !== r.RequestID && (
                <div className="button-group">
                  {r.Status === 'Claimed' && (
                    <button onClick={() => openReassign(r)} disabled={busy}>
                      Reassign
                    </button>
                  )}
                  <button className="secondary" onClick={() => openCancel(r)} disabled={busy}>
                    Cancel request
                  </button>
                </div>
              )}

            {/* Reassign box */}
            {reassigningId === r.RequestID && (
              <div className="form">
                {eligible.length === 0 ? (
                  <p className="muted">No other verified technicians cover this zone and category.</p>
                ) : (
                  <label>
                    Reassign to
                    <select value={selectedTech} onChange={(e) => setSelectedTech(e.target.value)}>
                      <option value="">Choose a technician</option>
                      {eligible.map((t) => (
                        <option key={t.TechnicianID} value={t.TechnicianID}>
                          {t.TechnicianName} · {t.IsAvailable ? 'on shift' : 'off shift'}
                          {t.AvgRating ? ` · rating ${t.AvgRating}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="button-group">
                  {eligible.length > 0 && (
                    <button onClick={() => reassign(r)} disabled={busy || !selectedTech}>
                      Confirm reassign
                    </button>
                  )}
                  <button className="secondary" onClick={closeBoxes} disabled={busy}>
                    Close
                  </button>
                </div>
              </div>
            )}

            {/* Cancel confirmation */}
            {cancellingId === r.RequestID && (
              <div className="form">
                <p>
                  <strong>Cancel request #{r.RequestID}?</strong> This can't be undone.
                </p>
                <div className="button-group">
                  <button onClick={() => cancel(r)} disabled={busy}>
                    Yes, cancel it
                  </button>
                  <button className="secondary" onClick={closeBoxes} disabled={busy}>
                    No, keep it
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
