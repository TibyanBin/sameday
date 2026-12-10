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


// GET /api/admin/requests?status=Claimed   (no status = all)
router.get('/requests', async (req, res) => {
  const [results] = await pool.query('CALL sp_ListRequests(?)', [req.query.status || null]);
  res.json(results[0]);
});

// GET /api/admin/requests/:id/eligible-technicians   for the reassign dropdown
router.get('/requests/:id/eligible-technicians', async (req, res) => {
  const [results] = await pool.query('CALL sp_ListEligibleTechnicians(?)', [req.params.id]);
  res.json(results[0]);
});

// POST /api/admin/requests/:id/reassign   body: { technicianId }
router.post('/requests/:id/reassign', async (req, res) => {
  await pool.query('CALL sp_ReassignRequest(?, ?, ?)', [req.user.id, req.params.id, req.body.technicianId]);
  res.json({ requestId: Number(req.params.id), technicianId: req.body.technicianId });
});

// POST /api/admin/requests/:id/cancel
router.post('/requests/:id/cancel', async (req, res) => {
  await pool.query('CALL sp_AdminCancelRequest(?, ?)', [req.user.id, req.params.id]);
  res.json({ requestId: Number(req.params.id), status: 'Cancelled' });
});


// GET /api/admin/reports   response times, top technicians and fault sides in one response
router.get('/reports', async (req, res) => {
  const [times] = await pool.query('CALL sp_ReportResponseTimes()');
  const [top] = await pool.query('CALL sp_ReportTopTechnicians(?)', [10]);
  const [faults] = await pool.query('CALL sp_ReportFaultSides()');
  res.json({
    responseTimes: { overall: times[0][0], byCategory: times[1] },
    topTechnicians: top[0],
    faultSides: faults[0],
  });
});

export default router;
