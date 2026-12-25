/**
 * Pulse Fitness Hub - MySQL2 Connection Pool Configuration
 * Uses environment variables from .env (never hardcoded credentials).
 */

const fs = require('fs');
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || '127.0.0.1';
const isLocalHost = ['127.0.0.1', 'localhost', '::1'].includes(host);
const useSsl = process.env.DB_SSL === 'true';
const allowPublicKeyRetrieval =
  process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined
    ? process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
    : !useSsl && isLocalHost;

function buildSslConfig() {
  if (!useSsl) return null;
  const ssl = { rejectUnauthorized: true };

  if (process.env.DB_SSL_CA && process.env.DB_SSL_CA.trim()) {
    // Support escaped newlines when CA PEM is stored in an env var
    ssl.ca = process.env.DB_SSL_CA.replace(/\\n/g, '\n');
  } else if (process.env.DB_SSL_CA_PATH && process.env.DB_SSL_CA_PATH.trim()) {
    const caPath = process.env.DB_SSL_CA_PATH.trim();
    if (!fs.existsSync(caPath)) {
      throw new Error('DB_SSL_CA_PATH file does not exist. Check your .env configuration.');
    }
    ssl.ca = fs.readFileSync(caPath, 'utf8');
  }

  return ssl;
}

const sslConfig = buildSslConfig();

const dbConfig = {
  host,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'pulse_fitness_hub',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: 'Z',
  ...(sslConfig ? { ssl: sslConfig } : {}),
  ...(allowPublicKeyRetrieval ? { allowPublicKeyRetrieval: true } : {})
};

const pool = mysql.createPool(dbConfig);

/**
 * Verify MySQL connectivity without exposing sensitive credentials.
 * @returns {Promise<{ ok: boolean, message: string, code?: string }>}
 */
async function checkDatabaseHealth() {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.ping();
    return {
      ok: true,
      message: 'MySQL connection successful'
    };
  } catch (err) {
    return {
      ok: false,
      code: err.code || 'DB_CONNECTION_ERROR',
      message: err.message || 'Unable to connect to MySQL database'
    };
  } finally {
    if (connection) connection.release();
  }
}

/**
 * CLI/startup helper that logs a clean human-readable status message.
 * @returns {Promise<boolean>}
 */
async function testConnection() {
  const status = await checkDatabaseHealth();
  if (status.ok) {
    console.log(`[DB] Connected to MySQL database "${dbConfig.database}" at ${dbConfig.host}:${dbConfig.port}`);
    return true;
  }
  console.warn(`[DB] Connection failed (${status.code}): ${status.message}`);
  console.warn('[DB] Check your .env file (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME) and ensure MySQL Server 8.0 is running.');
  return false;
}

module.exports = {
  pool,
  dbConfig,
  checkDatabaseHealth,
  testConnection
};
