import { useEffect, useState } from 'react';

// Temporary starter page: confirms React renders and checks whether the
// backend is reachable. Replace with the real routes as pages get built.
export default function App() {
  const [status, setStatus] = useState('checking...');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => setStatus(JSON.stringify(data)))
      .catch(() => setStatus('not running yet'));
  }, []);

  return (
    <main style={{ fontFamily: 'sans-serif', padding: 32 }}>
      <h1>SameDay</h1>
      <p>Why wait days? Get it fixed SameDay.</p>
      <p>Backend status: {status}</p>
    </main>
  );
}
