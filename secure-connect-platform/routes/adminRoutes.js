const express = require('express');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');
const authorizeRoles = require('../middleware/rbac');
const appEvents = require('../events/appEvents');

const router = express.Router();

router.use(authenticateToken, authorizeRoles('admin'));

/**
 * GET /api/admin/users
 * List all registered users (admin RBAC protected).
 */
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    return res.status(200).json(users);
  } catch (err) {
    console.error('[admin/users] Error:', err.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

/**
 * GET /api/admin/events
 * View recent EventEmitter audit log entries (admin RBAC protected).
 */
router.get('/events', (req, res) => {
  return res.status(200).json(appEvents.getHistory());
});

module.exports = router;
