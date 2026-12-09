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

// GET /api/technician/jobs/:jobId   one of my jobs with its status updates and photos
router.get('/jobs/:jobId', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetJobDetail(?, ?)', [req.user.id, req.params.jobId]);
  res.json({
    ...results[0][0],
    updates: results[1],
    photos: results[2].map((row) => row.Photo),
  });
});

// POST /api/technician/jobs/:jobId/status   body: { status, note }
router.post('/jobs/:jobId/status', async (req, res) => {
  const { status, note } = req.body;
  const [results] = await pool.query('CALL sp_AddStatusUpdate(?, ?, ?, ?)', [
    req.user.id,
    req.params.jobId,
    status,
    note || null,
  ]);
  res.status(201).json(results[0][0]);
});

// PATCH /api/technician/jobs/:jobId/fault-side   body: { faultSide: 'Customer' | 'Provider' }
router.patch('/jobs/:jobId/fault-side', async (req, res) => {
  await pool.query('CALL sp_SetFaultSide(?, ?, ?)', [req.user.id, req.params.jobId, req.body.faultSide || null]);
  res.json({ faultSide: req.body.faultSide });
});

// ---------------------------------------------------------------------
// TODO (technician features): add routes below. Examples:
//   PATCH  /availability            go on / off shift, update current zone
//   GET    /profile                 my skills, zones, rating
//
// Call stored procedures with:
//   const [results] = await pool.query('CALL ProcedureName(?, ?)', [a, b]);
//   const rows = results[0];   // first result set
// ---------------------------------------------------------------------

export default router;
