const jwt = require('jsonwebtoken');
const appEvents = require('../events/appEvents');

/**
 * Parse a named cookie value from a raw Cookie header string.
 */
function parseCookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * Extract JWT from Authorization Bearer header or Cookie header.
 */
function extractTokenFromHeaders(headers = {}) {
  const authHeader = headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) return bearerToken;
  }
  return parseCookieValue(headers.cookie, 'token');
}

/**
 * Express middleware verifying JWT presence and validity.
 */
function authenticateToken(req, res, next) {
  const token = extractTokenFromHeaders(req.headers);

  if (!token) {
    appEvents.emit('security:unauthorized', {
      reason: 'No token provided',
      path: req.originalUrl,
      method: req.method,
    });
    return res.status(403).json({ message: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch (err) {
    appEvents.emit('security:unauthorized', {
      reason: err.message,
      path: req.originalUrl,
      method: req.method,
    });
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

module.exports = {
  authenticateToken,
  extractTokenFromHeaders,
};
