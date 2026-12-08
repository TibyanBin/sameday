import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../db.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = Router();

// ---------------------------------------------------------------------
// Helper: load a user's profile and work out their role.
// Returns null if the user doesn't exist.
// ---------------------------------------------------------------------
async function loadUser(userId) {
  const [rows] = await pool.query(
    `SELECT u.UserID, u.FirstName, u.LastName, u.Email,
            c.UserID AS IsCustomer,
            a.UserID AS IsAdmin,
            t.UserID AS IsTechnician,
            t.VerificationStatus
       FROM USER u
       LEFT JOIN CUSTOMER      c ON c.UserID = u.UserID
       LEFT JOIN ADMINISTRATOR a ON a.UserID = u.UserID
       LEFT JOIN TECHNICIAN    t ON t.UserID = u.UserID
      WHERE u.UserID = ?`,
    [userId]
  );
  if (rows.length === 0) return null;

  const r = rows[0];
  const role = r.IsCustomer ? 'customer' : r.IsAdmin ? 'admin' : r.IsTechnician ? 'technician' : null;

  return {
    id: r.UserID,
    firstName: r.FirstName,
    lastName: r.LastName,
    email: r.Email,
    role,
    // Only technicians have a verification status (Pending / Verified / Rejected)
    ...(role === 'technician' && { verificationStatus: r.VerificationStatus }),
  };
}

// ---------------------------------------------------------------------
// POST /api/auth/login   { email, password }
// ---------------------------------------------------------------------
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const [rows] = await pool.query('SELECT UserID, PasswordHash FROM USER WHERE Email = ?', [email.trim()]);

  // Same message for "no such email" and "wrong password", so the login
  // form doesn't reveal which emails have accounts.
  const ok = rows.length > 0 && (await bcrypt.compare(password, rows[0].PasswordHash));
  if (!ok) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  const user = await loadUser(rows[0].UserID);
  if (!user.role) {
    return res.status(403).json({ error: 'This account has no role assigned.' });
  }

  res.json({ token: signToken(user), user });
});

// ---------------------------------------------------------------------
// POST /api/auth/register
// Customers and technicians can sign up. Administrators cannot.
//
// Shared fields:  role ('customer' | 'technician'), firstName, lastName,
//                 email, password, phones (array of strings)
// Customer:       preferredContact ('Email' | 'Phone' | 'SMS')
// Technician:     techType ('independent' | 'carrier'), yearsExperience,
//                 zones (array of ZoneCode, at least one),
//                 skills (array of SkillID),
//                 businessName + hourlyRate   (independent)
//                 carrierName  + employeeNo   (carrier)
// New technicians start as Pending until an administrator reviews them.
// ---------------------------------------------------------------------
router.post('/register', async (req, res) => {
  const b = req.body;
  const phones = (b.phones || []).map((p) => String(p).trim()).filter(Boolean);

  // ---- validation ----
  if (!['customer', 'technician'].includes(b.role)) {
    return res.status(400).json({ error: 'You can register as a customer or a technician.' });
  }
  if (!b.firstName?.trim() || !b.lastName?.trim() || !b.email?.trim()) {
    return res.status(400).json({ error: 'First name, last name and email are required.' });
  }
  if (!b.password || b.password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  if (phones.length === 0) {
    return res.status(400).json({ error: 'At least one phone number is required.' });
  }
  if (b.role === 'technician') {
    if (!['independent', 'carrier'].includes(b.techType)) {
      return res.status(400).json({ error: 'Choose independent or carrier technician.' });
    }
    if (!Array.isArray(b.zones) || b.zones.length === 0) {
      return res.status(400).json({ error: 'Choose at least one zone you serve.' });
    }
    if (b.techType === 'independent' && (!b.businessName?.trim() || !(Number(b.hourlyRate) > 0))) {
      return res.status(400).json({ error: 'Business name and an hourly rate above 0 are required.' });
    }
    if (b.techType === 'carrier' && (!b.carrierName?.trim() || !b.employeeNo?.trim())) {
      return res.status(400).json({ error: 'Carrier name and employee number are required.' });
    }
  }

  const passwordHash = await bcrypt.hash(b.password, 10);

  // ---- insert everything in one transaction: all rows or none ----
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      'INSERT INTO USER (FirstName, LastName, Email, PasswordHash) VALUES (?, ?, ?, ?)',
      [b.firstName.trim(), b.lastName.trim(), b.email.trim(), passwordHash]
    );
    const userId = result.insertId;

    for (const phone of [...new Set(phones)]) {
      await conn.query('INSERT INTO USER_PHONE (UserID, Phone) VALUES (?, ?)', [userId, phone]);
    }

    if (b.role === 'customer') {
      await conn.query('INSERT INTO CUSTOMER (UserID, PreferredContact) VALUES (?, ?)', [
        userId,
        b.preferredContact || 'Email',
      ]);
    } else {
      await conn.query('INSERT INTO TECHNICIAN (UserID, YearsExperience) VALUES (?, ?)', [
        userId,
        Number(b.yearsExperience) || 0,
      ]);

      if (b.techType === 'independent') {
        await conn.query('INSERT INTO INDEPENDENT (UserID, BusinessName, HourlyRate) VALUES (?, ?, ?)', [
          userId,
          b.businessName.trim(),
          Number(b.hourlyRate),
        ]);
      } else {
        await conn.query('INSERT INTO CARRIER_TECH (UserID, CarrierName, EmployeeNo) VALUES (?, ?, ?)', [
          userId,
          b.carrierName.trim(),
          b.employeeNo.trim(),
        ]);
      }

      for (const zone of [...new Set(b.zones)]) {
        await conn.query('INSERT INTO SERVES (TechnicianID, ZoneCode) VALUES (?, ?)', [userId, zone]);
      }
      for (const skillId of [...new Set(b.skills || [])]) {
        await conn.query('INSERT INTO HAS_SKILL (TechnicianID, SkillID) VALUES (?, ?)', [userId, skillId]);
      }
    }

    await conn.commit();

    const user = await loadUser(userId);
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY' && err.message.includes('Email')) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    if (err.code === 'ER_DUP_ENTRY' && err.message.includes('CarrierName')) {
      return res.status(409).json({ error: 'That employee number is already registered for this carrier.' });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ error: 'One of the selected zones or skills does not exist.' });
    }
    throw err; // anything else becomes a 500 (handled in index.js)
  } finally {
    conn.release();
  }
});

// ---------------------------------------------------------------------
// GET /api/auth/me   (requires login)
// Returns the logged-in user's profile. The client calls this on page
// load to restore a saved login.
// ---------------------------------------------------------------------
router.get('/me', requireAuth, async (req, res) => {
  const user = await loadUser(req.user.id);
  if (!user) {
    return res.status(401).json({ error: 'This account no longer exists.' });
  }
  res.json({ user });
});

export default router;
