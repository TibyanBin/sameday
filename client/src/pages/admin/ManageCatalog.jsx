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
      {tab === 'Skills' && <p className="muted">Coming next.</p>}
      {tab === 'Zones' && <p className="muted">Coming next.</p>}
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
      setMessage('');
      setDeletingId(null);
      setEditingId(c.CategoryID);
      setForm({
        name: c.Name,
        description: c.Description || '',
        typicalSide: c.TypicalSide,
        skillIds: c.RequiredSkills.map((s) => s.SkillID),
      });
    }

    function resetForm() {
      setEditingId(null);
      setForm(EMPTY_CATEGORY);
    }

    async function save() {
      setBusy(true);
      setError('');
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
        setError(err.message);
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
                <td>{c.TypicalSide} side</td>
                <td>{c.RequiredSkills.map((s) => s.SkillName).join(', ')}</td>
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
            </select>
          </label>
          <fieldset>
            <legend>Required skills</legend>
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