import { useEffect, useState } from "react";
import { api } from "../../api/client.js";

// Edit forms used on the technician profile page.
// Each one saves its own part of the profile, then calls onSaved().

function useSave(onSaved) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(path, body) {
    setError("");
    setSaving(true);
    try {
      await api.put(path, body);
      await onSaved();
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  return { error, saving, save };
}

function FormButtons({ saving, onCancel }) {
  return (
    <div className="button-group">
      <button type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save"}
      </button>
      <button type="button" className="secondary" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

export function DetailsForm({ profile, onSaved, onCancel }) {
  const [form, setForm] = useState({
    firstName: profile.FirstName,
    lastName: profile.LastName,
    yearsExperience: profile.YearsExperience,
    businessName: profile.BusinessName || "",
    hourlyRate: profile.HourlyRate || "",
  });
  const [phones, setPhones] = useState(
    profile.phones.length ? profile.phones : [""],
  );
  const { error, saving, save } = useSave(onSaved);

  function update(field) {
    return (e) => setForm({ ...form, [field]: e.target.value });
  }

  function handleSubmit(e) {
    e.preventDefault();
    save("/technician/profile", { ...form, phones });
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <div className="row">
        <label>
          First name
          <input
            value={form.firstName}
            onChange={update("firstName")}
            required
            maxLength={50}
          />
        </label>
        <label>
          Last name
          <input
            value={form.lastName}
            onChange={update("lastName")}
            required
            maxLength={50}
          />
        </label>
      </div>

      <fieldset>
        <legend>Phone numbers</legend>
        {phones.map((phone, i) => (
          <div key={i} className="button-group">
            <input
              value={phone}
              maxLength={20}
              onChange={(e) =>
                setPhones(phones.map((p, j) => (j === i ? e.target.value : p)))
              }
            />
            {phones.length > 1 && (
              <button
                type="button"
                className="secondary"
                onClick={() => setPhones(phones.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="secondary"
          onClick={() => setPhones([...phones, ""])}
        >
          Add phone
        </button>
      </fieldset>

      <label>
        Years of experience
        <input
          type="number"
          min="0"
          value={form.yearsExperience}
          onChange={update("yearsExperience")}
          required
        />
      </label>

      {profile.BusinessName !== null && (
        <div className="row">
          <label>
            Business name
            <input
              value={form.businessName}
              onChange={update("businessName")}
              required
              maxLength={100}
            />
          </label>
          <label>
            Hourly rate ($)
            <input
              type="number"
              min="1"
              step="0.01"
              value={form.hourlyRate}
              onChange={update("hourlyRate")}
              required
            />
          </label>
        </div>
      )}

      {error && <p className="error">{error}</p>}
      <FormButtons saving={saving} onCancel={onCancel} />
    </form>
  );
}

export function SkillsForm({ profile, onSaved, onCancel }) {
  const [allSkills, setAllSkills] = useState([]);
  // { skillId: certifiedOn } for every skill that is ticked
  const [selected, setSelected] = useState(() =>
    Object.fromEntries(
      profile.skills.map((s) => [
        s.SkillID,
        s.CertifiedOn ? s.CertifiedOn.slice(0, 10) : "",
      ]),
    ),
  );
  const { error, saving, save } = useSave(onSaved);

  useEffect(() => {
    api
      .get("/lookup/skills")
      .then(setAllSkills)
      .catch(() => {});
  }, []);

  function toggle(skillId) {
    const next = { ...selected };
    if (skillId in next) delete next[skillId];
    else next[skillId] = "";
    setSelected(next);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const skills = Object.entries(selected).map(([skillId, certifiedOn]) => ({
      skillId: Number(skillId),
      certifiedOn: certifiedOn || null,
    }));
    save("/technician/profile/skills", { skills });
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      {allSkills.map((s) => (
        <div key={s.SkillID} className="skill-row">
          <label className="inline">
            <input
              type="checkbox"
              checked={s.SkillID in selected}
              onChange={() => toggle(s.SkillID)}
            />
            {s.SkillName}
          </label>
          {s.SkillID in selected && (
            <label className="inline muted">
              Certified on
              <input
                type="date"
                value={selected[s.SkillID]}
                onChange={(e) =>
                  setSelected({ ...selected, [s.SkillID]: e.target.value })
                }
              />
            </label>
          )}
        </div>
      ))}
      {error && <p className="error">{error}</p>}
      <FormButtons saving={saving} onCancel={onCancel} />
    </form>
  );
}

export function ZonesForm({ profile, zones, onSaved, onCancel }) {
  const [selected, setSelected] = useState(
    profile.zones.map((z) => z.ZoneCode),
  );
  const { error, saving, save } = useSave(onSaved);

  function toggle(code) {
    setSelected(
      selected.includes(code)
        ? selected.filter((c) => c !== code)
        : [...selected, code],
    );
  }

  function handleSubmit(e) {
    e.preventDefault();
    save("/technician/profile/zones", { zones: selected });
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      <div className="checkbox-scroll">
        {zones.map((z) => (
          <label key={z.ZoneCode} className="inline">
            <input
              type="checkbox"
              checked={selected.includes(z.ZoneCode)}
              onChange={() => toggle(z.ZoneCode)}
            />
            {z.ZoneCode} - {z.Region}
          </label>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <FormButtons saving={saving} onCancel={onCancel} />
    </form>
  );
}
