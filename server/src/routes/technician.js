import { Router } from 'express';
import pool from '../db.js';
import { requireRole } from '../middleware/auth.js';

// All routes in this file are under /api/technician and only work for a
// logged-in technician. The technician's UserID is req.user.id.
//
// Pending and Rejected technicians can log in and see their profile, but
// must not see or claim jobs: check VerificationStatus = 'Verified' in the
// job routes / stored procedures (the JOB trigger also blocks claims).
const router = Router();
router.use(requireRole('technician'));

// GET /api/technician   (placeholder: confirms the technician API is wired up)
router.get('/', async (req, res) => {
  const [rows] = await pool.query('SELECT VerificationStatus, IsAvailable FROM TECHNICIAN WHERE UserID = ?', [
    req.user.id,
  ]);
  res.json({ area: 'technician', userId: req.user.id, ready: true, ...rows[0] });
});

// GET /api/technician/feed   open requests I can claim
router.get('/feed', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetJobFeed(?)', [req.user.id]);
  res.json(results[0]);
});

// POST /api/technician/requests/:id/claim   first technician to claim gets the job
router.post('/requests/:id/claim', async (req, res) => {
  const [results] = await pool.query('CALL sp_ClaimJob(?, ?)', [req.user.id, req.params.id]);
  res.status(201).json(results[0][0]);
});

// GET /api/technician/jobs   jobs I have claimed
router.get('/jobs', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetMyJobs(?)', [req.user.id]);
  res.json(results[0]);
});

// True if an administrator cancelled this request (logged in INTERVENES).
async function cancelledByAdmin(requestId) {
  const [rows] = await pool.query("SELECT 1 FROM INTERVENES WHERE RequestID = ? AND ActionType = 'Cancel' LIMIT 1", [
    requestId,
  ]);
  return rows.length > 0;
}

// GET /api/technician/jobs/:jobId   one of my jobs with its status updates and photos
router.get('/jobs/:jobId', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetJobDetail(?, ?)', [req.user.id, req.params.jobId]);
  const job = results[0][0];
  res.json({
    ...job,
    cancelledByAdmin: job?.Status === 'Cancelled' && (await cancelledByAdmin(job.RequestID)),
    updates: results[1],
    photos: results[2].map((row) => row.Photo),
  });
});

// POST /api/technician/jobs/:jobId/status   body: { status, note, price }
// price is only needed when the status is Completed
router.post('/jobs/:jobId/status', async (req, res) => {
  const { status, note } = req.body;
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
  await pool.query('CALL sp_SetFaultSide(?, ?, ?)', [req.user.id, req.params.jobId, req.body.faultSide || null]);
  res.json({ faultSide: req.body.faultSide });
});

// GET /api/technician/profile   my details, skills, zones and reviews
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
  await pool.query('CALL sp_UpdateTechDetails(?, ?, ?, ?, ?, ?, ?)', [
    req.user.id,
    b.firstName,
    b.lastName,
    Number(b.yearsExperience),
    b.businessName || null,
    b.hourlyRate || null,
    JSON.stringify(Array.isArray(b.phones) ? b.phones : []),
  ]);
  res.json({ ok: true });
});

// PUT /api/technician/profile/skills   body: { skills: [{ skillId, certifiedOn }] }
router.put('/profile/skills', async (req, res) => {
  const skills = Array.isArray(req.body.skills) ? req.body.skills : [];
  await pool.query('CALL sp_SetTechSkills(?, ?)', [req.user.id, JSON.stringify(skills)]);
  res.json({ ok: true });
});

// PUT /api/technician/profile/zones   body: { zones: ['T2N', 'T3A'] }
router.put('/profile/zones', async (req, res) => {
  const zones = Array.isArray(req.body.zones) ? req.body.zones : [];
  await pool.query('CALL sp_SetTechZones(?, ?)', [req.user.id, JSON.stringify(zones)]);
  res.json({ ok: true });
});

// PATCH /api/technician/availability   body: { isAvailable, currentZone }
router.patch('/availability', async (req, res) => {
  const { isAvailable, currentZone } = req.body;
  await pool.query('CALL sp_SetAvailability(?, ?, ?)', [req.user.id, Boolean(isAvailable), currentZone || null]);
  res.json({ isAvailable: Boolean(isAvailable), currentZone: currentZone || null });
});

export default router;
