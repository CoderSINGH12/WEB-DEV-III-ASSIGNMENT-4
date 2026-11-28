const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');
const appEvents = require('../events/appEvents');

const router = express.Router();

const ALLOWED_ROLES = ['user', 'admin'];

/**
 * POST /api/auth/signup
 * Register a new user with a bcrypt-hashed password.
 */
router.post('/signup', async (req, res) => {
  try {
    const { username, email, password, role } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ message: 'Username, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const assignedRole = role ? String(role).toLowerCase() : 'user';
    if (!ALLOWED_ROLES.includes(assignedRole)) {
      return res.status(400).json({ message: 'Role must be either user or admin' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const saltRounds = Number(process.env.SALT_ROUNDS) || 10;
    const hashedPassword = await bcrypt.hash(String(password), saltRounds);

    const user = await User.create({
      username: String(username).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: assignedRole,
    });

    appEvents.emit('user:signup', {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
    });

    return res.status(201).json({
      message: 'User registered',
      id: user._id,
      username: user.username,
      email: user.email,
    });
  } catch (err) {
    console.error('[auth/signup] Error:', err.message);
    return res.status(500).json({ message: 'Server error during registration' });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user credentials and issue a signed JWT token (JSON + HTTP-only cookie).
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(String(password), user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign(
      {
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000,
    });

    appEvents.emit('user:login', {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
    });

    return res.status(200).json({
      message: 'Login successful',
      token,
    });
  } catch (err) {
    console.error('[auth/login] Error:', err.message);
    return res.status(500).json({ message: 'Server error during login' });
  }
});

/**
 * POST /api/auth/logout
 * Clear the authentication cookie.
 */
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  return res.status(200).json({ message: 'Logged out successfully' });
});

/**
 * GET /api/auth/me
 * Return the authenticated user's profile.
 */
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.status(200).json(user);
  } catch (err) {
    console.error('[auth/me] Error:', err.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
