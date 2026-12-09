import { Router } from 'express';
import pool from '../db.js';
import { requireRole } from '../middleware/auth.js';

// All routes in this file are under /api/customer and only work for a
// logged-in customer. The customer's UserID is req.user.id.
const router = Router();
router.use(requireRole('customer'));

// GET /api/customer   (placeholder: confirms the customer API is wired up)
router.get('/', (req, res) => {
  res.json({ area: 'customer', userId: req.user.id, ready: true });
});
// GET /api/customer/profile   my details, phone numbers and saved addresses
router.get('/profile', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetCustomerProfile(?)', [req.user.id]);
  res.json({
    ...results[0][0],
    phones: results[1].map((row) => row.Phone),
    addresses: results[2],
  });
});
// ---------------------------------------------------------------------
// TODO (customer features): add routes below. Examples:
//   GET    /addresses             list my saved addresses
//   POST   /addresses             add an address
//   GET    /requests              my requests with status
//   POST   /requests              submit a request (then run matching)
//   GET    /requests/:id          one request + job + status updates
//   POST   /requests/:id/cancel   cancel my request
//   POST   /jobs/:jobId/payment   record payment for a completed job
//   POST   /jobs/:jobId/review    leave a review for a completed job
//
// Call stored procedures with:
//   const [results] = await pool.query('CALL ProcedureName(?, ?)', [a, b]);
//   const rows = results[0];   // first result set
// ---------------------------------------------------------------------

export default router;
