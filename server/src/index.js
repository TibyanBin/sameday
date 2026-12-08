import express from 'express';
import cors from 'cors';
import pool from './db.js';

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

// Route files (auth, customer, technician, admin, lookup) get mounted here
// as they are written, e.g. app.use('/api/auth', authRoutes);

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`SameDay API running on http://localhost:${PORT}`);
});
