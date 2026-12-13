import mysql from 'mysql2/promise';

// MySQL connection pool, settings are in server/.env
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  // mac/linux: use the socket file, otherwise MySQL 8 complains about TLS.
  // leave DB_SOCKET blank on Windows
  socketPath: process.env.DB_SOCKET || undefined,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // needed on Windows to log in without the socket (fine since it is localhost)
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  waitForConnections: true,
  connectionLimit: 10,
  // keep dates as strings. Letting Node convert them made every time show
  // up an hour off
  dateStrings: true,
});

export default pool;
