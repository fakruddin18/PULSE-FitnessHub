/**
 * Pulse Fitness Hub - Express Backend Server
 * Serves the existing Vanilla JS frontend and provides REST API endpoints
 * backed by MySQL2 and secure express-mysql-session cookies.
 */

const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const MySQLStoreFactory = require('express-mysql-session');

const { pool, testConnection } = require('./config/database');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const activityRoutes = require('./routes/activityRoutes');
const workoutRoutes = require('./routes/workoutRoutes');
const { mealsRouter, foodsRouter } = require('./routes/nutritionRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

if (IS_PROD) {
  app.set('trust proxy', 1);
}

// Security headers (Firebase removed; CSP allows existing inline scripts/styles & Google Fonts)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests from this IP. Please try again shortly.'
  }
});

// Body parsing middleware
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Session store backed by MySQL `sessions` table
const sessionMaxAge = Number(process.env.SESSION_MAX_AGE_MS) || 7 * 24 * 60 * 60 * 1000; // 7 days
const sessionSecret = process.env.SESSION_SECRET || (() => {
  if (IS_PROD) {
    throw new Error('SESSION_SECRET environment variable must be set in production.');
  }
  console.warn('[Security] SESSION_SECRET not set in .env — using an ephemeral dev secret (sessions reset on restart).');
  return crypto.randomBytes(48).toString('hex');
})();

const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore(
  {
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000,
    expiration: sessionMaxAge,
    createDatabaseTable: false, // Managed explicitly by database/schema.sql
    schema: {
      tableName: 'sessions',
      columnNames: {
        session_id: 'session_id',
        expires: 'expires',
        data: 'data'
      }
    }
  },
  pool
);

app.use(
  session({
    name: process.env.SESSION_NAME || 'pulse.sid',
    secret: sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: IS_PROD,
      maxAge: sessionMaxAge,
      path: '/'
    }
  })
);

// Disable client caching on API responses
app.use('/api', apiLimiter, (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// REST API routes
app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/workouts', workoutRoutes);
app.use('/api/meals', mealsRouter);
app.use('/api/foods', foodsRouter);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/settings', settingsRoutes);

// Catch unknown API endpoints with JSON 404
app.use('/api', notFoundHandler);

// Serve existing frontend static files (same origin as API)
app.use(
  express.static(FRONTEND_DIR, {
    index: 'index.html',
    extensions: ['html']
  })
);

// Global error handler
app.use(errorHandler);

// Start HTTP server only when executed directly (so tests can import { app })
let server = null;
if (require.main === module) {
  server = app.listen(PORT, '127.0.0.1', async () => {
    console.log(`Pulse Fitness Hub server running at http://127.0.0.1:${PORT}`);
    console.log(`Serving frontend from: ${FRONTEND_DIR}`);
    await testConnection();
  });
}

module.exports = { app, server, sessionStore };
