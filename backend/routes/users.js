// Users API Routes
// Basic user management with PostgreSQL integration

const express = require('express');
const router = express.Router();
const database = require('../database/connection');
const { body, param, query, validationResult } = require('express-validator');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// Middleware to extract user ID
const extractUserId = (req, res, next) => {
  req.userId = req.headers['x-user-id'] || '00000000-0000-0000-0000-000000000000';
  next();
};

// POST /api/users/register - Register new user
router.post('/register', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('first_name').isLength({ min: 1, max: 100 }).withMessage('First name is required and must be less than 100 characters'),
  body('last_name').isLength({ min: 1, max: 100 }).withMessage('Last name is required and must be less than 100 characters'),
  body('phone').optional().isLength({ max: 20 }).withMessage('Phone must be less than 20 characters')
], handleValidationErrors, async (req, res) => {
  try {
    const { email, first_name, last_name, phone } = req.body;

    // Check if user already exists
    const existingCheck = await database.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existingCheck.rows.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'User with this email already exists'
      });
    }

    const query = `
      INSERT INTO users (email, first_name, last_name, phone)
      VALUES ($1, $2, $3, $4)
      RETURNING id, email, first_name, last_name, phone, created_at
    `;

    const result = await database.query(query, [email, first_name, last_name, phone]);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to register user',
      message: error.message
    });
  }
});

// POST /api/users/login - User login (simplified)
router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required')
], handleValidationErrors, async (req, res) => {
  try {
    const { email } = req.body;

    const query = `
      SELECT id, email, first_name, last_name, phone, loyalty_points, is_admin, is_active
      FROM users 
      WHERE email = $1 AND is_active = true
    `;

    const result = await database.query(query, [email]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    const user = result.rows[0];

    // In real app, verify password here
    // const isValidPassword = await bcrypt.compare(password, user.password_hash);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: user,
        token: `jwt_token_${user.id}` // Simplified token
      }
    });

  } catch (error) {
    console.error('Error logging in:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to login',
      message: error.message
    });
  }
});

// GET /api/users/profile - Get user profile
router.get('/profile', extractUserId, async (req, res) => {
  try {
    const { userId } = req;

    const query = `
      SELECT 
        id, email, first_name, last_name, phone, date_of_birth,
        loyalty_points, is_admin, is_active, created_at, updated_at
      FROM users 
      WHERE id = $1
    `;

    const result = await database.query(query, [userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch user profile',
      message: error.message
    });
  }
});

// PUT /api/users/profile - Update user profile
router.put('/profile', [
  extractUserId,
  body('first_name').optional().isLength({ min: 1, max: 100 }).withMessage('First name must be less than 100 characters'),
  body('last_name').optional().isLength({ min: 1, max: 100 }).withMessage('Last name must be less than 100 characters'),
  body('phone').optional().isLength({ max: 20 }).withMessage('Phone must be less than 20 characters'),
  body('date_of_birth').optional().isISO8601().withMessage('Invalid date format')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId } = req;
    const { first_name, last_name, phone, date_of_birth } = req.body;

    // Build dynamic update query
    const fields = [];
    const values = [];
    let paramCount = 0;

    if (first_name !== undefined) {
      paramCount++;
      fields.push(`first_name = $${paramCount}`);
      values.push(first_name);
    }

    if (last_name !== undefined) {
      paramCount++;
      fields.push(`last_name = $${paramCount}`);
      values.push(last_name);
    }

    if (phone !== undefined) {
      paramCount++;
      fields.push(`phone = $${paramCount}`);
      values.push(phone);
    }

    if (date_of_birth !== undefined) {
      paramCount++;
      fields.push(`date_of_birth = $${paramCount}`);
      values.push(date_of_birth);
    }

    if (fields.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No fields to update'
      });
    }

    paramCount++;
    values.push(userId);

    const query = `
      UPDATE users 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING id, email, first_name, last_name, phone, date_of_birth, loyalty_points, updated_at
    `;

    const result = await database.query(query, values);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update profile',
      message: error.message
    });
  }
});

module.exports = router;