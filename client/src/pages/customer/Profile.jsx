import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/customer/profile')
      .then(setProfile)
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="page error">{error}</p>;
  if (!profile) return <p className="page">Loading...</p>;

  return (
    <main className="page">
      <h1>My profile</h1>
    </main>
  );
}