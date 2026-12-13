import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../db.js';
import { signToken, requireAuth } from '../middleware/auth.js';

const router = Router();

// get a user and figure out their role. null if they don't exist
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
    // only technicians have a verification status
    ...(role === 'technician' && { verificationStatus: r.VerificationStatus }),
  };
}

// POST /api/auth/login   { email, password }
router.post('/login', async (req, res) => {
  const email = String(req.body.email ?? '').trim();
  const password = String(req.body.password ?? '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const [rows] = await pool.query('SELECT UserID, PasswordHash FROM USER WHERE Email = ?', [email]);

  // same message either way so people can't check which emails exist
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

// POST /api/auth/register
// Sign up as a customer or technician (admins are added in the database).
// Everyone: role, firstName, lastName, email, password, phones
// Customers also send preferredContact
// Technicians send techType, yearsExperience, zones, skills, and either
// businessName + hourlyRate or carrierName + employeeNo.
// Technicians start out Pending.
router.post('/register', async (req, res) => {
  const b = req.body;
  // turn everything into strings first so a number or object can't break .trim()
  const text = (value) => String(value ?? '').trim();
  const firstName = text(b.firstName);
  const lastName = text(b.lastName);
  const email = text(b.email);
  const password = typeof b.password === 'string' ? b.password : '';
  const phones = (Array.isArray(b.phones) ? b.phones : []).map(text).filter(Boolean);
  const businessName = text(b.businessName);
  const carrierName = text(b.carrierName);
  const employeeNo = text(b.employeeNo);
  const yearsExperience = Number(b.yearsExperience) || 0;
  const hourlyRate = Number(b.hourlyRate);
  const zones = (Array.isArray(b.zones) ? b.zones : []).map(text).filter(Boolean);
  const skills = (Array.isArray(b.skills) ? b.skills : []).map(Number).filter(Number.isInteger);

  // check the input first
  if (!['customer', 'technician'].includes(b.role)) {
    return res.status(400).json({ error: 'You can register as a customer or a technician.' });
  }
  if (!firstName || !lastName || !email) {
    return res.status(400).json({ error: 'First name, last name and email are required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  if (phones.length === 0) {
    return res.status(400).json({ error: 'At least one phone number is required.' });
  }
  if (b.role === 'customer' && b.preferredContact && !['Email', 'Phone', 'SMS'].includes(b.preferredContact)) {
    return res.status(400).json({ error: 'Choose Email, Phone or SMS.' });
  }
  if (b.role === 'technician') {
    if (!['independent', 'carrier'].includes(b.techType)) {
      return res.status(400).json({ error: 'Choose independent or carrier technician.' });
    }
    if (zones.length === 0) {
      return res.status(400).json({ error: 'Choose at least one zone you serve.' });
    }
    if (yearsExperience < 0 || yearsExperience > 80) {
      return res.status(400).json({ error: 'Enter your years of experience (0 or more).' });
    }
    if (b.techType === 'independent' && (!businessName || !(hourlyRate > 0 && hourlyRate < 10000))) {
      return res.status(400).json({ error: 'Business name and an hourly rate above 0 are required.' });
    }
    if (b.techType === 'carrier' && (!carrierName || !employeeNo)) {
      return res.status(400).json({ error: 'Carrier name and employee number are required.' });
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // one transaction, so if any insert fails nothing is saved
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      'INSERT INTO USER (FirstName, LastName, Email, PasswordHash) VALUES (?, ?, ?, ?)',
      [firstName, lastName, email, passwordHash]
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
        yearsExperience,
      ]);

      if (b.techType === 'independent') {
        await conn.query('INSERT INTO INDEPENDENT (UserID, BusinessName, HourlyRate) VALUES (?, ?, ?)', [
          userId,
          businessName,
          hourlyRate,
        ]);
      } else {
        await conn.query('INSERT INTO CARRIER_TECH (UserID, CarrierName, EmployeeNo) VALUES (?, ?, ?)', [
          userId,
          carrierName,
          employeeNo,
        ]);
      }

      for (const zone of [...new Set(zones)]) {
        await conn.query('INSERT INTO SERVES (TechnicianID, ZoneCode) VALUES (?, ?)', [userId, zone]);
      }
      for (const skillId of [...new Set(skills)]) {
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
    throw err; // index.js turns this into a 500
  } finally {
    conn.release();
  }
});

// GET /api/auth/me
// the client calls this when the page loads to stay logged in
router.get('/me', requireAuth, async (req, res) => {
  const user = await loadUser(req.user.id);
  if (!user) {
    return res.status(401).json({ error: 'This account no longer exists.' });
  }
  res.json({ user });
});

export default router;
