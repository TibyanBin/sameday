import { Router } from 'express';
import pool from '../db.js';
import { requireRole } from '../middleware/auth.js';

// /api/technician routes, technicians only. req.user.id is their UserID.
// Pending/rejected techs can still log in and see their profile, the
// procedures (and the JOB trigger) stop them from getting jobs.
const router = Router();
router.use(requireRole('technician'));

// GET /api/technician   just a test route
router.get('/', async (req, res) => {
  const [rows] = await pool.query('SELECT VerificationStatus, IsAvailable FROM TECHNICIAN WHERE UserID = ?', [
    req.user.id,
  ]);
  res.json({ area: 'technician', userId: req.user.id, ready: true, ...rows[0] });
});

// GET /api/technician/feed   job feed
router.get('/feed', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetJobFeed(?)', [req.user.id]);
  res.json(results[0]);
});

// POST /api/technician/requests/:id/claim   first one wins
router.post('/requests/:id/claim', async (req, res) => {
  const [results] = await pool.query('CALL sp_ClaimJob(?, ?)', [req.user.id, req.params.id]);
  res.status(201).json(results[0][0]);
});

// GET /api/technician/jobs
router.get('/jobs', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetMyJobs(?)', [req.user.id]);
  res.json(results[0]);
});

// did an admin cancel it? (checks INTERVENES)
async function cancelledByAdmin(requestId) {
  const [rows] = await pool.query("SELECT 1 FROM INTERVENES WHERE RequestID = ? AND ActionType = 'Cancel' LIMIT 1", [
    requestId,
  ]);
  return rows.length > 0;
}

// GET /api/technician/jobs/:jobId
router.get('/jobs/:jobId', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetJobDetail(?, ?)', [req.user.id, req.params.jobId]);
  const job = results[0][0];
  res.json({
    ...job,
    cancelledByAdmin: job?.Status === 'Cancelled' && (await cancelledByAdmin(job.RequestID)),
    updates: results[1],
  });
});

// POST /api/technician/jobs/:jobId/status   body: { status, note, price }
// price only matters for Completed
router.post('/jobs/:jobId/status', async (req, res) => {
  const { status } = req.body;
  const note = String(req.body.note ?? '').trim();
  if (!['En route', 'In progress', 'Completed'].includes(status)) {
    return res.status(400).json({ error: 'Status must be En route, In progress or Completed.' });
  }
  if (note.length > 255) {
    return res.status(400).json({ error: 'The note can be at most 255 characters.' });
  }
  const price =
    req.body.price === undefined || req.body.price === null || req.body.price === '' ? null : Number(req.body.price);
  if (price !== null && !(price >= 0 && price <= 999999.99)) {
    return res.status(400).json({ error: 'Enter a valid amount to charge.' });
  }
  const [results] = await pool.query('CALL sp_AddStatusUpdate(?, ?, ?, ?, ?)', [
    req.user.id,
    req.params.jobId,
    status,
    note || null,
    price,
  ]);
  res.status(201).json(results[0][0]);
});

// PATCH /api/technician/jobs/:jobId/fault-side   body: { faultSide: 'Customer' | 'Provider' }
router.patch('/jobs/:jobId/fault-side', async (req, res) => {
  const faultSide = req.body.faultSide ? String(req.body.faultSide) : null;
  await pool.query('CALL sp_SetFaultSide(?, ?, ?)', [req.user.id, req.params.jobId, faultSide]);
  res.json({ faultSide });
});

// GET /api/technician/profile
router.get('/profile', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetTechProfile(?)', [req.user.id]);
  res.json({
    ...results[0][0],
    skills: results[1],
    zones: results[2],
    reviews: results[3],
    phones: results[4].map((row) => row.Phone),
  });
});

// PUT /api/technician/profile   body: { firstName, lastName, yearsExperience, businessName, hourlyRate, phones }
router.put('/profile', async (req, res) => {
  const b = req.body;
  // NaN would break the SQL, so anything that isn't a number becomes null
  const toNumber = (value) => (value === '' || value === null || !Number.isFinite(Number(value)) ? null : Number(value));
  const phones = (Array.isArray(b.phones) ? b.phones : []).map((p) => String(p).trim());
  if (phones.some((p) => p.length > 20)) {
    return res.status(400).json({ error: 'Phone numbers can be at most 20 characters.' });
  }
  await pool.query('CALL sp_UpdateTechDetails(?, ?, ?, ?, ?, ?, ?)', [
    req.user.id,
    String(b.firstName ?? ''),
    String(b.lastName ?? ''),
    toNumber(b.yearsExperience),
    b.businessName ? String(b.businessName) : null,
    toNumber(b.hourlyRate),
    JSON.stringify(phones),
  ]);
  res.json({ ok: true });
});

// PUT /api/technician/profile/skills   body: { skills: [{ skillId, certifiedOn }] }
router.put('/profile/skills', async (req, res) => {
  const skills = Array.isArray(req.body.skills) ? req.body.skills : [];
  if (skills.some((s) => !Number.isInteger(Number(s?.skillId)))) {
    return res.status(400).json({ error: 'One of the selected skills does not exist.' });
  }
  await pool.query('CALL sp_SetTechSkills(?, ?)', [req.user.id, JSON.stringify(skills)]);
  res.json({ ok: true });
});

// PUT /api/technician/profile/zones   body: { zones: ['T2N', 'T3A'] }
router.put('/profile/zones', async (req, res) => {
  const zones = (Array.isArray(req.body.zones) ? req.body.zones : []).map((z) => String(z));
  await pool.query('CALL sp_SetTechZones(?, ?)', [req.user.id, JSON.stringify(zones)]);
  res.json({ ok: true });
});

// PATCH /api/technician/availability   body: { isAvailable, currentZone }
router.patch('/availability', async (req, res) => {
  const { isAvailable } = req.body;
  const currentZone = req.body.currentZone ? String(req.body.currentZone) : null;
  await pool.query('CALL sp_SetAvailability(?, ?, ?)', [req.user.id, Boolean(isAvailable), currentZone || null]);
  res.json({ isAvailable: Boolean(isAvailable), currentZone: currentZone || null });
});

export default router;
