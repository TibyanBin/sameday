import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';

const TABS = ['Categories', 'Skills', 'Zones'];

export default function ManageCatalog() {
  const [tab, setTab] = useState('Categories');

  return (
    <main className="page">
      <h1>Catalog</h1>
      <p className="muted">
        The problem categories, technician skills and service zones that customers and technicians choose from.
      </p>

      <div className="button-group">
        {TABS.map((t) => (
          <button key={t} className={t === tab ? '' : 'secondary'} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Categories' && <CategorySection />}
      {tab === 'Skills' && <SkillSection />}
      {tab === 'Zones' && <ZoneSection />}
    </main> 
  );
}

// Edit / Delete buttons for one table row, with a "Delete? Yes/No" Step

function RowActions({ confirming, busy, onEdit, onDelete, onConfirm, onCancel }) {
  if (confirming) {
    return (
      <div className="button-group">
        <span>Delete?</span>
        <button onClick={onConfirm} disabled={busy}>
          Yes
        </button>
        <button className="secondary" onClick={onCancel} disabled={busy}>
          No
        </button>
      </div>
    );
  }
  return (
    <div className="button-group">
      <button className="secondary" onClick={onEdit} disabled={busy}>
        Edit
      </button>
      <button className="secondary" onClick={onDelete} disabled={busy}>
        Delete
      </button>
    </div>
  );
} 
// ---------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------

const EMPTY_CATEGORY = { name: '', description: '', typicalSide: 'Customer', skillIds: [] };

function CategorySection() {
  const [categories, setCategories] = useState([]);
  const [skills, setSkills] = useState([]);
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [editingId, setEditingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function load() {
    return Promise.all([api.get('/lookup/categories'), api.get('/lookup/skills')])
      .then(([cats, allSkills]) => {
        setCategories(cats);
        setSkills(allSkills);
      })
      .catch((err) => setError(err.message));
    }
  

    useEffect(() => {
      load();
    }, []);

    function update(field, value) {
      setForm((f) => ({ ...f, [field]: value }));
    }

    function toggleSkill(skillId) {
      setForm((f) => ({
      ...f,
      skillIds: f.skillIds.includes(skillId)
        ? f.skillIds.filter((id) => id !== skillId)
        : [...f.skillIds, skillId],
    }));
  }
    function startEdit(c) {
      setError('');
      setFormError('');
      setMessage('');
      setDeletingId(null);
      setEditingId(c.CategoryID);
      setForm({
        name: c.Name,
        description: c.Description || '',
        typicalSide: c.TypicalSide || '',
        skillIds: c.RequiredSkills.map((s) => s.SkillID),
      });
    }

    function resetForm() {
      setFormError('');
      setEditingId(null);
      setForm(EMPTY_CATEGORY);
    }

    async function save() {
      setBusy(true);
      setFormError('');
      setMessage('');
      try {
        if (editingId) {
          await api.put(`/admin/categories/${editingId}`, form);
          setMessage(`Saved "${form.name}".`);
        } else {
          await api.post('/admin/categories', form);
          setMessage(`Added "${form.name}".`);
        }
        resetForm();
        await load();
      } catch (err) {
        setFormError(err.message);
      }
      setBusy(false);
    }

    async function remove(c) {
      setBusy(true);
      setError('');
      setMessage('');
      try {
        await api.delete(`/admin/categories/${c.CategoryID}`);
        setMessage(`Deleted "${c.Name}".`);
        if (editingId === c.CategoryID) resetForm();
        await load();
      } catch (err) {
        setError(err.message);
      }
      setBusy(false);
      setDeletingId(null);
    }

    return (
      <>
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Categories</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Usually</th>
              <th>Required skills</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.CategoryID}>
                <td>
                  <strong>{c.Name}</strong>
                  {c.Description && <div className="muted">{c.Description}</div>}
                </td>
                <td>{c.TypicalSide ? `${c.TypicalSide} side` : 'Not known'}</td>
                <td>
                  {c.RequiredSkills.length > 0
                    ? c.RequiredSkills.map((s) => s.SkillName).join(', ')
                    : 'None (any technician)'}
                </td>
                <td>
                  <RowActions
                    confirming={deletingId === c.CategoryID}
                    busy={busy}
                    onEdit={() => startEdit(c)}
                    onDelete={() => setDeletingId(c.CategoryID)}
                    onConfirm={() => remove(c)}
                    onCancel={() => setDeletingId(null)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>{editingId ? 'Edit category' : 'Add a category'}</h2>
        <div className="form">
          <label>
            Name
            <input value={form.name} onChange={(e) => update('name', e.target.value)} />
          </label>
          <label>
            Description
            <input value={form.description} onChange={(e) => update('description', e.target.value)} />
          </label>
          <label>
            Fault is usually on the
            <select value={form.typicalSide} onChange={(e) => update('typicalSide', e.target.value)}>
              <option value="Customer">Customer side</option>
              <option value="Provider">Provider side</option>
              <option value="">Not known</option>
            </select>
          </label>
          <fieldset>
            <legend>Required skills</legend>
            <p className="muted">Leave all unticked to offer it to every technician in the zone.</p>
            {skills.map((s) => (
              <label key={s.SkillID} className="inline">
                <input
                  type="checkbox"
                  checked={form.skillIds.includes(s.SkillID)}
                  onChange={() => toggleSkill(s.SkillID)}
                />
                {s.SkillName}
              </label>
            ))}
          </fieldset>
          {formError && <p className="error">{formError}</p>}
          <div className="button-group">
            <button onClick={save} disabled={busy}>
              {editingId ? 'Save changes' : 'Add category'}
            </button>
            {editingId && (
              <button className="secondary" onClick={resetForm} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}


// ---------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------

const EMPTY_SKILL = { skillName: '', description: '' };

function SkillSection() {
  const [skills, setSkills] = useState([]);
  const [form, setForm] = useState(EMPTY_SKILL);
  const [editingId, setEditingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function load() {
    return api.get('/lookup/skills')
      .then(setSkills)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, []);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function startEdit(s) {
    setError('');
    setFormError('');
    setMessage('');
    setDeletingId(null);
    setEditingId(s.SkillID);
    setForm({ skillName: s.SkillName, description: s.Description || '' });
  }

  function resetForm() {
    setFormError('');
    setEditingId(null);
    setForm(EMPTY_SKILL);
  }

  async function save() {
    setBusy(true);
    setFormError('');
    setMessage('');
    try {
      if (editingId) {
        await api.put(`/admin/skills/${editingId}`, form);
        setMessage(`Saved "${form.skillName}".`);
      } else {
        await api.post('/admin/skills', form);
        setMessage(`Added "${form.skillName}".`);
      }
      resetForm();
      await load();
    } catch (err) {
      setFormError(err.message);
    }
    setBusy(false);
  }

  async function remove(s) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.delete(`/admin/skills/${s.SkillID}`);
      setMessage(`Deleted "${s.SkillName}".`);
      if (editingId === s.SkillID) resetForm();
      await load();
    } catch (err) {
      setError(err.message);
    }
    setDeletingId(null);
    setBusy(false);
  }

  return (
    <>
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Skills</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Skill</th>
              <th>Description</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {skills.map((s) => (
              <tr key={s.SkillID}>
                <td>
                  <strong>{s.SkillName}</strong>
                </td>
                <td className="muted">{s.Description}</td>
                <td>
                  <RowActions
                    confirming={deletingId === s.SkillID}
                    busy={busy}
                    onEdit={() => startEdit(s)}
                    onDelete={() => setDeletingId(s.SkillID)}
                    onConfirm={() => remove(s)}
                    onCancel={() => setDeletingId(null)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>{editingId ? 'Edit skill' : 'Add a skill'}</h2>
        <div className="form">
          <label>
            Skill name
            <input value={form.skillName} onChange={(e) => update('skillName', e.target.value)} />
          </label>
          <label>
            Description
            <input value={form.description} onChange={(e) => update('description', e.target.value)} />
          </label>
          {formError && <p className="error">{formError}</p>}
          <div className="button-group">
            <button onClick={save} disabled={busy}>
              {editingId ? 'Save changes' : 'Add skill'}
            </button>
            {editingId && (
              <button className="secondary" onClick={resetForm} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------

const PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
const EMPTY_ZONE = {zoneCode: '', region: '', province: 'AB'};

function ZoneSection() {
  const [zones, setZones] = useState([]);
  const [form, setForm] = useState(EMPTY_ZONE);
  const [editingCode, setEditingCode] = useState(null);
  const [deletingCode, setDeletingCode] = useState(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function load() {
    return api.get('/lookup/zones')
      .then(setZones)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, []);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function startEdit(z) {
    setError('');
    setFormError('');
    setMessage('');
    setDeletingCode(null);
    setEditingCode(z.ZoneCode);
    setForm({ zoneCode: z.ZoneCode, region: z.Region, province: z.Province });
  }

  function resetForm() {
    setFormError('');
    setEditingCode(null);
    setForm(EMPTY_ZONE);
  }

  async function save() {
    setBusy(true);
    setFormError('');
    setMessage('');
    try {
      if (editingCode) {
        await api.put(`/admin/zones/${editingCode}`, form);
        setMessage(`Saved "${form.zoneCode}".`);
      } else {
        const result =await api.post('/admin/zones', form);
        setMessage(`Added zone "${result.zoneCode}".`);
      }
      resetForm();
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(z) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.delete(`/admin/zones/${z.ZoneCode}`);
      setMessage(`Deleted "${z.ZoneCode}".`);
      if (editingCode === z.ZoneCode) resetForm();
      await load();
    } catch (err) {
      setError(err.message);
    }
    setDeletingCode(null);
    setBusy(false);
  }

  return (
    <>
      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Zones</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Region</th>
              <th>Province</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.ZoneCode}>
                <td>
                  <strong>{z.ZoneCode}</strong>
                </td>
                <td>{z.Region}</td>
                <td>{z.Province}</td>
                <td>
                  <RowActions
                    confirming={deletingCode === z.ZoneCode}
                    busy={busy}
                    onEdit={() => startEdit(z)}
                    onDelete={() => setDeletingCode(z.ZoneCode)}
                    onConfirm={() => remove(z)}
                    onCancel={() => setDeletingCode(null)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>{editingCode ? `Edit zone ${editingCode}` : 'Add a zone'}</h2>
        <div className="form">
          <div className="row">
            <label>
              Zone code (first 3 characters of the postal code)
              <input
                value={form.zoneCode}
                onChange={(e) => update('zoneCode', e.target.value)}
                maxLength={3}
                placeholder="T2N"
                disabled={!!editingCode}
              />
            </label>
            <label>
              Province
              <select value={form.province} onChange={(e) => update('province', e.target.value)}>
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Region
            <input
              value={form.region}
              onChange={(e) => update('region', e.target.value)}
              placeholder="NW Calgary - University / Banff Trail"
            />
          </label>
          {formError && <p className="error">{formError}</p>}
          <div className="button-group">
            <button onClick={save} disabled={busy}>
              {editingCode ? 'Save changes' : 'Add zone'}
            </button>
            {editingCode && (
              <button className="secondary" onClick={resetForm} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}