import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

const EMPTY_ADDRESS = { street: '', unit: '', city: '', postalCode: '' };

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

// Adds a new address, or edits one when `address` is given.
function AddressForm({ address, onSaved, onCancel }) {
  const [fields, setFields] = useState(
    address
      ? { street: address.Street, unit: address.Unit || '', city: address.City, postalCode: address.PostalCode }
      : EMPTY_ADDRESS
  );
  const [error, setError] = useState('');

  function set(name) {
    return (e) => setFields({ ...fields, [name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      if (address) {
        await api.put(`/customer/addresses/${address.AddressNo}`, fields);
      } else {
        await api.post('/customer/addresses', fields);
        setFields(EMPTY_ADDRESS);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <h3>{address ? 'Edit address' : 'Add an address'}</h3>
      <div className="row">
        <label>
          Street
          <input value={fields.street} onChange={set('street')} maxLength={100} required />
        </label>
        <label>
          Unit (optional)
          <input value={fields.unit} onChange={set('unit')} maxLength={10} />
        </label>
      </div>
      <div className="row">
        <label>
          City
          <input value={fields.city} onChange={set('city')} maxLength={50} required />
        </label>
        <label>
          Postal code
          <input value={fields.postalCode} onChange={set('postalCode')} maxLength={7} required />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <button type="submit">{address ? 'Save address' : 'Add address'}</button>
      {address && (
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [addressError, setAddressError] = useState('');

  function loadProfile() {
    api
      .get('/customer/profile')
      .then(setProfile)
      .catch((err) => setLoadError(err.message));
  }

  useEffect(() => {
    loadProfile();
  }, []);

  async function remove(address) {
    if (!window.confirm(`Remove ${address.Street}?`)) return;
    setAddressError('');
    try {
      await api.delete(`/customer/addresses/${address.AddressNo}`);
      setEditing(null);
      loadProfile();
    } catch (err) {
      setAddressError(err.message);
    }
  }

  if (loadError) return <p className="page error">{loadError}</p>;
  if (!profile) return <p className="page">Loading...</p>;

  return (
    <main className="page">
      <h1>My profile</h1>
      <p className="muted">{profile.Email}</p>

      <section className="card">
        <h2>Contact details</h2>
        <DetailsForm profile={profile} onSaved={loadProfile} />
      </section>

      <section className="card">
        <h2>Saved addresses</h2>
        {profile.addresses.length === 0 && <p className="muted">No addresses yet.</p>}
        {profile.addresses.map((a) => (
          <div key={a.AddressNo} className="review">
            <p>
              {a.Unit && `${a.Unit} - `}
              {a.Street}, {a.City}, {a.Province} {a.PostalCode}
            </p>
            {a.InUse ? (
              <p className="muted">Used by a request, so it can't be changed.</p>
            ) : (
              <div className="button-group">
                <button type="button" className="secondary" onClick={() => setEditing(a)}>
                  Edit
                </button>
                <button type="button" className="secondary" onClick={() => remove(a)}>
                  Remove
                </button>
              </div>
            )}
          </div>
        ))}
        {addressError && <p className="error">{addressError}</p>}
        <AddressForm
          key={editing ? editing.AddressNo : 'new'}
          address={editing}
          onSaved={() => {
            setEditing(null);
            loadProfile();
          }}
          onCancel={() => setEditing(null)}
        />
      </section>
    </main>
  );
}