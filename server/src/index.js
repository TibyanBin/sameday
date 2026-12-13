import express from 'express';
import cors from 'cors';
import pool from './db.js';
import authRoutes from './routes/auth.js';
import lookupRoutes from './routes/lookup.js';
import customerRoutes from './routes/customer.js';
import technicianRoutes from './routes/technician.js';
import adminRoutes from './routes/admin.js';

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing from server/.env. See server/.env.example.');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

// routes read req.body, so make sure it's always an object even if nothing was sent
app.use((req, res, next) => {
  if (!req.body || typeof req.body !== 'object') req.body = {};
  next();
});

// quick check that the server is running and can talk to MySQL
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
app.use('/api/customer', customerRoutes);
app.use('/api/technician', technicianRoutes);
app.use('/api/admin', adminRoutes);

// 404 for anything else under /api
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No API route for ${req.method} ${req.originalUrl}` });
});

// MySQL errors that just mean the input was bad, not that the server broke
const BAD_INPUT = {
  1048: 'A required value is missing.',
  1062: 'That already exists.',
  1264: 'One of the numbers is too big.',
  1265: 'One of the values is not valid.',
  1292: 'One of the values is not valid.',
  1366: 'One of the values is not valid.',
  1406: 'One of the values is too long.',
  1452: 'Something you picked does not exist anymore. Reload the page.',
  3819: 'One of the values is not allowed.',
};

// errors from the routes end up here. 45000 is our own SIGNAL from a
// trigger/procedure so the message is safe to show on the page
app.use((err, req, res, next) => {
  if (err.sqlState === '45000') {
    return res.status(400).json({ error: err.sqlMessage });
  }
  if (BAD_INPUT[err.errno]) {
    return res.status(400).json({ error: BAD_INPUT[err.errno] });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request was not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The request is too large.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`SameDay API running on http://localhost:${PORT}`);
});
