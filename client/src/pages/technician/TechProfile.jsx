import { useEffect, useState } from "react";
import { api } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { formatDate } from "../../utils/format.js";
import { DetailsForm, SkillsForm, ZonesForm } from "./ProfileForms.jsx";

function formatDay(value) {
  return value
    ? new Date(value).toLocaleDateString([], { dateStyle: "medium" })
    : "";
}

function AvailabilityForm({ profile, zones, onSaved }) {
  const [isAvailable, setIsAvailable] = useState(Boolean(profile.IsAvailable));
  const [currentZone, setCurrentZone] = useState(profile.CurrentZone || "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      await api.patch("/technician/availability", { isAvailable, currentZone });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  const canWork = profile.VerificationStatus === "Verified";

  return (
    <form onSubmit={handleSubmit} className="form">
      <label className="inline">
        <input
          type="checkbox"
          checked={isAvailable}
          disabled={!canWork}
          onChange={(e) => setIsAvailable(e.target.checked)}
        />
        On shift (show me new jobs)
      </label>
      <label>
        Where I am now
        <select
          value={currentZone}
          onChange={(e) => setCurrentZone(e.target.value)}
        >
          <option value="">Not set</option>
          {zones.map((z) => (
            <option key={z.ZoneCode} value={z.ZoneCode}>
              {z.ZoneCode} - {z.Region}
            </option>
          ))}
        </select>
      </label>
      {profile.LocationUpdatedAt && (
        <p className="muted">
          Location last updated {formatDate(profile.LocationUpdatedAt)}
        </p>
      )}
      {!canWork && (
        <p className="muted">
          You can go on shift once your account is verified.
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {saved && <p className="success">Saved.</p>}
      <button type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save"}
      </button>
    </form>
  );
}

export default function TechProfile() {
  const [profile, setProfile] = useState(null);
  const [zones, setZones] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // 'details' | 'skills' | 'zones' | null
  const { refreshUser } = useAuth();

  function loadProfile() {
    return api
      .get("/technician/profile")
      .then(setProfile)
      .catch((err) => setError(err.message));
  }

  async function handleSaved() {
    setEditing(null);
    await loadProfile();
    refreshUser(); // keeps the name in the navbar up to date
  }

  function editButton(section) {
    if (editing === section) return null;
    return (
      <button
        type="button"
        className="secondary"
        onClick={() => setEditing(section)}
      >
        Edit
      </button>
    );
  }

  useEffect(() => {
    loadProfile();
    api
      .get("/lookup/zones")
      .then(setZones)
      .catch(() => {});
  }, []);

  if (error) return <p className="page error">{error}</p>;
  if (!profile) return <p className="page">Loading...</p>;

  return (
    <main className="page">
      <div className="card-header">
        <h1>
          {profile.FirstName} {profile.LastName}
        </h1>
        <StatusBadge status={profile.VerificationStatus} />
      </div>

      {profile.VerificationStatus === "Rejected" && (
        <p className="error">Administrator's note: {profile.RejectionNote}</p>
      )}

      <div className="detail-grid">
        <section className="card">
          <div className="card-header">
            <h2>Details</h2>
            {editButton("details")}
          </div>
          {editing === "details" ? (
            <DetailsForm
              profile={profile}
              onSaved={handleSaved}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <>
              <p>Email: {profile.Email}</p>
              <p>Phone: {profile.phones.join(", ")}</p>
              {profile.BusinessName ? (
                <p>
                  Independent: {profile.BusinessName} (${profile.HourlyRate}/hr)
                </p>
              ) : (
                <p>
                  Carrier: {profile.CarrierName} (employee #{profile.EmployeeNo}
                  )
                </p>
              )}
              <p>Experience: {profile.YearsExperience} years</p>
              <p>Joined: {formatDay(profile.DateJoined)}</p>
              {profile.ReviewedOn && (
                <p>
                  Reviewed by an administrator: {formatDay(profile.ReviewedOn)}
                </p>
              )}
            </>
          )}
        </section>

        <section className="card">
          <h2>Availability</h2>
          <AvailabilityForm
            profile={profile}
            zones={zones}
            onSaved={loadProfile}
          />
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Skills</h2>
            {editButton("skills")}
          </div>
          {editing === "skills" ? (
            <SkillsForm
              profile={profile}
              onSaved={handleSaved}
              onCancel={() => setEditing(null)}
            />
          ) : profile.skills.length === 0 ? (
            <p className="muted">No skills listed.</p>
          ) : (
            <ul>
              {profile.skills.map((s) => (
                <li key={s.SkillID}>
                  {s.SkillName}
                  {s.CertifiedOn && (
                    <span className="muted">
                      {" "}
                      · certified {formatDay(s.CertifiedOn)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Zones I serve</h2>
            {editButton("zones")}
          </div>
          {editing === "zones" ? (
            <ZonesForm
              profile={profile}
              zones={zones}
              onSaved={handleSaved}
              onCancel={() => setEditing(null)}
            />
          ) : profile.zones.length === 0 ? (
            <p className="muted">No zones listed.</p>
          ) : (
            <ul>
              {profile.zones.map((z) => (
                <li key={z.ZoneCode}>
                  {z.ZoneCode} - {z.Region}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Reviews</h2>
        {profile.reviews.length === 0 ? (
          <p className="muted">No reviews yet.</p>
        ) : (
          <>
            <p>
              <strong>{profile.AvgRating} / 5</strong>{" "}
              <span className="muted">
                from {profile.reviews.length} review
                {profile.reviews.length === 1 ? "" : "s"}
              </span>
            </p>
            {profile.reviews.map((r) => (
              <div key={r.ReviewID} className="review">
                <p>
                  {"★".repeat(r.Rating)}
                  {"☆".repeat(5 - r.Rating)}{" "}
                  <span className="muted">
                    {r.Category} · {formatDay(r.ReviewDate)}
                  </span>
                </p>
                {r.Comment && <p>{r.Comment}</p>}
              </div>
            ))}
          </>
        )}
      </section>
    </main>
  );
}
