/**
 * Pulse Fitness Hub - Authentication Controller
 * Uses bcrypt password hashing and secure Express session cookies.
 */

const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');

const BCRYPT_SALT_ROUNDS = 12;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function validatePassword(password) {
  if (typeof password !== 'string') return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  // bcrypt silently truncates past 72 bytes
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Password must be 72 bytes or fewer.';
  return null;
}

function regenerateAndSetSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) return reject(regenErr);
      req.session.userId = userId;
      req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        return resolve();
      });
    });
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    if (!req.session) return resolve();
    req.session.destroy((err) => {
      if (err) return reject(err);
      return resolve();
    });
  });
}

/**
 * POST /api/auth/register
 */
async function register(req, res, next) {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    const rawName = String(req.body?.displayName || req.body?.name || '').trim();
    const displayName = rawName || email.split('@')[0];

    if (!EMAIL_REGEX.test(email) || email.length > 255) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid email address.'
      });
    }

    const passwordErr = validatePassword(password);
    if (passwordErr) {
      return res.status(400).json({
        success: false,
        error: passwordErr
      });
    }

    if (displayName.length < 1 || displayName.length > 80) {
      return res.status(400).json({
        success: false,
        error: 'Display name must be between 1 and 80 characters.'
      });
    }

    const existing = await userModel.findByEmail(email);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists. Please sign in.'
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const userId = await userModel.createUserWithDefaults({
      email,
      passwordHash,
      displayName
    });

    await regenerateAndSetSession(req, userId);
    const user = await userModel.findSafeUserById(userId);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      user
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists. Please sign in.'
      });
    }
    return next(err);
  }
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    if (!EMAIL_REGEX.test(email) || typeof password !== 'string' || password.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Please provide both a valid email address and password.'
      });
    }

    const userRecord = await userModel.findByEmail(email);
    if (!userRecord || !userRecord.is_active) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    await regenerateAndSetSession(req, userRecord.id);
    const user = await userModel.findSafeUserById(userRecord.id);

    return res.status(200).json({
      success: true,
      message: 'Signed in successfully.',
      user
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 */
async function logout(req, res, next) {
  try {
    const cookieName = process.env.SESSION_NAME || 'pulse.sid';
    const isProd = process.env.NODE_ENV === 'production';

    await destroySession(req);
    res.clearCookie(cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/'
    });

    return res.status(200).json({
      success: true,
      message: 'Signed out successfully.'
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me (protected by requireAuth)
 */
async function me(req, res, next) {
  try {
    const user = await userModel.findSafeUserById(req.session.userId);
    if (!user || !user.isActive) {
      await destroySession(req);
      return res.status(401).json({
        success: false,
        error: 'Session is no longer valid. Please sign in again.'
      });
    }

    return res.status(200).json({
      success: true,
      user
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  me
};
