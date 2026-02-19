const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const { createUsersTable } = require('./config/initDB');
const pool = require('./config/database');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Test database connection
app.get('/api/test', async (req, res) => {
  try {
    const [result] = await pool.query('SELECT NOW()');
    res.json({ message: 'Database connected', time: result[0] });
  } catch (error) {
    res.status(500).json({ error: 'Database connection failed', details: error.message });
  }
});

// Routes
app.use('/api/auth', authRoutes);

// Initialize database on cold start
let isInitialized = false;
const initialize = async () => {
  if (!isInitialized) {
    try {
      await createUsersTable();
      console.log('Database initialized');
      isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize database:', error);
    }
  }
};

const PORT = process.env.PORT || 5000;

// Export the app for Vercel
module.exports = app;

if (process.env.NODE_ENV !== 'production') {
  initialize().then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  });
} else {
  // In production (Vercel), we still want to ensure DB is initialized
  // though serverless functions are ephemeral.
  initialize().catch(err => console.error('Prod init error:', err));
}
