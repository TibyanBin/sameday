import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';


// "85.00" -> "$85.00"
function money(value) {
  return Number(value).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
}

// "8.8" -> "8.8 min"
function minutes(value) {
  return value === null || value === undefined ? '-' : `${Number(value)} min`;
}

export default function Reports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/reports')
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <main className="page">
        <h1>Reports</h1>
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

  const { overall, byCategory} = data.responseTimes;
  const totalFaults = data.faultSides.reduce((sum, f) => sum + f.Jobs, 0);

  const summary = [
    { label: 'Average response', value: minutes(overall.AvgMinutes) },
    { label: 'Fastest', value: minutes(overall.FastestMinutes) },
    { label: 'Slowest', value: minutes(overall.SlowestMinutes) },
    { label: 'Jobs accepted', value: overall.JobsAccepted },
  ];

    
  return (
    <main className="page">
      <h1>Reports</h1>
      <p className="muted">How quickly requests get picked up, who the top technicians are, and where faults happen.</p>

      {/* ---------- Response time ---------- */}
      <h2>Response time</h2>
      <p className="muted">Minutes from a customer creating a request to a technician accepting it.</p>

      <div className="detail-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {summary.map((s) => (
          <div key={s.label} className="card">
            <strong style={{ fontSize: '1.8rem' }}>{s.value}</strong>
            <p className="muted">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>By category</h2>
        {byCategory.length === 0 ? (
          <p className="muted">No jobs accepted yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Jobs accepted</th>
                <th>Average response</th>
              </tr>
            </thead>
            <tbody>
              {byCategory.map((c) => (
                <tr key={c.Category}>
                  <td>{c.Category}</td>
                  <td>{c.JobsAccepted}</td>
                  <td>{minutes(c.AvgMinutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ---------- Top technicians ---------- */}
      <h2>Top technicians</h2>
      <div className="card">
        {data.topTechnicians.length === 0 ? (
          <p className="muted">No verified technicians yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Technician</th>
                <th>Jobs completed</th>
                <th>Rating</th>
                <th>Reviews</th>
                <th>Total paid</th>
              </tr>
            </thead>
            <tbody>
              {data.topTechnicians.map((t, index) => (
                <tr key={t.TechnicianID}>
                  <td>{index + 1}</td>
                  <td>{t.TechnicianName}</td>
                  <td>{t.JobsCompleted}</td>
                  <td>{t.AvgRating ? Number(t.AvgRating).toFixed(2) : 'No reviews'}</td>
                  <td>{t.NumReviews}</td>
                  <td>{money(t.TotalPaid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ---------- Fault sides ---------- */}
      <h2>Fault sides</h2>
      <p className="muted">
        Customer-side faults (Wi-Fi, modem, in-home wiring) are the ones a local technician can usually fix
        without waiting for the provider.
      </p>
      <div className="card">
        {totalFaults === 0 ? (
          <p className="muted">No fault sides recorded yet.</p>
        ) : (
          data.faultSides.map((f) => {
            const percent = Math.round((f.Jobs / totalFaults) * 100);
            return (
              <div key={f.FaultSide} style={{ marginBottom: 14 }}>
                <p>
                  <strong>{f.FaultSide} side</strong> · {f.Jobs} job{f.Jobs === 1 ? '' : 's'} ({percent}%) ·{' '}
                  {Number(f.MatchedTypicalSide)} matched the category's usual side
                </p>
                <div style={{ background: '#e4e8dd', borderRadius: 4, height: 10 }}>
                  <div
                    style={{
                      width: `${percent}%`,
                      height: '100%',
                      borderRadius: 4,
                      background: f.FaultSide === 'Customer' ? '#2f6b3a' : '#175cd3',
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
