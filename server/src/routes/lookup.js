import { Router } from 'express';
import pool from '../db.js';

// Read-only lists used to fill dropdowns and checkboxes on every role's pages.
// Public: the registration page needs zones and skills before anyone logs in.
const router = Router();

// GET /api/lookup/zones
router.get('/zones', async (req, res) => {
  const [rows] = await pool.query('SELECT ZoneCode, Region, Province FROM ZONE ORDER BY ZoneCode');
  res.json(rows);
});

// GET /api/lookup/skills
router.get('/skills', async (req, res) => {
  const [rows] = await pool.query('SELECT SkillID, SkillName, Description FROM SKILL ORDER BY SkillName');
  res.json(rows);
});

// GET /api/lookup/categories   (each category includes the skills it requires;
// categories that need no skills, like Other, come last)
router.get('/categories', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.CategoryID, c.Name, c.Description, c.TypicalSide,
            s.SkillID, s.SkillName
       FROM CATEGORY c
       LEFT JOIN REQUIRES r ON r.CategoryID = c.CategoryID
       LEFT JOIN SKILL    s ON s.SkillID    = r.SkillID
      ORDER BY NOT EXISTS (SELECT 1 FROM REQUIRES r2 WHERE r2.CategoryID = c.CategoryID), c.Name, s.SkillName`
  );

  const byId = new Map();
  for (const r of rows) {
    if (!byId.has(r.CategoryID)) {
      byId.set(r.CategoryID, {
        CategoryID: r.CategoryID,
        Name: r.Name,
        Description: r.Description,
        TypicalSide: r.TypicalSide,
        RequiredSkills: [],
      });
    }
    if (r.SkillID) byId.get(r.CategoryID).RequiredSkills.push({ SkillID: r.SkillID, SkillName: r.SkillName });
  }
  res.json([...byId.values()]);
});

export default router;
