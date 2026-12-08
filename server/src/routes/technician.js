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

// ---------------------------------------------------------------------
// TODO (technician features): add routes below. Examples:
//   GET    /feed                    open requests I match (zone + skills)
//   POST   /requests/:id/claim      claim a request (first one wins)
//   GET    /jobs                    my jobs
//   GET    /jobs/:jobId             one job + request + status updates
//   POST   /jobs/:jobId/status      post En route / In progress / Completed
//   PATCH  /jobs/:jobId/fault-side  record Customer or Provider fault
//   PATCH  /availability            go on / off shift, update current zone
//   GET    /profile                 my skills, zones, rating
//
// Call stored procedures with:
//   const [results] = await pool.query('CALL ProcedureName(?, ?)', [a, b]);
//   const rows = results[0];   // first result set
// ---------------------------------------------------------------------

export default router;
