import express from 'express';
import cors from 'cors';
import pool from './db.js';
import authRoutes from './routes/auth.js';
import lookupRoutes from './routes/lookup.js';

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing from server/.env. See server/.env.example.');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

// Health check: proves the server is up and can reach the SameDay database.
app.get('/api/health', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT COUNT(*) AS tables
         FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'`
    );
    res.json({ server: 'ok', database: 'connected', tables: rows[0].tables });
  } catch (err) {
    res.status(500).json({ server: 'ok', database: 'error', message: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/lookup', lookupRoutes);
// Role routes (customer, technician, admin) get mounted here in the next step.

// Unknown /api URL
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No API route for ${req.method} ${req.originalUrl}` });
});

// Any error thrown in a route ends up here. A trigger's SIGNAL message
// (SQLSTATE 45000) is a business-rule error, so show it to the user.
app.use((err, req, res, next) => {
  if (err.sqlState === '45000') {
    return res.status(400).json({ error: err.sqlMessage });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`SameDay API running on http://localhost:${PORT}`);
});
