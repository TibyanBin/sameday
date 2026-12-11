import mysql from 'mysql2/promise';

// One shared pool of MySQL connections for the whole server.
// Settings come from server/.env (loaded by `node --env-file=.env`).
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  // On macOS/Linux, connecting through MySQL's local socket file avoids the
  // caching_sha2_password TLS requirement. Leave DB_SOCKET empty on Windows.
  socketPath: process.env.DB_SOCKET || undefined,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // Windows: lets mysql2 fetch MySQL's public key for login (safe on localhost)
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  waitForConnections: true,
  connectionLimit: 10,
});

export default pool;
