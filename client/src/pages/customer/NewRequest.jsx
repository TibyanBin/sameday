import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';

// Value for a datetime-local input, in the user's own time zone.
function localDateTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function NewRequest() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [addresses, setAddresses] = useState(null);
  const [categoryId, setCategoryId] = useState('');
  const [addressNo, setAddressNo] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [preferredTime, setPreferredTime] = useState(localDateTime(new Date(Date.now() + 60 * 60000)));
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/lookup/categories').then(setCategories).catch((err) => setError(err.message));
    api
      .get('/customer/profile')
      .then((profile) => setAddresses(profile.addresses))
      .catch((err) => setError(err.message));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await api.post('/customer/requests', {
        categoryId,
        addressNo,
        priority,
        preferredTime,
        description,
      });
      navigate(`/customer/requests/${result.RequestID}`, { state: { notified: result.Notified } });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  if (addresses && addresses.length === 0) {
    return (
      <main className="page">
        <h1>Report a problem</h1>
        <p>
          Add an address on your <Link to="/customer/profile">profile</Link> first.
        </p>
      </main>
    );
  }

  const category = categories.find((c) => String(c.CategoryID) === categoryId);
  // a category with no required skills (like Other) goes to any technician, who needs to know what's wrong
  const needsDescription = category?.RequiredSkills.length === 0;

  return (
    <main className="page">
      <h1>Report a problem</h1>
      <section className="card">
        <form onSubmit={handleSubmit} className="form">
          <label>
            What's wrong?
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.CategoryID} value={c.CategoryID}>
                  {c.Name}
                </option>
              ))}
            </select>
          </label>
          {category && <p className="muted">{category.Description}</p>}
          <label>
            Address
            <select value={addressNo} onChange={(e) => setAddressNo(e.target.value)} required>
              <option value="">Choose an address</option>
              {(addresses || []).map((a) => (
                <option key={a.AddressNo} value={a.AddressNo}>
                  {a.Street}, {a.PostalCode}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <label>
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </label>
            <label>
              Preferred time
              <input
                type="datetime-local"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                required
              />
            </label>
          </div>
          <label>
            {needsDescription ? 'Describe the problem' : 'Description (optional)'}
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
              required={needsDescription}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={saving}>
            {saving ? 'Submitting...' : 'Submit request'}
          </button>
        </form>
      </section>
    </main>
  );
}

