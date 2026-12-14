// Limits login, sign-up and password reset attempts. Owner: B (card B-5).
const rateLimit = require('express-rate-limit');
const config = require('../config');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => !config.isProduction,
  message: { message: 'Too many attempts. Wait 15 minutes, then try again.' },
});

// Password reset counts separately, so someone locked out of log in can still reset.
const makeLimiter = (options) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Wait 15 minutes, then try again.' },
    skip: () => !config.isProduction,
    ...options,
  });

const forgotPasswordLimiter = makeLimiter();
const resetPasswordLimiter = makeLimiter();

// Stops one inbox being flooded from many networks. Runs before validation,
// so a missing or non-text email is left for the validator to reject.
const emailKey = (req) => (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '');

const forgotPasswordEmailLimiter = makeLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: emailKey,
  skip: (req) => !config.isProduction || !emailKey(req),
  message: { message: 'Too many reset requests for this email. Try again in an hour.' },
});

module.exports = { authLimiter, forgotPasswordLimiter, resetPasswordLimiter, forgotPasswordEmailLimiter };
