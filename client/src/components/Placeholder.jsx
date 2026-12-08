import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

// TEMPORARY stand-in for pages that haven't been built yet.
// Shows what the page is for and checks that this role's API answers.
// Delete the <Placeholder> from a page once you start building it.
export default function Placeholder({ title, description, todo = [], apiCheck }) {
  const [apiStatus, setApiStatus] = useState(apiCheck ? 'checking...' : null);

  useEffect(() => {
    if (!apiCheck) return;
    api
      .get(apiCheck)
      .then(() => setApiStatus('connected'))
      .catch((err) => setApiStatus(`error: ${err.message}`));
  }, [apiCheck]);

  return (
    <main className="page">
      <h1>{title}</h1>
      <p className="muted">{description}</p>

      <div className="placeholder-box">
        <strong>Not built yet.</strong> This page will:
        <ul>
          {todo.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        {apiStatus && (
          <p className="muted">
            API <code>/api{apiCheck}</code>: {apiStatus}
          </p>
        )}
      </div>
    </main>
  );
}
