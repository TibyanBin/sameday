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

// GET /api/admin/dashboard   headline counts + recent admin actions
router.get('/dashboard', async (req, res) => {
  const [results] = await pool.query('CALL sp_AdminDashboard()');
  res.json({ ...results[0][0], recentActions: results[1] });
});

// GET /api/admin/technicians?status=Pending   (no status = all)
router.get('/technicians', async (req, res) => {
  const [results] = await pool.query('CALL sp_ListTechnicians(?)', [req.query.status || null]);
  res.json(results[0]);
});

// POST /api/admin/technicians/:id/review   body: { decision: 'Verified' | 'Rejected', note }
router.post('/technicians/:id/review', async (req, res) => {
  const { decision, note } = req.body;
  await pool.query('CALL sp_ReviewTechnician(?, ?, ?, ?)', [req.user.id, req.params.id, decision, note || null]);
  res.json({ technicianId: Number(req.params.id), decision });
});

export default router;
