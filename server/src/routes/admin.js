import { Router } from 'express';
import pool from '../db.js';
import { requireRole } from '../middleware/auth.js';

// /api/admin routes, admins only. req.user.id is their UserID
const router = Router();
router.use(requireRole('admin'));

// GET /api/admin   just a test route
router.get('/', async (req, res) => {
  const [rows] = await pool.query('SELECT AccessLevel FROM ADMINISTRATOR WHERE UserID = ?', [req.user.id]);
  res.json({ area: 'admin', userId: req.user.id, ready: true, ...rows[0] });
});

// GET /api/admin/dashboard   counts + last few admin actions
router.get('/dashboard', async (req, res) => {
  const [results] = await pool.query('CALL sp_AdminDashboard()');
  res.json({ ...results[0][0], recentActions: results[1] });
});

// GET /api/admin/technicians?status=Pending   (no status = all)
router.get('/technicians', async (req, res) => {
  const [results] = await pool.query('CALL sp_ListTechnicians(?)', [req.query.status ? String(req.query.status) : null]);
  res.json(results[0]);
});

// POST /api/admin/technicians/:id/review   body: { decision: 'Verified' | 'Rejected', note }
router.post('/technicians/:id/review', async (req, res) => {
  const decision = String(req.body.decision ?? '');
  const note = req.body.note ? String(req.body.note) : null;
  await pool.query('CALL sp_ReviewTechnician(?, ?, ?, ?)', [req.user.id, req.params.id, decision, note]);
  res.json({ technicianId: Number(req.params.id), decision });
});


// GET /api/admin/requests?status=Claimed   (no status = all)
router.get('/requests', async (req, res) => {
  const [results] = await pool.query('CALL sp_ListRequests(?)', [req.query.status ? String(req.query.status) : null]);
  res.json(results[0]);
});

// GET /api/admin/requests/:id/eligible-technicians   techs for the reassign dropdown
router.get('/requests/:id/eligible-technicians', async (req, res) => {
  const [results] = await pool.query('CALL sp_ListEligibleTechnicians(?)', [req.params.id]);
  res.json(results[0]);
});

// POST /api/admin/requests/:id/reassign   body: { technicianId }
router.post('/requests/:id/reassign', async (req, res) => {
  const technicianId = Number.isInteger(Number(req.body.technicianId)) ? Number(req.body.technicianId) : null;
  if (!technicianId) return res.status(400).json({ error: 'Choose a technician.' });
  await pool.query('CALL sp_ReassignRequest(?, ?, ?)', [req.user.id, req.params.id, technicianId]);
  res.json({ requestId: Number(req.params.id), technicianId });
});

// POST /api/admin/requests/:id/cancel
router.post('/requests/:id/cancel', async (req, res) => {
  await pool.query('CALL sp_AdminCancelRequest(?, ?)', [req.user.id, req.params.id]);
  res.json({ requestId: Number(req.params.id), status: 'Cancelled' });
});


// GET /api/admin/reports   all three reports at once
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


// Catalogue (categories, skills, zones). Reading them is in lookup.js, this is add/edit/delete

// nicer messages for the MySQL errors we expect: 1451 in use, 1062 duplicate, 1452 bad skill
function catalogError(err, res, inUseMessage) {
  if (err.errno === 1451) return res.status(400).json({ error: inUseMessage });
  if (err.errno === 1062) return res.status(400).json({ error: 'That name or code already exists.' });
  if (err.errno === 1452) return res.status(400).json({ error: 'A chosen skill no longer exists. Reload the page.' });
  throw err;
}

function categoryProblem(b) {
  if (typeof b.name !== 'string' || !b.name.trim()) return 'Category name is required.';
  if (b.description != null && typeof b.description !== 'string') return 'Description must be text.';
  if (b.typicalSide && !['Customer', 'Provider'].includes(b.typicalSide))
    return 'Typical side must be Customer or Provider.';
  if (!Array.isArray(b.skillIds)) return 'Required skills must be a list.';
  if (b.skillIds.some((id) => !Number.isInteger(Number(id)))) return 'One of the required skills does not exist.';
  return null;
}

// replace the skills a category needs. call this inside a transaction
async function saveRequiredSkills(conn, categoryId, skillIds) {
  await conn.query('DELETE FROM REQUIRES WHERE CategoryID = ?', [categoryId]);
  // no skills means any technician in the zone can take it
  if (skillIds.length === 0) return;
  await conn.query('INSERT INTO REQUIRES (CategoryID, SkillID) VALUES ?', [
    [...new Set(skillIds.map(Number))].map((skillId) => [categoryId, skillId]),
  ]);
}

// POST /api/admin/categories   body: { name, description, typicalSide, skillIds: [..] }
router.post('/categories', async (req, res) => {
  const b = req.body;
  const problem = categoryProblem(b);
  if (problem) return res.status(400).json({ error: problem });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'INSERT INTO CATEGORY (Name, Description, TypicalSide) VALUES (?, ?, ?)',
      [b.name.trim(), b.description?.trim() || null, b.typicalSide || null]
    );
    await saveRequiredSkills(conn, result.insertId, b.skillIds);
    await conn.commit();
    res.status(201).json({ categoryId: result.insertId });
  } catch (err) {
    await conn.rollback();
    catalogError(err, res, 'Could not save the category.');
  } finally {
    conn.release();
  }
});

// PUT /api/admin/categories/:id   body: same as POST
router.put('/categories/:id', async (req, res) => {
  const b = req.body;
  const problem = categoryProblem(b);
  if (problem) return res.status(400).json({ error: problem });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      'UPDATE CATEGORY SET Name = ?, Description = ?, TypicalSide = ? WHERE CategoryID = ?',
      [b.name.trim(), b.description?.trim() || null, b.typicalSide || null, req.params.id]
    );
    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Category not found.' });
    }
    await saveRequiredSkills(conn, req.params.id, b.skillIds);
    await conn.commit();
    res.json({ categoryId: Number(req.params.id) });
  } catch (err) {
    await conn.rollback();
    catalogError(err, res, 'Could not save the category.');
  } finally {
    conn.release();
  }
});

// DELETE /api/admin/categories/:id   (blocked if any request uses it)
router.delete('/categories/:id', async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM CATEGORY WHERE CategoryID = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Category not found.' });
    res.json({ deleted: true });
  } catch (err) {
    catalogError(err, res, "This category is used by existing requests, so it can't be deleted.");
  }
});


// POST /api/admin/skills   body: { skillName, description }
router.post('/skills', async (req, res) => {
  const { skillName, description } = req.body;
  if (typeof skillName !== 'string' || !skillName.trim()) return res.status(400).json({ error: 'Skill name is required.' });
  if (description != null && typeof description !== 'string') return res.status(400).json({ error: 'Description must be text.' });
  try {
    const [result] = await pool.query('INSERT INTO SKILL (SkillName, Description) VALUES (?, ?)', [
      skillName.trim(),
      description?.trim() || null,
    ]);
    res.status(201).json({ skillId: result.insertId });
  } catch (err) {
    catalogError(err, res, 'Could not save the skill.');
  }
});

// PUT /api/admin/skills/:id   body: { skillName, description }
router.put('/skills/:id', async (req, res) => {
  const { skillName, description } = req.body;
  if (typeof skillName !== 'string' || !skillName.trim()) return res.status(400).json({ error: 'Skill name is required.' });
  if (description != null && typeof description !== 'string') return res.status(400).json({ error: 'Description must be text.' });
  try {
    const [result] = await pool.query('UPDATE SKILL SET SkillName = ?, Description = ? WHERE SkillID = ?', [
      skillName.trim(),
      description?.trim() || null,
      req.params.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Skill not found.' });
    res.json({ skillId: Number(req.params.id) });
  } catch (err) {
    catalogError(err, res, 'Could not save the skill.');
  }
});

// DELETE /api/admin/skills/:id   (blocked while any category requires it)
router.delete('/skills/:id', async (req, res) => {
  const [usedBy] = await pool.query(
    `SELECT c.Name FROM REQUIRES r JOIN CATEGORY c ON c.CategoryID = r.CategoryID
      WHERE r.SkillID = ?`,
    [req.params.id]
  );
  if (usedBy.length > 0) {
    const names = usedBy.map((row) => row.Name).join(', ');
    return res.status(400).json({ error: `Required by: ${names}. Remove it from those categories first.` });
  }
  const [result] = await pool.query('DELETE FROM SKILL WHERE SkillID = ?', [req.params.id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Skill not found.' });
  res.json({ deleted: true });
});



// POST /api/admin/zones   body: { zoneCode, region, province }
router.post('/zones', async (req, res) => {
  const zoneCode = String(req.body.zoneCode || '').trim().toUpperCase();
  const region = String(req.body.region ?? '').trim();
  const province = String(req.body.province || '').trim().toUpperCase();
  if (!/^[A-Z]\d[A-Z]$/.test(zoneCode)) {
    return res.status(400).json({ error: 'Zone code must look like T2N (letter, digit, letter).' });
  }
  if (!region) return res.status(400).json({ error: 'Region is required.' });
  if (!/^[A-Z]{2}$/.test(province)) return res.status(400).json({ error: 'Province must be 2 letters, e.g. AB.' });
  try {
    await pool.query('INSERT INTO ZONE (ZoneCode, Region, Province) VALUES (?, ?, ?)', [zoneCode, region, province]);
    res.status(201).json({ zoneCode });
  } catch (err) {
    catalogError(err, res, 'Could not save the zone.');
  }
});

// PUT /api/admin/zones/:code   body: { region, province }   (the code itself can't change)
router.put('/zones/:code', async (req, res) => {
  const region = String(req.body.region ?? '').trim();
  const province = String(req.body.province || '').trim().toUpperCase();
  if (!region) return res.status(400).json({ error: 'Region is required.' });
  if (!/^[A-Z]{2}$/.test(province)) return res.status(400).json({ error: 'Province must be 2 letters, e.g. AB.' });
  const [result] = await pool.query('UPDATE ZONE SET Region = ?, Province = ? WHERE ZoneCode = ?', [
    region,
    province,
    req.params.code,
  ]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Zone not found.' });
  res.json({ zoneCode: req.params.code });
});

// DELETE /api/admin/zones/:code   (blocked while any customer address is in it)
router.delete('/zones/:code', async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM ZONE WHERE ZoneCode = ?', [req.params.code]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Zone not found.' });
    res.json({ deleted: true });
  } catch (err) {
    catalogError(err, res, "Customers have addresses in this zone, so it can't be deleted.");
  }
});

export default router;
