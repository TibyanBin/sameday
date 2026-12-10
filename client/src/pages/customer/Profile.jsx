import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
function DetailsForm({ profile, onSaved }) {
  const [firstName, setFirstName] = useState(profile.FirstName);
  const [lastName, setLastName] = useState(profile.LastName);
  const [preferredContact, setPreferredContact] = useState(profile.PreferredContact);
  const [phones, setPhones] = useState(profile.phones.join(', '));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaved(false);
    try {
      await api.put('/customer/profile', {
        firstName,
        lastName,
        preferredContact,
        phones: phones.split(','),
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <div className="row">
        <label>
          First name
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={50} required />
        </label>
        <label>
          Last name
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={50} required />
        </label>
      </div>
      <label>
        Phone numbers (separate with commas)
        <input value={phones} onChange={(e) => setPhones(e.target.value)} required />
      </label>
      <label>
        Preferred contact
        <select value={preferredContact} onChange={(e) => setPreferredContact(e.target.value)}>
          <option>Email</option>
          <option>Phone</option>
          <option>SMS</option>
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      {saved && <p className="success">Saved.</p>}
      <button type="submit">Save</button>
    </form>
  );
}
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
        <p>Email: {profile.Email}</p>
        <DetailsForm profile={profile} onSaved={loadProfile} />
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