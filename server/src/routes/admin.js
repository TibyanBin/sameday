import { Router } from 'express';
import pool from '../db.js';
import { requireRole } from '../middleware/auth.js';

// All routes in this file are under /api/admin and only work for a
// logged-in administrator. The admin's UserID is req.user.id.
const router = Router();
router.use(requireRole('admin'));

// GET /api/admin   (placeholder: confirms the admin API is wired up)
router.get('/', async (req, res) => {
  const [rows] = await pool.query('SELECT AccessLevel FROM ADMINISTRATOR WHERE UserID = ?', [req.user.id]);
  res.json({ area: 'admin', userId: req.user.id, ready: true, ...rows[0] });
});

// ---------------------------------------------------------------------
// TODO (admin features): add routes below. Examples:
//   GET    /technicians?status=Pending     technicians waiting for review
//   POST   /technicians/:id/verify         approve
//   POST   /technicians/:id/reject         reject with a note
//   GET    /requests                       all requests
//   POST   /requests/:id/reassign          move the job to another technician
//   POST   /requests/:id/cancel            cancel any request
//   CRUD   /categories, /skills, /zones    manage the catalog
//   GET    /reports/...                    response times, top technicians
//
// Call stored procedures with:
//   const [results] = await pool.query('CALL ProcedureName(?, ?)', [a, b]);
//   const rows = results[0];   // first result set
// ---------------------------------------------------------------------

export default router;
