const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');
const store = require('../utils/userStore');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET;

// Register endpoint
router.post('/register', async (req, res) => {
  try {
    const { username, email, phone, password } = req.body;

    // Validate input
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }

    try {
      const connection = await pool.getConnection();
      try {
        const [users] = await connection.execute(
          'SELECT * FROM users WHERE email = ? OR username = ?',
          [email, username]
        );
        if (users.length > 0) {
          return res.status(400).json({ error: 'User already exists' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const [result] = await connection.execute(
          'INSERT INTO users (username, email, phone, password) VALUES (?, ?, ?, ?)',
          [username, email, phone || null, hashedPassword]
        );
        const userId = result.insertId;
        const token = jwt.sign(
          { id: userId, username, email },
          JWT_SECRET,
          { expiresIn: '24h' }
        );
        res.status(201).json({
          message: 'User registered successfully',
          token,
          user: { id: userId, username, email, phone: phone || null }
        });
      } finally {
        connection.release();
      }
    } catch (dbError) {
      try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const user = store.createUser({ username, email, phone, passwordHash: hashedPassword });
        const token = jwt.sign(
          { id: user.id, username: user.username, email: user.email },
          JWT_SECRET,
          { expiresIn: '24h' }
        );
        res.status(201).json({
          message: 'User registered successfully',
          token,
          user: { id: user.id, username: user.username, email: user.email, phone: user.phone }
        });
      } catch (e) {
        console.error('Fallback register error:', e);
        return res.status(500).json({ error: e.message || 'Server error during registration' });
      }
    }
  } catch (error) {
    console.error('Global register error:', error);
    res.status(500).json({ error: 'Server error during registration' });
  }
});

// Login endpoint
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    try {
      const connection = await pool.getConnection();
      try {
        const [users] = await connection.execute(
          'SELECT * FROM users WHERE email = ?',
          [email]
        );
        if (users.length === 0) {
          return res.status(401).json({ error: 'Invalid email or password' });
        }
        const user = users[0];
        const passwordMatch = await bcrypt.compare(password, user.password);
        if (!passwordMatch) {
          return res.status(401).json({ error: 'Invalid email or password' });
        }
        const token = jwt.sign(
          { id: user.id, username: user.username, email: user.email },
          JWT_SECRET,
          { expiresIn: '24h' }
        );
        res.json({
          message: 'Login successful',
          token,
          user: { id: user.id, username: user.username, email: user.email, phone: user.phone }
        });
      } finally {
        connection.release();
      }
    } catch (dbError) {
      const user = store.findByEmail(email);
      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      const passwordMatch = await bcrypt.compare(password, user.password);
      if (!passwordMatch) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      const token = jwt.sign(
        { id: user.id, username: user.username, email: user.email },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      res.json({
        message: 'Login successful',
        token,
        user: { id: user.id, username: user.username, email: user.email, phone: user.phone }
      });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
});

// Get user profile (protected route)
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const connection = await pool.getConnection();

    try {
      const [users] = await connection.execute(
        'SELECT id, username, email, phone, created_at FROM users WHERE id = ?',
        [req.user.id]
      );

      if (users.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json({ user: users[0] });
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Middleware to authenticate JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
}

// Get all users (for testing/debugging only - remove in production)
router.get('/users', async (req, res) => {
  try {
    try {
      const connection = await pool.getConnection();
      try {
        const [users] = await connection.execute(
          'SELECT id, username, email, phone, created_at FROM users ORDER BY created_at DESC'
        );
        res.json({ message: `Found ${users.length} user(s)`, totalUsers: users.length, users });
      } finally {
        connection.release();
      }
    } catch (dbError) {
      const users = require('../utils/userStore').listUsers();
      res.json({ message: `Found ${users.length} user(s)`, totalUsers: users.length, users });
    }
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
