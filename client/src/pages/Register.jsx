import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext.jsx';

// Sign-up for customers and technicians. Administrators are added
// directly in the database, not through this page.

const EMPTY = {
  role: 'customer',
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  phone: '',
  // customer
  preferredContact: 'Email',
  // technician
  techType: 'independent',
  yearsExperience: 0,
  businessName: '',
  hourlyRate: '',
  carrierName: '',
  employeeNo: '',
  zones: [],
  skills: [],
};

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  const [zones, setZones] = useState([]);
  const [skills, setSkills] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Zones and skills for the technician checkboxes
  useEffect(() => {
    api.get('/lookup/zones').then(setZones).catch(() => {});
    api.get('/lookup/skills').then(setSkills).catch(() => {});
  }, []);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  // Add or remove a value from one of the checkbox lists (zones / skills)
  const toggle = (field, value) => {
    const list = form[field];
    setForm({ ...form, [field]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { phone, ...rest } = form;
      const user = await register({ ...rest, phones: [phone] });
      navigate(HOME_BY_ROLE[user.role], { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const isTech = form.role === 'technician';

  return (
    <main className="page narrow">
      <h1>Create an account</h1>

      <form onSubmit={handleSubmit} className="form">
        <fieldset>
          <legend>I am a...</legend>
          <label className="inline">
            <input type="radio" name="role" value="customer" checked={!isTech} onChange={set('role')} />
            Customer: I need something fixed
          </label>
          <label className="inline">
            <input type="radio" name="role" value="technician" checked={isTech} onChange={set('role')} />
            Technician: I fix things
          </label>
        </fieldset>

        <div className="row">
          <label>
            First name
            <input value={form.firstName} onChange={set('firstName')} required />
          </label>
          <label>
            Last name
            <input value={form.lastName} onChange={set('lastName')} required />
          </label>
        </div>
        <label>
          Email
          <input type="email" value={form.email} onChange={set('email')} required />
        </label>
        <label>
          Password (at least 8 characters)
          <input type="password" value={form.password} onChange={set('password')} minLength={8} required />
        </label>
        <label>
          Phone number
          <input type="tel" value={form.phone} onChange={set('phone')} placeholder="403-555-0123" required />
        </label>

        {!isTech && (
          <label>
            Preferred contact method
            <select value={form.preferredContact} onChange={set('preferredContact')}>
              <option>Email</option>
              <option>Phone</option>
              <option>SMS</option>
            </select>
          </label>
        )}

        {isTech && (
          <>
            <fieldset>
              <legend>Technician type</legend>
              <label className="inline">
                <input type="radio" name="techType" value="independent" checked={form.techType === 'independent'} onChange={set('techType')} />
                Independent
              </label>
              <label className="inline">
                <input type="radio" name="techType" value="carrier" checked={form.techType === 'carrier'} onChange={set('techType')} />
                Carrier technician
              </label>
            </fieldset>

            {form.techType === 'independent' ? (
              <div className="row">
                <label>
                  Business name
                  <input value={form.businessName} onChange={set('businessName')} required />
                </label>
                <label>
                  Hourly rate ($)
                  <input type="number" min="1" step="0.01" value={form.hourlyRate} onChange={set('hourlyRate')} required />
                </label>
              </div>
            ) : (
              <div className="row">
                <label>
                  Carrier
                  <input value={form.carrierName} onChange={set('carrierName')} placeholder="Telus" required />
                </label>
                <label>
                  Employee number
                  <input value={form.employeeNo} onChange={set('employeeNo')} required />
                </label>
              </div>
            )}

            <label>
              Years of experience
              <input type="number" min="0" value={form.yearsExperience} onChange={set('yearsExperience')} />
            </label>

            <fieldset className="checkbox-scroll">
              <legend>Zones you serve (at least one)</legend>
              {zones.map((z) => (
                <label key={z.ZoneCode} className="inline">
                  <input type="checkbox" checked={form.zones.includes(z.ZoneCode)} onChange={() => toggle('zones', z.ZoneCode)} />
                  {z.ZoneCode}: {z.Region}
                </label>
              ))}
            </fieldset>

            <fieldset>
              <legend>Your skills</legend>
              {skills.map((s) => (
                <label key={s.SkillID} className="inline">
                  <input type="checkbox" checked={form.skills.includes(s.SkillID)} onChange={() => toggle('skills', s.SkillID)} />
                  {s.SkillName}
                </label>
              ))}
            </fieldset>

            <p className="muted">New technicians start as Pending. An administrator must approve you before you can take jobs.</p>
          </>
        )}

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </main>
  );
}
