import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

    function loadProfile() {
    api
      .get('/customer/profile')
      .then(setProfile)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadProfile();
  }, []);


  if (error) return <p className="page error">{error}</p>;
  if (!profile) return <p className="page">Loading...</p>;

  return (
    <main className="page">
      <h1>My profile</h1>

      <section className="card">
        <h2>Contact details</h2>
        <p>
          Name: {profile.FirstName} {profile.LastName}
        </p>
        <p>Email: {profile.Email}</p>
        <p>Phone: {profile.phones.join(', ')}</p>
        <p>Preferred contact: {profile.PreferredContact}</p>
      </section>

      <section className="card">
        <h2>Saved addresses</h2>
        {profile.addresses.length === 0 && <p className="muted">No addresses yet.</p>}
        {profile.addresses.map((a) => (
          <p key={a.AddressNo}>
            {a.Unit && `${a.Unit} - `}
            {a.Street}, {a.City}, {a.Province} {a.PostalCode}
          </p>
        ))}
      </section>
    </main>
  );
}