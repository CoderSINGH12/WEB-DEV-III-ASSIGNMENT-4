const appEvents = require('../events/appEvents');

/**
 * Role-Based Access Control (RBAC) middleware factory.
 * Restricts route access to users whose role is in allowedRoles.
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      appEvents.emit('security:unauthorized', {
        reason: `Role '${req.user ? req.user.role : 'unknown'}' lacks required permissions (${allowedRoles.join(', ')})`,
        path: req.originalUrl,
        method: req.method,
      });
      return res.status(403).json({ message: 'Access denied: insufficient permissions' });
    }
    return next();
  };
}

module.exports = authorizeRoles;
