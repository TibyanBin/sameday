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

// PUT /api/customer/profile   body: { firstName, lastName, preferredContact, phones }
router.put('/profile', async (req, res) => {
  const firstName = String(req.body.firstName ?? '').trim();
  const lastName = String(req.body.lastName ?? '').trim();
  const { preferredContact } = req.body;
  const phones = (Array.isArray(req.body.phones) ? req.body.phones : [])
    .map((p) => String(p).trim())
    .filter(Boolean);

  if (!firstName || !lastName) {
    return res.status(400).json({ error: 'First and last name are required.' });
  }
  if (!['Email', 'Phone', 'SMS'].includes(preferredContact)) {
    return res.status(400).json({ error: 'Choose Email, Phone or SMS.' });
  }
  if (phones.some((p) => p.length > 20)) {
    return res.status(400).json({ error: 'Phone numbers can be at most 20 characters.' });
  }

  await pool.query('CALL sp_UpdateCustomerProfile(?, ?, ?, ?, ?)', [
    req.user.id,
    firstName,
    lastName,
    preferredContact,
    JSON.stringify(phones),
  ]);
  res.json({ saved: true });
});

// Add (addressNo = null) or edit an address. body: { street, unit, city, postalCode }
async function saveAddress(req, res, addressNo) {
  const street = String(req.body.street ?? '').trim();
  const unit = String(req.body.unit ?? '').trim();
  const city = String(req.body.city ?? '').trim();
  const postalCode = String(req.body.postalCode ?? '').trim();

  if (!street || !city || !postalCode) {
    return res.status(400).json({ error: 'Street, city and postal code are required.' });
  }
  if (street.length > 100 || unit.length > 10 || city.length > 50 || postalCode.length > 10) {
    return res.status(400).json({ error: 'One of the address fields is too long.' });
  }

  const [results] = await pool.query('CALL sp_SaveAddress(?, ?, ?, ?, ?, ?)', [
    req.user.id,
    addressNo,
    street,
    unit || null,
    city,
    postalCode,
  ]);
  res.status(addressNo === null ? 201 : 200).json(results[0][0]);
}

router.post('/addresses', (req, res) => saveAddress(req, res, null));
router.put('/addresses/:no', (req, res) => saveAddress(req, res, req.params.no));

// DELETE /api/customer/addresses/:no
router.delete('/addresses/:no', async (req, res) => {
  await pool.query('CALL sp_DeleteAddress(?, ?)', [req.user.id, req.params.no]);
  res.json({ deleted: true });
});

// ---------------------------------------------------------------------
// Service requests
// ---------------------------------------------------------------------

// GET /api/customer/requests   my requests with status
router.get('/requests', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetMyRequests(?)', [req.user.id]);
  res.json(results[0]);
});

// POST /api/customer/requests   submit a request and notify matching technicians
// body: { addressNo, categoryId, priority, preferredTime: 'YYYY-MM-DDTHH:MM', description }
router.post('/requests', async (req, res) => {
  const { addressNo, categoryId, priority } = req.body;
  const preferredTime = String(req.body.preferredTime ?? '');
  const description = String(req.body.description ?? '').trim();

  if (!addressNo || !categoryId) {
    return res.status(400).json({ error: 'Choose a category and an address.' });
  }
  if (!['Low', 'Medium', 'High'].includes(priority)) {
    return res.status(400).json({ error: 'Choose Low, Medium or High priority.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(preferredTime)) {
    return res.status(400).json({ error: 'Choose a preferred date and time.' });
  }
  if (description.length > 500) {
    return res.status(400).json({ error: 'Description can be at most 500 characters.' });
  }

  const [results] = await pool.query('CALL sp_SubmitRequest(?, ?, ?, ?, ?, ?)', [
    req.user.id,
    addressNo,
    categoryId,
    priority,
    preferredTime.replace('T', ' '),
    description || null,
  ]);
  res.status(201).json(results[0][0]);
});

// True if an administrator cancelled this request (logged in INTERVENES).
async function cancelledByAdmin(requestId) {
  const [rows] = await pool.query("SELECT 1 FROM INTERVENES WHERE RequestID = ? AND ActionType = 'Cancel' LIMIT 1", [
    requestId,
  ]);
  return rows.length > 0;
}

// GET /api/customer/requests/:id   one request with job, updates and technician
router.get('/requests/:id', async (req, res) => {
  const [results] = await pool.query('CALL sp_GetMyRequestDetail(?, ?)', [req.user.id, req.params.id]);
  const request = results[0][0];
  res.json({
    ...request,
    cancelledByAdmin: request?.Status === 'Cancelled' && (await cancelledByAdmin(request.RequestID)),
    updates: results[1],
    skills: results[2].map((row) => row.SkillName),
  });
});

// POST /api/customer/requests/:id/cancel
router.post('/requests/:id/cancel', async (req, res) => {
  await pool.query('CALL sp_CancelMyRequest(?, ?)', [req.user.id, req.params.id]);
  res.json({ cancelled: true });
});

// POST /api/customer/requests/:id/payment   body: { method }  (the amount is the technician's price)
router.post('/requests/:id/payment', async (req, res) => {
  const { method } = req.body;

  if (!['Credit card', 'Debit', 'Cash', 'E-transfer'].includes(method)) {
    return res.status(400).json({ error: 'Choose a payment method.' });
  }

  await pool.query('CALL sp_RecordPayment(?, ?, ?)', [req.user.id, req.params.id, method]);
  res.status(201).json({ saved: true });
});

// POST /api/customer/requests/:id/review   body: { rating, comment }
router.post('/requests/:id/review', async (req, res) => {
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment ?? '').trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Choose a rating from 1 to 5.' });
  }
  if (comment.length > 500) {
    return res.status(400).json({ error: 'Comment can be at most 500 characters.' });
  }

  await pool.query('CALL sp_AddReview(?, ?, ?, ?)', [req.user.id, req.params.id, rating, comment || null]);
  res.status(201).json({ saved: true });
});

export default router;