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


// ---------------------------------------------------------------------
// Catalog: categories, skills, zones. The lists come from /api/lookup/*;
// these routes add, edit and delete.
// ---------------------------------------------------------------------

// Showing better messages for "still in use" (1451), "duplicate" (1062) and "missing skill" (1452) MySQL errors.
function catalogError(err, res, inUseMessage) {
  if (err.errno === 1451) return res.status(400).json({ error: inUseMessage });
  if (err.errno === 1062) return res.status(400).json({ error: 'That name or code already exists.' });
  if (err.errno === 1452) return res.status(400).json({ error: 'A chosen skill no longer exists. Reload the page.' });
  throw err;
}

function categoryProblem(b) {
  if (!b.name?.trim()) return 'Category name is required.';
  if (b.typicalSide && !['Customer', 'Provider'].includes(b.typicalSide))
    return 'Typical side must be Customer or Provider.';
  if (!Array.isArray(b.skillIds)) return 'Required skills must be a list.';
  return null;
}

// Replace a category's required skills (call inside a transaction).
async function saveRequiredSkills(conn, categoryId, skillIds) {
  await conn.query('DELETE FROM REQUIRES WHERE CategoryID = ?', [categoryId]);
  // no skills means any technician in the zone can take it
  if (skillIds.length === 0) return;
  await conn.query('INSERT INTO REQUIRES (CategoryID, SkillID) VALUES ?', [
    skillIds.map((skillId) => [categoryId, skillId]),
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
  if (!skillName?.trim()) return res.status(400).json({ error: 'Skill name is required.' });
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
  if (!skillName?.trim()) return res.status(400).json({ error: 'Skill name is required.' });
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
  const region = req.body.region?.trim();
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
  const region = req.body.region?.trim();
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
