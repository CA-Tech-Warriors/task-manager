// JWT helpers. Owner: B (card B-4).
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');

function signToken(user, { remember = false } = {}) {
  return jwt.sign({ sub: String(user.id), role: user.Role?.name || user.role || 'user' }, config.jwtSecret, {
    expiresIn: remember ? config.jwtRememberExpiresIn : config.jwtExpiresIn,
  });
}

function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

// Password reset tokens are signed with a key that depends on the account's current
// password hash and email, so a link stops working as soon as either one changes.
const RESET_PURPOSE = 'password-reset';

const resetKey = (user) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`${user.passwordHash}\n${user.email}`).digest();

function signResetToken(user) {
  return jwt.sign({ sub: String(user.id), purpose: RESET_PURPOSE }, resetKey(user), { expiresIn: '30m' });
}

// Which account a reset token claims to be for. Not proof: check it with verifyResetToken.
function readResetUserId(token) {
  try {
    const id = Number(jwt.decode(token)?.sub);
    return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
  } catch {
    return null;
  }
}

function verifyResetToken(token, user) {
  try {
    return jwt.verify(token, resetKey(user)).purpose === RESET_PURPOSE;
  } catch {
    return false;
  }
}

module.exports = { signToken, verifyToken, signResetToken, readResetUserId, verifyResetToken };
